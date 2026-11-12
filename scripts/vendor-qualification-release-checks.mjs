// Pure release validation. Importing this module never opens a database connection.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { snapshotSql as installedSnapshot, functions as catalogFunctions, hash, same, target, quote, privilegesSql as installedPrivileges, postChecksSql as catalogChecksSql } from './vendor-ofissio-release-checks.mjs';
import { functions as phase45Functions, newTables as phase45Tables } from './vendor-phase45-release-checks.mjs';
export { hash, same, target, quote };
export const privilegesSql = `SELECT (${installedPrivileges})||jsonb_build_object('installed_catalog_checks',(${catalogChecksSql})-'reference_empty')`;
const review = JSON.parse(fs.readFileSync('docs/vendor-management/qualification-workflow-evidence/BUILD_REVIEW.json'));
export const source = ['supabase/migrations/202611120001_vendor_qualification_workflow.sql'].map(file => { const sql = fs.readFileSync(file, 'utf8'); assert.equal(hash(sql), review.source_sha256[file]); return { file, sql, sha256: hash(sql) }; });
export const newBuckets = [];
export const functions = source.flatMap(({ sql }) => [...sql.replaceAll('\r', '').matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(([\s\S]*?)\)\s*\nRETURNS ([\s\S]*?)AS \$\$([\s\S]*?)\$\$;/g)].map(match => ({ name: match[1], body: match[4], definer: /SECURITY DEFINER/.test(match[3]), volatility: /STABLE/.test(match[3]) ? 's' : 'v' })));
assert.equal(functions.length, 10);
export const functionNames = functions.map(fn => fn.name);
const publicFunctions = new Set(['vendor_qualification_access', 'vendor_qualification_status', 'vendor_refresh_qualification', 'vendor_submit_qualification', 'vendor_qualification_queue']);
const table = 'vendor_qualification_requests';
export const snapshotSql = `SELECT s||jsonb_build_object(
 'baseline',(s->'baseline')||jsonb_build_object('vendor_sample_product_references',(SELECT jsonb_build_object('count',count(*),'checksum',md5(coalesce(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text COLLATE "C")::text,''))) FROM public.vendor_sample_product_references x)),
 'reference_relation',(SELECT jsonb_build_object('owner',pg_get_userbyid(relowner),'rls',relrowsecurity,'acl',(SELECT jsonb_agg(a::text ORDER BY a::text COLLATE "C") FROM unnest(relacl) a)) FROM pg_class WHERE oid='public.vendor_sample_product_references'::regclass),
 'workflow_objects',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',relname,'owner',pg_get_userbyid(relowner),'rls',relrowsecurity,'comment',obj_description(oid,'pg_class')) ORDER BY relname),'[]') FROM pg_class WHERE relnamespace='public'::regnamespace AND relname='${table}'),
 'workflow_columns',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',column_name,'type',data_type,'nullable',is_nullable) ORDER BY ordinal_position),'[]') FROM information_schema.columns WHERE table_schema='public' AND table_name='${table}')) FROM (SELECT (${installedSnapshot}) s) input`;
export function stable(snapshot) {
  const value = structuredClone(snapshot);
  for (const key of ['workflow_objects', 'workflow_columns', 'executor', 'database', 'ddl_permissions']) delete value[key];
  value.functions = value.functions.filter(fn => !functionNames.includes(fn.name));
  value.policies = value.policies.filter(policy => policy.tablename !== table);
  value.triggers = value.triggers.filter(trigger => !trigger.name.startsWith('trg_vendor_qualification_'));
  value.relations = value.relations.filter(relation => relation.name !== table);
  delete value.rls['public.' + table];
  for (const key of ['functions', 'policies', 'triggers', 'relations', 'buckets']) value[key].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
  return value;
}
export function stableSql(expression) {
  return `SELECT (s-'workflow_objects'-'workflow_columns'-'executor'-'database'-'ddl_permissions')||jsonb_build_object(
   'functions',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'functions') x WHERE NOT x->>'name'=ANY(ARRAY[${functionNames.map(quote).join(',')}])),
   'policies',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'policies') x WHERE x->>'tablename'<>'${table}'),
   'triggers',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'triggers') x WHERE x->>'name' NOT LIKE 'trg_vendor_qualification_%'),
   'relations',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'relations') x WHERE x->>'name'<>'${table}'),
   'buckets',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'buckets') x),
   'rls',(s->'rls')-'public.${table}') FROM (SELECT (${expression}) s) input`;
}
export function validateBefore(s, privileges) {
  assert.equal(Object.keys(s.baseline).length, 28); assert.equal(s.asset_vendor_orphans, 0);
  assert.ok(['postgres', 'supabase_admin'].includes(s.executor));
  for (const key of ['schema_create', 'references', 'sha256']) assert.equal(privileges[key], true, key);
  for (const [key, value] of Object.entries(privileges.installed_catalog_checks)) assert.equal(value, true, 'Installed Ofissio ' + key);
  assert.equal(s.workflow_objects.length, 0, 'Workflow exists; inspect migration outcome before retry');
  assert.equal(s.functions.filter(fn => functionNames.includes(fn.name)).length, 0, 'Workflow helper collision');
  assert.equal(s.catalog_objects.length, 1); assert.equal(s.catalog_columns.length, 15); assert.equal(s.reference_relation.rls, true);
  for (const name of ['user_profiles', 'roles', 'notifications', 'vendor_candidates', 'vendor_followups', 'vendor_locations', 'vendor_location_photos', ...phase45Tables]) assert.equal(s.rls['public.' + name], true, name);
  const phase45App = new Set(['vendor_sample_file_path', 'vendor_record_sample_qc', 'vendor_sampling_dashboard', 'vendor_sample_storage_access', 'vendor_approval_checklist', 'vendor_record_decision', 'activate_vendor_candidate', 'vendor_decision_file_access']);
  const phase45Anon = new Set(['vendor_sample_storage_access', 'vendor_decision_file_access']);
  for (const expected of [...phase45Functions, ...catalogFunctions]) {
    const fn = s.functions.find(fn => fn.name === expected.name); assert.ok(fn, expected.name);
    assert.equal(fn.source, expected.body); assert.equal(fn.definer, expected.definer); assert.equal(fn.volatility, expected.volatility);
    assert.ok(['postgres', 'supabase_admin'].includes(fn.owner)); assert.ok(fn.config?.includes('search_path=public, pg_temp'));
    assert.equal(fn.authenticated_execute, phase45App.has(fn.name) || fn.name === 'vendor_product_reference_storage_read', fn.name);
    assert.equal(fn.anon_execute, phase45Anon.has(fn.name) || fn.name === 'vendor_product_reference_storage_read', fn.name);
  }
  const bucket = s.buckets.find(bucket => bucket.id === 'vendor-product-references'); assert.ok(bucket && !bucket.public); assert.equal(bucket.file_size_limit, 5242880); assert.deepEqual(bucket.allowed_mime_types, ['image/jpeg', 'image/png', 'image/webp']);
  assert.equal(s.policies.filter(policy => policy.tablename === 'vendor_sample_product_references' || policy.policyname.startsWith('Vendor product reference files ')).length, 6);
  for (const name of ['is_app_role', 'my_profile_id']) { const fn = s.functions.find(fn => fn.name === name); assert.ok(fn?.definer && fn.authenticated_execute && !fn.anon_execute); assert.ok(fn.config?.includes('search_path=public, pg_temp')); }
  const exec = s.functions.find(fn => fn.name === 'exec_sql'); assert.ok(!exec || (!exec.anon_execute && !exec.authenticated_execute));
  assert.ok(s.sample_view?.options?.includes('security_invoker=true')); assert.ok(s.map_view?.options?.includes('security_invoker=true'));
  for (const trigger of [...s.triggers, ...s.archive_triggers]) if (['vendor_candidates', 'user_profiles', 'vendor_samples', 'vendor_sample_qc_runs', 'vendor_decisions', 'vendor_activations'].includes(trigger.table)) assert.equal(trigger.enabled, 'O');
}
export const postChecksSql = `SELECT jsonb_build_object(
 'requests_empty',(SELECT count(*)=0 FROM public.vendor_qualification_requests),
 'requests_rls',(SELECT relrowsecurity FROM pg_class WHERE oid='public.vendor_qualification_requests'::regclass),
 'application_metadata_only',has_column_privilege('authenticated','public.vendor_qualification_requests','id','SELECT') AND NOT has_column_privilege('authenticated','public.vendor_qualification_requests','basis_snapshot','SELECT') AND NOT has_column_privilege('anon','public.vendor_qualification_requests','id','SELECT'),
 'request_writes_revoked',NOT EXISTS(SELECT FROM unnest(ARRAY['INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES']) p WHERE has_table_privilege('authenticated','public.vendor_qualification_requests',p) OR has_table_privilege('anon','public.vendor_qualification_requests',p)),
 'policy_complete',(SELECT count(*)=1 AND bool_and(cmd='SELECT' AND qual='vendor_qualification_access(false)') FROM pg_policies WHERE schemaname='public' AND tablename='vendor_qualification_requests'),
 'active_request_unique',EXISTS(SELECT FROM pg_index WHERE indexrelid='public.idx_vendor_qualification_request_active'::regclass AND indisunique AND pg_get_expr(indpred,indrelid)='(invalidated_at IS NULL)'),
 'triggers_enabled',(SELECT count(*)=9 AND bool_and(tgenabled='O') FROM pg_trigger WHERE tgname LIKE 'trg_vendor_qualification_%' AND tgrelid IN(SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)))`;
export function validateChecks(checks) { for (const [key, value] of Object.entries(checks)) assert.equal(value, true, key); }
export function validateAfter(before, after) {
  assert.ok(same(stable(before), stable(after)), 'Existing 28-table data/schema/security baseline changed');
  assert.equal(after.workflow_objects.length, 1); assert.equal(after.workflow_objects[0].rls, true); assert.equal(after.workflow_objects[0].comment, 'HARMAS qualification workflow 202611120001'); assert.ok(['postgres', 'supabase_admin'].includes(after.workflow_objects[0].owner)); assert.equal(after.workflow_columns.length, 10);
  for (const expected of functions) { const fn = after.functions.find(fn => fn.name === expected.name); assert.ok(fn, expected.name); assert.equal(fn.source, expected.body); assert.equal(fn.definer, expected.definer); assert.equal(fn.volatility, expected.volatility); assert.ok(fn.config?.includes('search_path=public, pg_temp')); assert.ok(['postgres', 'supabase_admin'].includes(fn.owner)); assert.equal(fn.authenticated_execute, publicFunctions.has(fn.name)); assert.equal(fn.anon_execute, false); }
}
const body = source[0].sql.replace(/^BEGIN;\r?$/m, '').replace(/^COMMIT;\r?$/m, ''); assert.ok(!/^BEGIN;|^COMMIT;/m.test(body));
export function instrument(before, { database = 'postgres', executor = before.executor } = {}) {
  assert.ok(database === 'postgres' || /^qualification_restore(?:_[a-f0-9]{8})?$/.test(database)); assert.ok(['postgres', 'supabase_admin'].includes(executor));
  const original = `${quote(JSON.stringify(before))}::jsonb`;
  return `BEGIN;SET LOCAL timezone='UTC';SET LOCAL search_path=public,pg_temp;SET LOCAL lock_timeout='10s';SET LOCAL statement_timeout='120s';
   DO $qualification_pre$ BEGIN IF current_database()<>${quote(database)} OR current_user<>${quote(executor)} THEN RAISE EXCEPTION 'Executor/database mismatch';END IF; IF (${snapshotSql}) IS DISTINCT FROM ${original} THEN RAISE EXCEPTION 'Baseline changed before migration';END IF; END $qualification_pre$;
   ${body}
   DO $qualification_post$ BEGIN IF (${stableSql(snapshotSql)}) IS DISTINCT FROM (${stableSql(`SELECT ${original}`)}) THEN RAISE EXCEPTION 'Existing baseline/security/schema changed';END IF;
   IF EXISTS(SELECT FROM jsonb_each((${postChecksSql})) c WHERE c.value<>'true'::jsonb) THEN RAISE EXCEPTION 'Qualification postchecks failed';END IF;
   IF (SELECT count(*)<>10 OR NOT bool_and(replace(p.prosrc,chr(13),'')=e.body AND p.prosecdef=e.definer AND p.provolatile::text=e.volatility AND 'search_path=public, pg_temp'=ANY(p.proconfig) AND pg_get_userbyid(p.proowner) IN ('postgres','supabase_admin') AND has_function_privilege('authenticated',p.oid,'EXECUTE')=e.app AND NOT has_function_privilege('anon',p.oid,'EXECUTE')) FROM (VALUES ${functions.map(fn => `(${quote(fn.name)},${quote(fn.body)},${fn.definer},${quote(fn.volatility)},${publicFunctions.has(fn.name)})`).join(',')}) e(name,body,definer,volatility,app) JOIN pg_proc p ON p.pronamespace='public'::regnamespace AND p.proname=e.name) THEN RAISE EXCEPTION 'New function source/ACL mismatch';END IF;
   END $qualification_post$;NOTIFY pgrst,'reload schema';COMMIT;`;
}
