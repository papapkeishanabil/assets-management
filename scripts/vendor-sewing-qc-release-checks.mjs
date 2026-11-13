// Pure SQL/validation builders. Import never connects to a database.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { snapshotSql as installedSnapshot, privilegesSql as installedPrivileges, validateBefore as validateInstalled, functions as qualificationFunctions, functionNames as qualificationNames, postChecksSql as qualificationChecks, hash, same, target, quote } from './vendor-qualification-release-checks.mjs';
import { functions as phase45Functions } from './vendor-phase45-release-checks.mjs';
export { hash, same, target, quote };
export function assertReleasePins() {
 const report=JSON.parse(fs.readFileSync('docs/vendor-management/sewing-qc-evidence/RELEASE_PREPARATION.json'));
 assert.equal(report.target,target);
 for(const [file,expected] of Object.entries(report.source_sha256)) assert.equal(hash(fs.readFileSync(file)),expected,'Release source changed: '+file);
}
const table = 'vendor_qc_parameter_guides', helper = 'vendor_qc_rubric_snapshot', record = 'vendor_record_sample_qc';
const review = JSON.parse(fs.readFileSync('docs/vendor-management/sewing-qc-evidence/BUILD_REVIEW.json'));
export const source = ['supabase/migrations/202611120002_vendor_sewing_qc_rubric.sql'].map(file => { const sql = fs.readFileSync(file, 'utf8'); assert.equal(hash(sql), review.source_sha256[file]); return { file, sql, sha256: hash(sql) }; });
export const newBuckets = [];
const migration = source[0].sql.replaceAll('\r','');
const validation = migration.match(/\$validation\$([\s\S]*?)\$validation\$/)[1];
const previousSelection = "SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',parameter_name,'weight',weight) ORDER BY display_order,id),'[]') INTO rubric FROM public.vendor_qc_parameters WHERE is_active AND (category_id IS NULL OR category_id=c.category_id);";
const newSelection = 'SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) INTO rubric;';
const previousKeys = "'reinspection_note','edit_reason'", newKeys = previousKeys + ",'expected_rubric'";
const originalRecord = phase45Functions.find(f => f.name === record).body;
const expectedRecord = originalRecord.replace(previousSelection,newSelection).replace(previousKeys,newKeys).replace(' IF jsonb_array_length(rubric)=0',validation+' IF jsonb_array_length(rubric)=0');
const expectedHelper = migration.match(/CREATE OR REPLACE FUNCTION public\.vendor_qc_rubric_snapshot\([\s\S]*?AS \$\$([\s\S]*?)\$\$;/)[1];
const originalBody = body => body.replace(validation,'').replace(newKeys,previousKeys).replace(newSelection,previousSelection);
export const privilegesSql = `SELECT (${installedPrivileges})||jsonb_build_object('installed_qualification_checks',(${qualificationChecks})-'requests_empty')`;
export const snapshotSql = `SELECT s||jsonb_build_object(
 'baseline',(s->'baseline')||jsonb_build_object('vendor_qualification_requests',(SELECT jsonb_build_object('count',count(*),'checksum',md5(coalesce(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text COLLATE "C")::text,''))) FROM public.vendor_qualification_requests x)),
 'guides_objects',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',relname,'owner',pg_get_userbyid(relowner),'rls',relrowsecurity,'comment',obj_description(oid,'pg_class')) ORDER BY relname),'[]') FROM pg_class WHERE relnamespace='public'::regnamespace AND relname='${table}'),
 'guides_columns',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',column_name,'type',data_type,'nullable',is_nullable) ORDER BY ordinal_position),'[]') FROM information_schema.columns WHERE table_schema='public' AND table_name='${table}'),
 'sewing_category',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]') FROM public.vendor_categories WHERE lower(btrim(name))='jahit'),
 'rubric_seed',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',parameter_name) ORDER BY parameter_name),'[]') FROM public.vendor_qc_parameters WHERE category_id IS NULL)) FROM (SELECT (${installedSnapshot}) s) input`;
export function stable(snapshot) {
 const value = structuredClone(snapshot);
 for(const key of ['guides_objects','guides_columns','executor','database','ddl_permissions']) delete value[key];
 value.functions = value.functions.filter(f => f.name !== helper).map(f => f.name === record ? {...f,source:originalBody(f.source)} : f);
 value.policies = value.policies.filter(p => p.tablename !== table);
 value.relations = value.relations.filter(r => r.name !== table);
 delete value.rls['public.'+table];
 for(const key of ['functions','policies','relations','triggers','buckets']) value[key].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
 return value;
}
const originalBodySql = expression => `replace(replace(replace(${expression},${quote(validation)},''),${quote(newKeys)},${quote(previousKeys)}),${quote(newSelection)},${quote(previousSelection)})`;
function stableSql(expression) {
 return `SELECT (s-'guides_objects'-'guides_columns'-'executor'-'database'-'ddl_permissions')||jsonb_build_object(
 'functions',(SELECT coalesce(jsonb_agg(CASE WHEN x->>'name'='${record}' THEN jsonb_set(x,'{source}',to_jsonb(${originalBodySql("x->>'source'")})) ELSE x END ORDER BY x->>'signature'),'[]') FROM jsonb_array_elements(s->'functions') x WHERE x->>'name'<>'${helper}'),
 'policies',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'policies') x WHERE x->>'tablename'<>'${table}'),
 'relations',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'relations') x WHERE x->>'name'<>'${table}'),
 'rls',(s->'rls')-'public.${table}') FROM (SELECT (${expression}) s) input`;
}
export function validateBefore(s, privileges) {
 assert.equal(Object.keys(s.baseline).length,29); assert.equal(s.guides_objects.length,0,'Guides already exist; inspect outcome before retry');
 assert.equal(s.functions.filter(f=>f.name===helper).length,0,'Private helper collision');
 assert.equal(s.sewing_category.length,1,'Exactly one Jahit category required');
 for(const name of ['Kesesuaian Spek','Ukuran/Gramasi','Hasil Pengerjaan','Bahan/Warna','Finishing','Fungsi/Ketahanan']) assert.equal(s.rubric_seed.filter(p=>p.name.toLowerCase()===name.toLowerCase()).length,1,name);
 assert.equal(s.workflow_objects.length,1); assert.equal(s.workflow_objects[0].rls,true); assert.equal(s.workflow_columns.length,10);
 for(const [key,value] of Object.entries(privileges.installed_qualification_checks)) assert.equal(value,true,'Installed qualification '+key);
 const publicNames = new Set(['vendor_qualification_access','vendor_qualification_status','vendor_refresh_qualification','vendor_submit_qualification','vendor_qualification_queue']);
 for(const expected of qualificationFunctions) {
  const fn=s.functions.find(f=>f.name===expected.name); assert.ok(fn,expected.name); assert.equal(fn.source,expected.body);
  assert.equal(fn.definer,expected.definer); assert.equal(fn.volatility,expected.volatility); assert.equal(fn.authenticated_execute,publicNames.has(fn.name)); assert.equal(fn.anon_execute,false);
  assert.ok(['postgres','supabase_admin'].includes(fn.owner)); assert.ok(fn.config?.includes('search_path=public, pg_temp'));
 }
 const masked=structuredClone(s); delete masked.baseline.vendor_qualification_requests;
 masked.workflow_objects=[]; masked.workflow_columns=[]; masked.functions=masked.functions.filter(f=>!qualificationNames.includes(f.name));
 validateInstalled(masked,privileges);
}
export const postChecksSql = `SELECT jsonb_build_object(
 'guides_rls',(SELECT relrowsecurity FROM pg_class WHERE oid='public.${table}'::regclass),
 'six_seed_guides',(SELECT count(*)=6 AND bool_and(is_active AND material_source='HARMAS') FROM public.${table}),
 'sewing_scope',(SELECT count(*)=6 FROM public.${table} g JOIN public.vendor_categories c ON c.id=g.category_id JOIN public.vendor_qc_parameters p ON p.id=g.parameter_id WHERE lower(btrim(c.name))='jahit' AND p.category_id IS NULL),
 'policies_complete',(SELECT count(*)=3 AND bool_and(roles=ARRAY['authenticated']::name[] AND ((cmd='SELECT' AND qual='is_app_role(ARRAY[''sourcing''::text, ''hrd''::text, ''super_admin''::text, ''direksi''::text])') OR (cmd='INSERT' AND with_check='is_app_role(ARRAY[''hrd''::text, ''super_admin''::text])') OR (cmd='UPDATE' AND qual='is_app_role(ARRAY[''hrd''::text, ''super_admin''::text])' AND with_check=qual))) FROM pg_policies WHERE schemaname='public' AND tablename='${table}'),
 'unsafe_privileges_revoked',NOT EXISTS(SELECT FROM unnest(ARRAY['DELETE','TRUNCATE','TRIGGER','REFERENCES','MAINTAIN']) p WHERE has_table_privilege('authenticated','public.${table}',p)) AND NOT has_table_privilege('anon','public.${table}','SELECT'),
 'private_helper',NOT has_function_privilege('authenticated','public.${helper}(uuid,text)','EXECUTE') AND NOT has_function_privilege('anon','public.${helper}(uuid,text)','EXECUTE'),
 'recording_source',(SELECT replace(prosrc,chr(13),'')=${quote(expectedRecord)} FROM pg_proc WHERE oid='public.${record}(uuid,jsonb,uuid,timestamptz)'::regprocedure),
 'helper_source',(SELECT replace(prosrc,chr(13),'')=${quote(expectedHelper)} AND NOT prosecdef AND provolatile='s' AND pg_get_userbyid(proowner) IN ('postgres','supabase_admin') AND 'search_path=public, pg_temp'=ANY(proconfig) FROM pg_proc WHERE oid='public.${helper}(uuid,text)'::regprocedure))`;
export function validateChecks(checks) { for(const [key,value] of Object.entries(checks)) assert.equal(value,true,key); }
export function validateAfter(before,after) {
 assert.ok(same(stable(before),stable(after)),'Existing 29-table data/schema/security baseline changed');
 assert.equal(after.guides_objects.length,1); assert.equal(after.guides_objects[0].rls,true); assert.equal(after.guides_objects[0].comment,'HARMAS sewing QC guidance 202611120002');
 assert.ok(['postgres','supabase_admin'].includes(after.guides_objects[0].owner)); assert.equal(after.guides_columns.length,7);
 const fn=after.functions.find(f=>f.name===helper); assert.ok(fn && !fn.definer && !fn.authenticated_execute && !fn.anon_execute); assert.equal(fn.source,expectedHelper);
 assert.equal(after.functions.find(f=>f.name===record).source,expectedRecord);
}
const body=migration.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,''); assert.ok(!/^BEGIN;|\bCOMMIT;/m.test(body));
export function instrument(before,{database='postgres',executor=before.executor}={}) {
 assert.ok(database==='postgres'||/^sewing_qc_restore(?:_[a-f0-9]{8})?$/.test(database)); assert.ok(['postgres','supabase_admin'].includes(executor));
 const original=quote(JSON.stringify(before))+'::jsonb';
 return `BEGIN;SET LOCAL timezone='UTC';SET LOCAL search_path=public,pg_temp;SET LOCAL lock_timeout='10s';SET LOCAL statement_timeout='120s';
 DO $sewing_pre$ BEGIN IF current_database()<>${quote(database)} OR current_user<>${quote(executor)} THEN RAISE EXCEPTION 'Executor/database mismatch'; END IF;
 IF (${snapshotSql}) IS DISTINCT FROM ${original} THEN RAISE EXCEPTION 'Baseline changed before migration'; END IF; END $sewing_pre$;
 ${body}
 DO $sewing_post$ BEGIN IF (${stableSql(snapshotSql)}) IS DISTINCT FROM (${stableSql(`SELECT ${original}`)}) THEN RAISE EXCEPTION 'Existing baseline/security changed'; END IF;
 IF EXISTS(SELECT FROM jsonb_each((${postChecksSql})) c WHERE c.value<>'true'::jsonb) THEN RAISE EXCEPTION 'Sewing rubric postchecks failed'; END IF; END $sewing_post$;
 NOTIFY pgrst,'reload schema';COMMIT;`;
}
