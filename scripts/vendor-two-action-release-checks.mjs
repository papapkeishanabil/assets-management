// Pure builders. Production SQL is read-only unless an independently authorized
// migration executor explicitly submits instrument(). Import opens no connection.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { snapshotSql as installedSnapshot, privilegesSql as installedPrivileges,
  validateBefore as validateInstalled, oldBody, newBody,
  postChecksSql as modelChecks, stable as installedStable,
  hash, same, target, quote, ident, sqlBody } from './vendor-ofissio-model-release-checks.mjs';
export { hash, same, target, quote, ident };
export const evidenceDir = 'docs/vendor-management/two-action-sample-evidence';
export const migrationFile = 'supabase/migrations/202611140001_vendor_sample_two_actions.sql';
export const rollbackFile = 'supabase/rollbacks/202611140001_vendor_sample_two_actions_rollback.sql';
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r', '');
export const migration = read(migrationFile), rollback = read(rollbackFile);
export const source = [{ file: migrationFile, sql: migration, sha256: hash(fs.readFileSync(migrationFile)) }];
const table = 'vendor_sample_workflow_requests';
const marker = 'HARMAS two-action samples 202611140001';
const publicNames = new Set(['vendor_sample_workflow_access', 'vendor_assign_sample', 'vendor_complete_sample']);
export const functions = [...migration.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(([\s\S]*?)\)\s*\nRETURNS ([\s\S]*?)AS \$\$([\s\S]*?)\$\$;/g)].map(m => ({
  name: m[1], body: m[4], definer: /SECURITY DEFINER/.test(m[3]),
  volatility: /STABLE/.test(m[3]) ? 's' : 'v', app: publicNames.has(m[1]),
  service: m[1] === 'vendor_create_assigned_ofissio_sample',
}));
assert.equal(functions.length, 5);
export const functionNames = functions.map(f => f.name);
export function assertReleasePins() {
  const review = JSON.parse(fs.readFileSync(evidenceDir + '/IMPLEMENTATION_REVIEW.json'));
  for (const { path: file, sha256_lf: expected } of review.sources)
    assert.equal(hash(read(file)), expected, 'Reviewed feature changed: ' + file);
  const pins = JSON.parse(fs.readFileSync(evidenceDir + '/RELEASE_PREPARATION.json'));
  assert.equal(pins.target, target);
  for (const [file, expected] of Object.entries(pins.source_sha256))
    assert.equal(hash(fs.readFileSync(file)), expected, 'Release helper changed: ' + file);
}
export const snapshotSql = `SELECT s||jsonb_build_object(
 'two_action_objects',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',relname,'owner',pg_get_userbyid(relowner),'rls',relrowsecurity,'comment',obj_description(oid,'pg_class')) ORDER BY relname),'[]') FROM pg_class WHERE relnamespace='public'::regnamespace AND relname='${table}'),
 'two_action_columns',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',column_name,'type',data_type,'nullable',is_nullable) ORDER BY ordinal_position),'[]') FROM information_schema.columns WHERE table_schema='public' AND table_name='${table}'),
 'two_action_triggers',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',t.tgname,'enabled',t.tgenabled::text,'definition',pg_get_triggerdef(t.oid)) ORDER BY t.tgname),'[]') FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND c.relname='${table}' AND NOT t.tgisinternal)) FROM (SELECT (${installedSnapshot}) s) input`;
export const privilegesSql = `SELECT (${installedPrivileges})||jsonb_build_object('installed_model_checks',(${modelChecks}))`;
export function validateBefore(s, privileges) {
  assert.equal(s.functions.find(f => f.name === 'vendor_create_ofissio_sample')?.source, newBody, 'Live model-code baseline required');
  const masked = structuredClone(s);
  masked.functions.find(f => f.name === 'vendor_create_ofissio_sample').source = oldBody;
  validateInstalled(masked, privileges);
  assert.equal(s.two_action_objects.length, 0, 'Workflow already exists; inspect outcome before retry');
  assert.equal(s.two_action_columns.length, 0);
  assert.equal(s.two_action_triggers.length, 0);
  assert.equal(s.functions.filter(f => functionNames.includes(f.name)).length, 0, 'Workflow function collision');
}
export function stable(snapshot, { schemaOnly = false } = {}) {
  // Never treat the old and new Ofissio bodies as equivalent for this release.
  const s = installedStable(snapshot, { schemaOnly: true });
  if (!schemaOnly) {
    s.baseline = structuredClone(snapshot.baseline);
    s.storage_objects_checksum = snapshot.storage_objects_checksum;
    s.buckets = structuredClone(snapshot.buckets);
  }
  for (const key of ['two_action_objects', 'two_action_columns', 'two_action_triggers']) delete s[key];
  s.functions = s.functions.filter(f => !functionNames.includes(f.name));
  s.policies = s.policies.filter(p => p.tablename !== table);
  s.relations = s.relations.filter(r => r.name !== table);
  s.triggers = s.triggers.filter(t => t.table !== table);
  delete s.rls['public.' + table];
  for (const key of ['functions', 'policies', 'relations', 'triggers', 'buckets']) s[key].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
  return s;
}
const expectedFunctions = functions.map(f => `(${quote(f.name)},${quote(f.body)},${f.definer},${quote(f.volatility)},${f.app},${f.service})`).join(',');
export const postChecksSql = `SELECT jsonb_build_object(
 'requests_empty',(SELECT count(*)=0 FROM public.${table}),
 'requests_rls',(SELECT relrowsecurity AND NOT relforcerowsecurity AND obj_description(oid,'pg_class')=${quote(marker)} AND pg_get_userbyid(relowner) IN ('postgres','supabase_admin') FROM pg_class WHERE oid='public.${table}'::regclass),
 'seven_columns',(SELECT count(*)=7 FROM information_schema.columns WHERE table_schema='public' AND table_name='${table}'),
 'client_select_only',has_table_privilege('authenticated','public.${table}','SELECT') AND NOT has_table_privilege('anon','public.${table}','SELECT') AND NOT has_table_privilege('service_role','public.${table}','SELECT') AND NOT EXISTS(SELECT FROM unnest(ARRAY['INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES','MAINTAIN']) p WHERE has_table_privilege('authenticated','public.${table}',p) OR has_table_privilege('anon','public.${table}',p) OR has_table_privilege('service_role','public.${table}',p)),
 'policy_complete',(SELECT count(*)=1 AND bool_and(policyname='Vendor workflow own requests' AND cmd='SELECT' AND roles=ARRAY['authenticated']::name[] AND qual LIKE '%actor_id = my_profile_id()%' AND qual LIKE '%vendor_sample_workflow_access%') FROM pg_policies WHERE schemaname='public' AND tablename='${table}'),
 'immutable_trigger',(SELECT count(*)=1 AND bool_and(t.tgenabled='O' AND t.tgtype=31 AND t.tgfoid='public.vendor_sample_workflow_immutable()'::regprocedure) FROM pg_trigger t WHERE tgrelid='public.${table}'::regclass AND NOT tgisinternal),
 'exact_functions',(SELECT count(*)=5 AND bool_and(replace(p.prosrc,chr(13),'')=e.body AND p.prosecdef=e.definer AND p.provolatile::text=e.volatility AND 'search_path=public, pg_temp'=ANY(p.proconfig) AND pg_get_userbyid(p.proowner) IN ('postgres','supabase_admin') AND obj_description(p.oid,'pg_proc')=${quote(marker)} AND has_function_privilege('authenticated',p.oid,'EXECUTE')=e.app AND has_function_privilege('service_role',p.oid,'EXECUTE')=e.service AND NOT has_function_privilege('anon',p.oid,'EXECUTE')) FROM (VALUES ${expectedFunctions}) e(name,body,definer,volatility,app,service) JOIN pg_proc p ON p.pronamespace='public'::regnamespace AND p.proname=e.name),
 'installed_model_intact',NOT EXISTS(SELECT FROM jsonb_each((${modelChecks})) x WHERE x.value<>'true'::jsonb))`;
export function validateChecks(checks) { for (const [key, value] of Object.entries(checks)) assert.equal(value, true, key); }
export function validateAfter(before, after) {
  assert.ok(same(stable(before), stable(after)), 'Existing data/schema/owner/ACL/RLS/guards changed');
  assert.equal(after.two_action_objects.length, 1);
  assert.equal(after.two_action_objects[0].comment, marker);
  assert.equal(after.two_action_objects[0].rls, true);
  assert.equal(after.two_action_columns.length, 7);
  assert.equal(after.two_action_triggers.length, 1);
  for (const f of functions) {
    const observed = after.functions.filter(x => x.name === f.name);
    assert.equal(observed.length, 1, f.name);
    assert.equal(observed[0].source, f.body, f.name + ' body');
    assert.equal(observed[0].definer, f.definer);
    assert.equal(observed[0].authenticated_execute, f.app);
    assert.equal(observed[0].anon_execute, false);
  }
}
function stableSql(expression) {
  return `SELECT (s-'two_action_objects'-'two_action_columns'-'two_action_triggers')||jsonb_build_object(
   'functions',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'functions') x WHERE NOT x->>'name'=ANY(ARRAY[${functionNames.map(quote)}])),
   'policies',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'policies') x WHERE x->>'tablename'<>'${table}'),
   'relations',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'relations') x WHERE x->>'name'<>'${table}'),
   'triggers',(SELECT coalesce(jsonb_agg(x ORDER BY x::text COLLATE "C"),'[]') FROM jsonb_array_elements(s->'triggers') x WHERE x->>'table'<>'${table}'),
   'rls',(s->'rls')-'public.${table}') FROM (SELECT (${expression}) s) input`;
}
export function instrument(before, { database = 'postgres', executor = before.executor } = {}) {
  assert.ok(['postgres', 'model_restore'].includes(database));
  assert.ok(['postgres', 'supabase_admin'].includes(executor));
  const original = `${quote(JSON.stringify(before))}::jsonb`;
  return `BEGIN;SET LOCAL jit=off;SET LOCAL search_path=public,pg_temp;SET LOCAL lock_timeout='10s';SET LOCAL statement_timeout='120s';SET LOCAL timezone='UTC';
   CREATE TEMP TABLE two_action_release_snapshot(value jsonb,after_value jsonb) ON COMMIT DROP;
   INSERT INTO two_action_release_snapshot(value) SELECT (${snapshotSql});
   DO $pre$ BEGIN IF current_database()<>${quote(database)} OR current_user<>${quote(executor)} THEN RAISE EXCEPTION 'Executor/database mismatch'; END IF;
   IF (SELECT value FROM two_action_release_snapshot) IS DISTINCT FROM ${original} THEN RAISE EXCEPTION 'Baseline changed before migration'; END IF; END $pre$;
   ${sqlBody(migration)}
   UPDATE two_action_release_snapshot SET after_value=(${snapshotSql});
   DO $post$ BEGIN
   IF (${stableSql('SELECT after_value FROM two_action_release_snapshot')}) IS DISTINCT FROM (${stableSql('SELECT value FROM two_action_release_snapshot')}) THEN RAISE EXCEPTION 'Existing baseline/security changed during migration'; END IF;
   IF EXISTS(SELECT FROM jsonb_each((${postChecksSql})) x WHERE x.value<>'true'::jsonb) THEN RAISE EXCEPTION 'Two-action schema postcheck failed'; END IF;
   END $post$;SELECT after_value FROM two_action_release_snapshot;COMMIT;`;
}
