// Fixed offline restore only. Every fixture/migration is inside a rolled-back
// transaction; sequence counters are restored and all row/security hashes checked.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const container = 'harmas-sewing-qc-restore-20261113-443bb572', database = 'sewing_qc_restore';
const run = (args, input) => { const r = spawnSync('docker', args, { input, encoding: 'utf8', maxBuffer: 25e6 }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const inspected = JSON.parse(run(['inspect', container]))[0];
assert.equal(inspected.HostConfig.NetworkMode, 'none'); assert.equal(Object.keys(inspected.HostConfig.PortBindings || {}).length, 0);
const sql = input => run(['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'supabase_admin', '-d', database, '-v', 'ON_ERROR_STOP=1'], input);
const quote = text => "'" + text.replaceAll("'", "''") + "'", ident = text => '"' + text.replaceAll('"', '""') + '"';
const tables = JSON.parse(sql("SELECT jsonb_agg(jsonb_build_object('schema',schemaname,'name',tablename) ORDER BY schemaname,tablename) FROM pg_tables WHERE schemaname IN ('public','storage','auth');"));
const dataHash = 'SELECT jsonb_object_agg(name,hash) FROM (' + tables.map(t => `SELECT '${t.schema}.${t.name}' name,md5(coalesce((SELECT string_agg(row::text,'|' ORDER BY row::text COLLATE "C") FROM (SELECT to_jsonb(x) row FROM ${ident(t.schema)}.${ident(t.name)} x) q),'')) hash`).join(' UNION ALL ') + ') q;';
const securityHash = `SELECT md5(jsonb_build_object(
 'functions',(SELECT jsonb_agg(jsonb_build_object('name',oid::regprocedure::text,'body',CASE WHEN proname='vendor_create_ofissio_sample' THEN '' ELSE md5(pg_get_functiondef(oid)) END,'acl',proacl,'owner',proowner,'config',proconfig) ORDER BY oid::regprocedure::text) FROM pg_proc WHERE pronamespace='public'::regnamespace AND prokind='f'),
 'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname,tablename,policyname) FROM pg_policies p WHERE schemaname IN ('public','storage')),
 'tables',(SELECT jsonb_agg(jsonb_build_object('name',oid::regclass::text,'owner',relowner,'acl',relacl,'rls',relrowsecurity,'force',relforcerowsecurity) ORDER BY oid::regclass::text) FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'storage'::regnamespace) AND relkind IN ('r','v')),
 'triggers',(SELECT jsonb_agg(jsonb_build_object('name',tgname,'table',tgrelid::regclass::text,'body',pg_get_triggerdef(oid)) ORDER BY tgrelid::regclass::text,tgname) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'storage'::regnamespace))))::text);`;
const sequenceNames = JSON.parse(sql("SELECT jsonb_agg(quote_ident(n.nspname)||'.'||quote_ident(c.relname)) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='S' AND n.nspname IN ('public','storage','auth');")) || [];
const sequences = sequenceNames.map(name => ({ name, value: JSON.parse(sql(`SELECT jsonb_build_object('last_value',last_value,'is_called',is_called) FROM ${name};`)) }));
const before = sql('BEGIN READ ONLY;' + dataHash + securityHash + 'ROLLBACK;');
const body = file => fs.readFileSync(file, 'utf8').replaceAll('\r', '').replace(/^BEGIN;\s*$/gm, '').replace(/^COMMIT;\s*$/gm, '');
const migration = body('supabase/migrations/202611130001_vendor_ofissio_model_code.sql');
const rollback = body('supabase/rollbacks/202611130001_vendor_ofissio_model_code_rollback.sql');
const check = (condition, message) => `DO $assert$ BEGIN IF NOT (${condition}) THEN RAISE EXCEPTION '${message}'; END IF; END $assert$; SELECT 'PASS | ${message}';`;
const actor = role => `RESET ROLE; SELECT set_config('request.jwt.claim.sub',(SELECT auth_id::text FROM actors WHERE name='${role}'),true); SELECT set_config('request.jwt.claim.role','authenticated',true); SET LOCAL ROLE authenticated;`;
const service = `RESET ROLE; SELECT set_config('request.jwt.claim.sub',(SELECT auth_id::text FROM actors WHERE name='sourcing'),true); SELECT set_config('request.jwt.claim.role','service_role',true); SET LOCAL ROLE service_role;`;
let script = `BEGIN; SET LOCAL jit=off;
CREATE TEMP TABLE actors AS SELECT DISTINCT ON (r.role_name) r.role_name name,p.id,p.auth_user_id auth_id FROM public.user_profiles p JOIN public.roles r ON r.id=p.role_id WHERE p.account_status='ACTIVE' ORDER BY r.role_name,p.id;
GRANT SELECT ON actors TO authenticated,service_role;
CREATE TEMP TABLE fixtures(name text PRIMARY KEY,id uuid,candidate_id uuid);
GRANT SELECT,INSERT ON fixtures TO authenticated,service_role;
CREATE FUNCTION pg_temp.reject(statement text) RETURNS void LANGUAGE plpgsql AS $test$ BEGIN BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN RETURN; END; RAISE EXCEPTION 'Expected rejection: %',statement; END $test$;
CREATE FUNCTION pg_temp.make_sample(label text,model jsonb DEFAULT '"KK-013"',source_sku text DEFAULT 'OFS-00000000-0000-4000-8000-000000000000') RETURNS uuid LANGUAGE plpgsql AS $test$
DECLARE sid uuid:=gen_random_uuid(); c uuid; payload jsonb; ref jsonb;
BEGIN
 SELECT candidate_id INTO c FROM fixtures WHERE name='candidate';
 payload:=jsonb_build_object('candidate_id',c,'sample_type','JAHIT_PRODUK','brief','Isolated product model fixture','material_source','HARMAS','quantity',1,'unit','pcs');
 ref:=jsonb_build_object('id','wc-999','sku',source_sku,'name','Product model fixture','material','Cotton','product_url','https://ofissio.com/product/fixture','image_url','https://woo.ofissio.com/wp-content/uploads/2026/11/fixture.webp','image_path',c::text||'/'||sid::text||'/'||repeat('a',64)||'.webp','image_sha256',repeat('a',64),'image_mime','image/webp','image_size',32);
 IF model IS NOT NULL THEN ref:=ref||jsonb_build_object('model_code',model); END IF;
 INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('vendor-product-references',ref->>'image_path','{"size":32,"mimetype":"image/webp"}');
 PERFORM public.vendor_create_ofissio_sample((SELECT auth_id FROM actors WHERE name='sourcing'),payload,ref,sid);
 INSERT INTO fixtures VALUES(label,sid,c); RETURN sid;
END $test$;
`;
script += actor('sourcing') + `WITH c AS (INSERT INTO public.vendor_candidates(business_name,category_id) SELECT 'Isolated model test',id FROM public.vendor_categories WHERE name='Jahit' LIMIT 1 RETURNING id) INSERT INTO fixtures SELECT 'candidate',gen_random_uuid(),id FROM c;`;
script += service + "SELECT pg_temp.make_sample('old',NULL,'KS-003'); RESET ROLE; CREATE TEMP TABLE original_reference AS SELECT to_jsonb(r) row FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name='old';";
script += migration + migration;
script += check("(SELECT to_jsonb(r) FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name='old')=(SELECT row FROM original_reference)", 'Migration twice preserves old immutable reference');
script += service + "SELECT pg_temp.make_sample('model'); SELECT pg_temp.make_sample('legacy',NULL,'KS-003'); SELECT pg_temp.make_sample('null','null','KK-014'); SELECT pg_temp.make_sample('same-model-a','\"SN\"','OFS-11111111-1111-4111-8111-111111111111'); SELECT pg_temp.make_sample('same-model-b','\"SN\"','OFS-22222222-2222-4222-8222-222222222222'); RESET ROLE;";
script += check("(SELECT s.product_code FROM public.vendor_samples s JOIN fixtures f ON f.id=s.id WHERE f.name='model')='KK-013' AND (SELECT r.product_code FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name='model')='KK-013'", 'Sample and frozen reference capture authoritative model code');
script += check("(SELECT r.request_payload->>'sku' FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name='model')='OFS-00000000-0000-4000-8000-000000000000'", 'Raw technical source SKU stays in idempotent request identity');
script += check("(SELECT s.product_code FROM public.vendor_samples s JOIN fixtures f ON f.id=s.id WHERE f.name='legacy')='KS-003' AND (SELECT s.product_code FROM public.vendor_samples s JOIN fixtures f ON f.id=s.id WHERE f.name='null')='KK-014'", 'Old backend without model code and explicit null remain compatible');
script += check("(SELECT count(DISTINCT r.request_payload->>'sku') FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name LIKE 'same-model-%' AND r.product_code='SN')=2", 'Two products sharing a model retain distinct technical identities');
script += service + `DO $retry$ DECLARE r public.vendor_sample_product_references%ROWTYPE; sid uuid; BEGIN SELECT x.* INTO r FROM public.vendor_sample_product_references x JOIN fixtures f ON f.id=x.sample_id WHERE f.name='model'; SELECT id INTO sid FROM public.vendor_create_ofissio_sample((SELECT auth_id FROM actors WHERE name='sourcing'),r.request_payload->'sample',jsonb_build_object('id',r.product_id,'sku',r.request_payload->>'sku','model_code','CHANGED-LIVE-MODEL'),r.sample_id); IF sid<>r.sample_id THEN RAISE EXCEPTION 'Retry identity mismatch'; END IF; END $retry$; RESET ROLE;`;
script += check("(SELECT r.product_code FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name='model')='KK-013'", 'Retry reuses original snapshot even if live model changes');
for (const [label, model] of [['blank','""'],['spaces','" KK-013 "'],['number','42'],['object','{}'],['invalid','"KK:013"'],['long',JSON.stringify('X'.repeat(101))]]) {
  script += service + `SELECT pg_temp.reject(${quote(`SELECT pg_temp.make_sample('invalid-${label}',${quote(model)}::jsonb);`)}); RESET ROLE; SELECT 'PASS | Reject invalid model ${label}';`;
}
for (const role of ['sourcing','hrd','super_admin','direksi','finance']) {
  script += actor(role) + "SELECT pg_temp.reject('SELECT public.vendor_create_ofissio_sample(null,''{}'',''{}'',gen_random_uuid());'); RESET ROLE;";
  script += `SELECT 'PASS | ${role} cannot invoke service-only creation';`;
}
for (const [role, expected] of [['sourcing',1],['hrd',1],['super_admin',1],['direksi',1],['finance',0]]) {
  script += actor(role) + check(`(SELECT count(*) FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name='model')=${expected}`, role + ' reference RLS stays correct') + 'RESET ROLE;';
}
for (const role of ['sourcing','super_admin']) {
  script += actor(role) + `SELECT pg_temp.reject('UPDATE public.vendor_samples SET product_code=''ALTERED'' WHERE id=(SELECT id FROM fixtures WHERE name=''model'');'); RESET ROLE; SELECT 'PASS | ${role} cannot rewrite frozen model code';`;
}
script += service + "SELECT pg_temp.reject('UPDATE public.vendor_sample_product_references SET product_name=''ALTERED'' WHERE sample_id=(SELECT id FROM fixtures WHERE name=''model'');'); RESET ROLE; SELECT 'PASS | Service role also cannot mutate frozen reference';";
script += check("NOT EXISTS(SELECT FROM public.vendor_candidates c JOIN fixtures f ON f.candidate_id=c.id WHERE c.operational_status<>'NOT_ACTIVE' OR c.qualification_status IN ('APPROVED','PENDING_APPROVAL'))", 'Capturing a model does not approve or activate vendor');
script += rollback + rollback;
script += check("(SELECT r.product_code FROM public.vendor_sample_product_references r JOIN fixtures f ON f.id=r.sample_id WHERE f.name='model')='KK-013'", 'Rollback twice preserves already captured model snapshots');
script += 'ROLLBACK;';
let output;
try { output = sql(script); }
finally { for (const { name, value } of sequences) sql(`SELECT setval(${quote(name)},${value.last_value},${value.is_called});`); }
assert.equal(sql('BEGIN READ ONLY;' + dataHash + securityHash + 'ROLLBACK;'), before, 'All existing rows, policies, functions, ACLs, owners and guards must return to baseline');
const results = output.split('\n').filter(line => line.startsWith('PASS | '));
results.push(`PASS | ${tables.length} existing tables unchanged after isolated rollback; original security and sequence counters restored`);
const report = { checked_at: new Date().toISOString(), container, network: 'none', published_ports: 0, results, passed: results.length, production_accessed: false, fixture_data_left: false };
fs.mkdirSync('docs/vendor-management/product-model-evidence', { recursive: true });
fs.writeFileSync('docs/vendor-management/product-model-evidence/DATABASE_RESULTS.json', JSON.stringify(report, null, 2) + '\n');
console.log(results.join('\n'));
