// Fixed isolated Docker target only. No .env, production connections or credentials.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const container = 'supabase_db_harmas-vendor-test';
const sql = input => {
  const r = spawnSync('docker', ['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', maxBuffer: 12e6 });
  assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
};
assert.equal(sql("SELECT to_regclass('public.vendor_samples') IS NULL;"), 't', 'Refuse an existing Phase 4 installation');
const read = name => fs.readFileSync(name, 'utf8').replaceAll('\r\n', '\n').replace(/^BEGIN;\s*$/gm, '').replace(/\bCOMMIT;/g, '');
const migrationFile = 'supabase/migrations/202611120002_vendor_sewing_qc_rubric.sql';
const rollbackFile = 'supabase/rollbacks/202611120002_vendor_sewing_qc_rubric_rollback.sql';
const migration = read(migrationFile), rollback = read(rollbackFile);
const validation = migration.match(/\$validation\$([\s\S]*?)\$validation\$/)[1];
const quote = value => "'" + value.replaceAll("'", "''") + "'";
const baselineSQL = "SELECT jsonb_object_agg(name,hash) FROM (" + ['vendors','assets','user_profiles','roles','role_permissions','notifications','vendor_candidates','vendor_categories','vendor_specialties','vendor_contacts','vendor_locations','vendor_location_photos','vendor_followups','vendor_status_history','vendor_activity_logs','auth.users','auth.identities'].map(name => `SELECT '${name}' name,md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY id)::text,'')) hash FROM ${name.includes('.') ? name : 'public.' + name} t`).join(' UNION ALL ') + ') t;';
const before = sql(baselineSQL);
const assertSQL = (condition, message) => `DO $test$ BEGIN IF NOT (${condition}) THEN RAISE EXCEPTION '${message}'; END IF; END $test$; SELECT 'PASS | ${message}';`;
const actor = role => `RESET ROLE; SELECT set_config('request.jwt.claim.sub',(SELECT auth_id::text FROM actors WHERE name='${role}'),true); SELECT set_config('request.jwt.claim.role','authenticated',true); SET LOCAL ROLE authenticated;`;
const setup = `
CREATE OR REPLACE FUNCTION pg_temp.reject(statement text) RETURNS void LANGUAGE plpgsql AS $fn$ BEGIN BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN RETURN; END; RAISE EXCEPTION 'Expected rejection: %',statement; END $fn$;
CREATE TEMP TABLE actors(name text,id uuid,auth_id uuid);
INSERT INTO actors SELECT name,gen_random_uuid(),gen_random_uuid() FROM unnest(ARRAY['sourcing','hrd','super_admin','direksi','finance','pelaksana','inactive']) name;
GRANT SELECT ON actors TO authenticated;
INSERT INTO auth.users(id,email) SELECT auth_id,'sewing-'||name||'@fixture.harmas.local' FROM actors;
INSERT INTO public.user_profiles(id,auth_user_id,email,full_name,role_id,account_status)
 SELECT a.id,a.auth_id,'sewing-'||a.name||'@fixture.harmas.local','Sewing fixture '||a.name,r.id,CASE WHEN a.name='inactive' THEN 'PENDING' ELSE 'ACTIVE' END
 FROM actors a JOIN public.roles r ON r.role_name=CASE WHEN a.name='inactive' THEN 'sourcing' ELSE a.name END;
INSERT INTO public.role_permissions(role_id,module_key,can_access)
 SELECT r.id,m,true FROM public.roles r CROSS JOIN unnest(ARRAY['vendor_management','vendor_samples','vendor_qc','vendor_approval']) m
 WHERE r.role_name IN ('sourcing','hrd','super_admin','direksi') ON CONFLICT(role_id,module_key) DO UPDATE SET can_access=true;
CREATE TEMP TABLE samples(name text PRIMARY KEY,id uuid,qc uuid);
GRANT SELECT,INSERT,UPDATE ON samples TO authenticated;
CREATE FUNCTION pg_temp.sample(p_name text,p_category text DEFAULT 'Jahit',p_source text DEFAULT 'HARMAS') RETURNS uuid LANGUAGE plpgsql AS $fn$
DECLARE candidate uuid; sample uuid;
BEGIN
 INSERT INTO public.vendor_candidates(business_name,category_id) SELECT 'Sewing fixture '||p_name,id FROM public.vendor_categories WHERE name=p_category RETURNING id INTO candidate;
 INSERT INTO public.vendor_samples(candidate_id,sample_type,brief,material_source,quantity,unit) VALUES(candidate,'JAHIT_PRODUK','Brief jahit bahan HARMAS untuk uji lokal',p_source,1,'pcs') RETURNING id INTO sample;
 UPDATE public.vendor_samples SET status='DITUGASKAN',assigned_at=now()-interval '2 hours',target_date=current_date+2,internal_pic_id=(SELECT id FROM actors WHERE name='sourcing') WHERE id=sample;
 UPDATE public.vendor_samples SET status='DIKERJAKAN' WHERE id=sample;
 UPDATE public.vendor_samples SET status='SAMPEL_DITERIMA',received_at=now()-interval '1 hour' WHERE id=sample;
 UPDATE public.vendor_samples SET status='SEDANG_QC' WHERE id=sample;
 INSERT INTO samples(name,id) VALUES(p_name,sample); RETURN sample;
END $fn$;
CREATE FUNCTION pg_temp.payload(p_sample uuid,p_new boolean DEFAULT true) RETURNS jsonb LANGUAGE sql AS $fn$
 SELECT jsonb_build_object('inspector_name','Pemeriksa fixture','inspected_at',clock_timestamp(),'pass_mark',4,'decision','LULUS',
 'parameter_scores',(SELECT jsonb_object_agg(id::text,4) FROM public.vendor_qc_parameters WHERE is_active AND category_id IS NULL));
$fn$;
`;
const record = name => `UPDATE samples SET qc=public.vendor_record_sample_qc(id,pg_temp.payload(id)) WHERE name='${name}';`;
const sourceSelection = "SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',parameter_name,'weight',weight) ORDER BY display_order,id),'[]') INTO rubric FROM public.vendor_qc_parameters WHERE is_active AND (category_id IS NULL OR category_id=c.category_id);";
const newSelection = 'SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) INTO rubric;';
let script = 'BEGIN;';
script += "CREATE TABLE IF NOT EXISTS public.employees(id uuid PRIMARY KEY,full_name text,is_active boolean DEFAULT true);";
if (sql("SELECT EXISTS(SELECT FROM information_schema.columns WHERE table_schema='public' AND table_name='vendor_candidates' AND column_name='archived_at');") !== 't') script += read('supabase/migrations/202611100001_vendor_candidate_archive.sql');
for (const name of ['202611110001_vendor_management_phase4','202611110002_vendor_management_phase5','202611110003_vendor_sample_ofissio_references','202611120001_vendor_qualification_workflow']) script += read(`supabase/migrations/${name}.sql`);
script += setup + actor('sourcing') + "SELECT pg_temp.sample('old');" + record('old') + 'RESET ROLE;';
script += `CREATE TEMP TABLE old_qc AS SELECT q.* FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id;
CREATE TEMP TABLE old_parameters AS SELECT * FROM public.vendor_qc_parameters;
CREATE TEMP TABLE functions_before AS SELECT oid,pg_get_functiondef(oid) definition,proowner,proacl,proconfig,prosecdef FROM pg_proc WHERE pronamespace='public'::regnamespace AND prokind='f';
CREATE TEMP TABLE policies_before AS SELECT * FROM pg_policies WHERE schemaname IN ('public','storage');`;
script += migration + migration;
script += assertSQL("(SELECT count(*) FROM public.vendor_qc_parameter_guides)=6", 'Idempotent migration creates exactly six guides');
script += assertSQL("NOT EXISTS((SELECT * FROM old_qc EXCEPT SELECT q.* FROM public.vendor_sample_qc_runs q)) AND NOT EXISTS((SELECT * FROM old_parameters EXCEPT SELECT * FROM public.vendor_qc_parameters))", 'Old QC and general rubric data unchanged');
const restoredDefinition = `replace(replace(replace(pg_get_functiondef(p.oid),${quote(newSelection)},${quote(sourceSelection)}),${quote(validation)},''),${quote("'reinspection_note','edit_reason','expected_rubric'")},${quote("'reinspection_note','edit_reason'")})`;
script += assertSQL(`NOT EXISTS(SELECT FROM functions_before b JOIN pg_proc p ON p.oid=b.oid WHERE ${restoredDefinition}<>b.definition OR p.proowner<>b.proowner OR p.proacl IS DISTINCT FROM b.proacl OR p.proconfig IS DISTINCT FROM b.proconfig OR p.prosecdef<>b.prosecdef)`, 'Only rubric selection and stale-rubric check change; function owners ACL and guards intact');
script += assertSQL("NOT EXISTS((SELECT * FROM policies_before EXCEPT SELECT * FROM pg_policies))", 'All existing RLS policies unchanged');
script += rollback + rollback + migration;
script += assertSQL("(SELECT count(*) FROM public.vendor_qc_parameter_guides)=6", 'Empty rollback twice and migration reapply succeed');
script += `CREATE FUNCTION pg_temp.expected(p_sample uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public,pg_temp AS $fn$
 SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) FROM public.vendor_samples s JOIN public.vendor_candidates c ON c.id=s.candidate_id WHERE s.id=p_sample;
$fn$;
CREATE OR REPLACE FUNCTION pg_temp.payload(p_sample uuid,p_new boolean DEFAULT true) RETURNS jsonb LANGUAGE sql AS $fn$
 SELECT jsonb_build_object('inspector_name','Pemeriksa fixture','inspected_at',clock_timestamp(),'pass_mark',4,'decision','LULUS','expected_rubric',pg_temp.expected(p_sample),
 'parameter_scores',(SELECT jsonb_object_agg(id::text,4) FROM public.vendor_qc_parameters WHERE is_active AND category_id IS NULL));
$fn$;`;
// Reject unknown installations/functions rather than overwriting them.
script += `DO $test$ DECLARE d text; BEGIN SELECT pg_get_functiondef('public.vendor_record_sample_qc(uuid,jsonb,uuid,timestamptz)'::regprocedure) INTO d; EXECUTE replace(d,'Akses pencatatan QC ditolak','Unexpected QC body'); END $test$;`;
script += `SELECT pg_temp.reject(${"'" + migration.replaceAll("'", "''") + "'"});`;
script += `DO $test$ DECLARE d text; BEGIN SELECT pg_get_functiondef('public.vendor_record_sample_qc(uuid,jsonb,uuid,timestamptz)'::regprocedure) INTO d; EXECUTE replace(d,'Unexpected QC body','Akses pencatatan QC ditolak'); END $test$; SELECT 'PASS | Unknown recording function rejected before DDL';`;
for (const role of ['sourcing','hrd','super_admin','direksi']) {
  script += actor(role) + assertSQL("(SELECT count(*) FROM public.vendor_qc_parameter_guides)=6", role + ' reads guides through nonrecursive RLS');
}
for (const role of ['finance','pelaksana','inactive']) script += actor(role) + assertSQL("(SELECT count(*) FROM public.vendor_qc_parameter_guides)=0", role + ' cannot read guides');
script += actor('sourcing') + assertSQL("NOT has_table_privilege(current_user,'public.vendor_qc_parameter_guides','TRUNCATE') AND NOT has_table_privilege(current_user,'public.vendor_qc_parameter_guides','DELETE') AND NOT has_function_privilege(current_user,'public.vendor_qc_rubric_snapshot(uuid,text)','EXECUTE')", 'Direct helper delete and truncate privileges denied');
script += "DO $test$ DECLARE n integer; BEGIN UPDATE public.vendor_qc_parameter_guides SET guidance='Unauthorized update'; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Sourcing changed guide'; END IF; END $test$; SELECT 'PASS | Sourcing cannot edit guides';";
script += actor('hrd') + "UPDATE public.vendor_qc_parameter_guides SET guidance=guidance||' Petunjuk admin.' WHERE id='10000000-1200-4000-8000-000000000001'; RESET ROLE;";
script += `SELECT pg_temp.reject('${rollback.replaceAll("'", "''")}'); SELECT 'PASS | Rollback refuses administrator customization';`;
script += "UPDATE public.vendor_qc_parameter_guides SET guidance=replace(guidance,' Petunjuk admin.','');";
script += actor('sourcing') + "SELECT pg_temp.sample('new');" + record('new') + 'RESET ROLE;';
script += assertSQL("(SELECT count(*) FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id CROSS JOIN LATERAL jsonb_array_elements(q.parameter_snapshot) p WHERE s.name='new' AND p ? 'guidance')=6", 'New Jahit HARMAS round snapshots six contextual names and guidance');
script += assertSQL("EXISTS(SELECT FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id CROSS JOIN LATERAL jsonb_array_elements(q.parameter_snapshot) p WHERE s.name='new' AND p->>'name'='Penanganan Bahan HARMAS') AND NOT EXISTS(SELECT FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id CROSS JOIN LATERAL jsonb_array_elements(q.parameter_snapshot) p WHERE s.name='new' AND p->>'name' IN ('Bahan/Warna','Ukuran/Gramasi'))", 'Sewing evaluates handling HARMAS material and garment measurements');
script += assertSQL("(SELECT avg_score FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id WHERE s.name='new')=4", 'Authoritative server score remains correctly weighted');
for (const [name, category, source] of [['vendor-material','Jahit','VENDOR'],['mixed-material','Jahit','GABUNGAN'],['other-category','Bordir','HARMAS']]) {
  script += actor('sourcing') + `SELECT pg_temp.sample('${name}','${category}','${source}');` + record(name) + 'RESET ROLE;';
  script += assertSQL(`NOT EXISTS(SELECT FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id CROSS JOIN LATERAL jsonb_array_elements(q.parameter_snapshot) p WHERE s.name='${name}' AND p ? 'guidance')`, name + ' retains general rubric');
}
script += actor('super_admin') + "UPDATE public.vendor_qc_parameter_guides SET parameter_name='Label master baru' WHERE id='10000000-1200-4000-8000-000000000004'; RESET ROLE;";
script += actor('sourcing');
for (const name of ['old','new']) script += `SELECT public.vendor_record_sample_qc(s.id,pg_temp.payload(s.id)||jsonb_build_object('expected_rubric',q.parameter_snapshot,'edit_reason','Koreksi catatan tanpa mengganti rubrik','notes','Catatan koreksi fixture'),q.id,q.updated_at) FROM samples s JOIN public.vendor_sample_qc_runs q ON q.id=s.qc WHERE s.name='${name}';`;
script += 'RESET ROLE;' + assertSQL("(SELECT parameter_snapshot FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id WHERE s.name='old')=(SELECT parameter_snapshot FROM old_qc)", 'Old-round correction preserves original generic rubric');
script += assertSQL("EXISTS(SELECT FROM public.vendor_sample_qc_runs q JOIN samples s ON s.qc=q.id CROSS JOIN LATERAL jsonb_array_elements(q.parameter_snapshot) p WHERE s.name='new' AND p->>'name'='Penanganan Bahan HARMAS')", 'New-round correction retains original contextual names after master edit');
script += assertSQL("(SELECT count(*) FROM public.vendor_qc_run_revisions)=2", 'Both corrections retain mandatory audit revisions');
script += actor('sourcing') + "SELECT pg_temp.sample('invalid');";
for (const expression of ["pg_temp.payload(id)-'expected_rubric'", "pg_temp.payload(id)||jsonb_build_object('expected_rubric','[]'::jsonb)"]) {
  const statement = `SELECT public.vendor_record_sample_qc(id,${expression}) FROM samples WHERE name='invalid'`;
  script += `SELECT pg_temp.reject('${statement.replaceAll("'", "''")}');`;
}
script += "SELECT 'PASS | Old frontend and stale rubric snapshot cannot submit contextual QC';";
for (const change of ["jsonb_build_object('parameter_snapshot','[]'::jsonb)", "jsonb_build_object('input_by',(SELECT id FROM actors WHERE name='hrd'))", "jsonb_build_object('parameter_scores','{}'::jsonb)", "jsonb_build_object('pass_mark',5)"]) {
  const statement = `SELECT public.vendor_record_sample_qc(id,pg_temp.payload(id)||${change}) FROM samples WHERE name='invalid'`;
  script += `SELECT pg_temp.reject('${statement.replaceAll("'", "''")}');`;
}
script += "SELECT 'PASS | Forged snapshot actor incomplete scores and under-threshold pass rejected';";
script += "SELECT pg_temp.reject('UPDATE public.vendor_candidates SET qualification_status=''APPROVED'' WHERE business_name LIKE ''Sewing fixture%''');";
script += 'RESET ROLE;' + assertSQL("NOT EXISTS(SELECT FROM public.vendor_candidates WHERE business_name LIKE 'Sewing fixture%' AND (qualification_status='APPROVED' OR operational_status='ACTIVE' OR vendor_id IS NOT NULL))", 'QC never approves activates or links a vendor');
script += `SELECT pg_temp.reject('${rollback.replaceAll("'", "''")}'); SELECT 'PASS | Rollback refuses rubric already used in QC';`;
for (const role of ['direksi','finance','pelaksana','inactive']) script += actor(role) + "SELECT pg_temp.reject('SELECT public.vendor_record_sample_qc(id,pg_temp.payload(id)) FROM samples WHERE name=''invalid'''); SELECT 'PASS | " + role + " cannot record QC';";
script += 'RESET ROLE; SET LOCAL ROLE anon; SELECT pg_temp.reject(\'SELECT * FROM public.vendor_qc_parameter_guides\'); RESET ROLE; SELECT \'PASS | Anonymous access denied\'; ROLLBACK;';
const output = sql(script);
const results = output.split(/\r?\n/).filter(line => line.startsWith('PASS | ')).map(line => ({ check: line.slice(7), pass: true }));
assert.ok(results.length >= 25);
assert.equal(sql(baselineSQL), before, 'Whole transaction must restore all 17 baseline checksums');
assert.equal(sql("SELECT to_regclass('public.vendor_qc_parameter_guides') IS NULL AND to_regclass('public.vendor_samples') IS NULL;"), 't');
const directory = 'docs/vendor-management/sewing-qc-evidence'; fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(directory + '/DATABASE_RESULTS.json', JSON.stringify({ checked_at: new Date().toISOString(), target: container, transaction_rolled_back: true, baseline_tables_restored: 17, production_accessed: false, results }, null, 2) + '\n');
for (const result of results) console.log('PASS | ' + result.check);
console.log(`RESULT | ${results.length}/${results.length}`);
