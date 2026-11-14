// Pure builders for the installed Phase 1-5 + qualification + sewing baseline.
// No network or database connection occurs on import.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { snapshotSql as installedSnapshot, privilegesSql as installedPrivileges, postChecksSql as sewingChecks } from './vendor-sewing-qc-release-checks.mjs';
export const target = 'https://uwlxkwyauxwewoexfgwi.supabase.co';
export const migrationFile = 'supabase/migrations/202611130001_vendor_ofissio_model_code.sql';
export const rollbackFile = 'supabase/rollbacks/202611130001_vendor_ofissio_model_code_rollback.sql';
export const hash = value => createHash('sha256').update(value).digest('hex');
export const same = isDeepStrictEqual;
export const quote = value => "'" + value.replaceAll("'", "''") + "'";
export const ident = value => '"' + value.replaceAll('"', '""') + '"';
const rpc = 'vendor_create_ofissio_sample';
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r', '');
export const migration = read(migrationFile), rollback = read(rollbackFile);
const functionBody = text => text.match(/CREATE OR REPLACE FUNCTION public\.vendor_create_ofissio_sample\([\s\S]*?AS \$\$([\s\S]*?)\$\$;/)[1];
export const oldBody = functionBody(read('supabase/migrations/202611110003_vendor_sample_ofissio_references.sql'));
export const newBody = functionBody(migration);
export const source = [{ file: migrationFile, sql: migration, sha256: hash(fs.readFileSync(migrationFile)) }];
export const newBuckets = [];
export function assertReleasePins() {
  const review = JSON.parse(fs.readFileSync('docs/vendor-management/product-model-evidence/IMPLEMENTATION_REVIEW.json'));
  for (const [file, expected] of Object.entries(review.source_sha256)) assert.equal(hash(fs.readFileSync(file)), expected, 'Reviewed integration file changed: ' + file);
  const pins = JSON.parse(fs.readFileSync('docs/vendor-management/product-model-evidence/BACKUP_PREPARATION.json'));
  assert.equal(pins.target, target);
  for (const [file, expected] of Object.entries(pins.source_sha256)) assert.equal(hash(fs.readFileSync(file)), expected, 'Backup helper changed: ' + file);
}
export const snapshotSql = `SELECT s||jsonb_build_object('baseline',(s->'baseline')||jsonb_build_object('vendor_qc_parameter_guides',
 (SELECT jsonb_build_object('count',count(*),'checksum',md5(coalesce(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text COLLATE "C")::text,''))) FROM public.vendor_qc_parameter_guides x)))
 FROM (SELECT (${installedSnapshot}) s) input`;
export const privilegesSql = `SELECT (${installedPrivileges})||jsonb_build_object('installed_sewing_checks',(${sewingChecks}),
 'model_rpc_service',has_function_privilege('service_role','public.${rpc}(uuid,jsonb,jsonb,uuid)','EXECUTE'),
 'model_rpc_replace',(SELECT pg_has_role(current_user,proowner,'USAGE') FROM pg_proc WHERE oid='public.${rpc}(uuid,jsonb,jsonb,uuid)'::regprocedure))`;
export function validateBefore(snapshot, privileges) {
  assert.equal(Object.keys(snapshot.baseline).length, 30);
  assert.equal(snapshot.guides_objects.length, 1); assert.equal(snapshot.guides_objects[0].rls, true);
  assert.equal(snapshot.workflow_objects.length, 1); assert.equal(snapshot.workflow_objects[0].rls, true);
  assert.ok(snapshot.map_view.options.includes('security_invoker=true'));
  assert.ok(snapshot.sample_view.options.includes('security_invoker=true'));
  const model = snapshot.functions.find(f => f.name === rpc);
  assert.ok(model, 'Ofissio RPC required');
  assert.equal(model.source, oldBody, 'Model RPC differs from installed baseline; inspect outcome before retry');
  assert.equal(model.definer, true); assert.equal(model.anon_execute, false); assert.equal(model.authenticated_execute, false);
  assert.ok(model.config.includes('search_path=public, pg_temp'));
  assert.ok(['postgres', 'supabase_admin'].includes(model.owner));
  for (const helper of ['is_app_role', 'my_profile_id']) {
    const f = snapshot.functions.find(f => f.name === helper);
    assert.ok(f?.definer && !f.anon_execute && f.authenticated_execute, helper + ' security');
  }
  for (const [key, value] of Object.entries(privileges)) {
    if (['executor', 'database'].includes(key)) continue;
    if (value && typeof value === 'object') for (const [check, result] of Object.entries(value)) assert.equal(result, true, key + '.' + check);
    else assert.equal(value, true, 'Missing release privilege: ' + key);
  }
}
export function stable(snapshot, { schemaOnly = false } = {}) {
  const s = structuredClone(snapshot);
  for (const key of ['executor', 'database', 'ddl_permissions']) delete s[key];
  if (schemaOnly) {
    delete s.baseline; delete s.storage_objects_checksum;
    s.buckets = s.buckets.map(({ objects, ...bucket }) => bucket);
  }
  // Snapshot only the reviewed old/new body as equivalent; every other function
  // field and every other routine remains part of the comparison.
  s.functions = s.functions.map(f => !schemaOnly && f.name === rpc && f.source === newBody ? { ...f, source: oldBody } : f);
  for (const key of ['map_view', 'sample_view', 'reference_relation', 'storage_acl']) if (Array.isArray(s[key]?.acl)) s[key].acl.sort();
  for (const key of ['functions', 'relations']) for (const item of s[key] || []) if (Array.isArray(item.acl)) item.acl.sort();
  for (const key of ['functions', 'policies', 'relations', 'triggers', 'buckets']) if (s[key]) s[key].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
  return s;
}
export const postChecksSql = `SELECT jsonb_build_object(
 'model_body',(SELECT replace(prosrc,chr(13),'')=${quote(newBody)} FROM pg_proc WHERE oid='public.${rpc}(uuid,jsonb,jsonb,uuid)'::regprocedure),
 'service_only',has_function_privilege('service_role','public.${rpc}(uuid,jsonb,jsonb,uuid)','EXECUTE') AND NOT has_function_privilege('anon','public.${rpc}(uuid,jsonb,jsonb,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.${rpc}(uuid,jsonb,jsonb,uuid)','EXECUTE'),
 'reference_rls',(SELECT relrowsecurity FROM pg_class WHERE oid='public.vendor_sample_product_references'::regclass),
 'reference_immutable',EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.vendor_sample_product_references'::regclass AND tgname='trg_vendor_product_reference_immutable' AND tgenabled='O'))`;
export function validateChecks(checks) { for (const [key, value] of Object.entries(checks)) assert.equal(value, true, key); }
export function validateAfter(before, after) {
  assert.ok(same(stable(before), stable(after)), 'Existing data/schema/owner/ACL/RLS/guards changed');
  const f = after.functions.find(f => f.name === rpc);
  assert.equal(f.source, newBody); assert.ok(f.definer && !f.anon_execute && !f.authenticated_execute);
}
export function sqlBody(text) {
  return text.replaceAll('\r', '').replace(/^BEGIN;\s*$/gm, '').replace(/^COMMIT;\s*$/gm, '');
}
export function instrument(before, { database, executor = 'supabase_admin' }) {
  assert.ok(database === 'postgres' || database === 'model_restore');
  assert.ok(['postgres', 'supabase_admin'].includes(executor));
  const original = quote(JSON.stringify(before));
  // Pre/post snapshots are evaluated exactly once; no JIT amplification.
  return `BEGIN; SET LOCAL jit=off; SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='120s'; SET LOCAL timezone='UTC';
  CREATE TEMP TABLE model_release_snapshot(value jsonb,after_value jsonb) ON COMMIT DROP;
  INSERT INTO model_release_snapshot(value) SELECT (${snapshotSql});
  DO $pre$ BEGIN IF current_database()<>${quote(database)} OR current_user<>${quote(executor)} THEN RAISE EXCEPTION 'Executor/database mismatch'; END IF;
   IF (SELECT value FROM model_release_snapshot) IS DISTINCT FROM ${original}::jsonb THEN RAISE EXCEPTION 'Baseline changed before migration'; END IF; END $pre$;
  ${sqlBody(migration)}
  UPDATE model_release_snapshot SET after_value=(${snapshotSql});
  DO $post$ DECLARE observed jsonb; adjusted jsonb; BEGIN
   SELECT after_value INTO observed FROM model_release_snapshot;
   IF NOT EXISTS(SELECT FROM jsonb_array_elements(observed->'functions') f WHERE f->>'name'=${quote(rpc)} AND f->>'source'=${quote(newBody)}) THEN RAISE EXCEPTION 'Model RPC postcheck failed'; END IF;
   SELECT jsonb_set(observed,'{functions}',jsonb_agg(CASE WHEN f->>'name'=${quote(rpc)} THEN jsonb_set(f,'{source}',to_jsonb(${quote(oldBody)}::text)) ELSE f END ORDER BY f->>'signature')) INTO adjusted FROM jsonb_array_elements(observed->'functions') f;
   IF adjusted IS DISTINCT FROM (SELECT value FROM model_release_snapshot) THEN RAISE EXCEPTION 'Existing baseline/security changed during migration'; END IF;
  END $post$;
  SELECT after_value FROM model_release_snapshot;
  COMMIT;`;
}
