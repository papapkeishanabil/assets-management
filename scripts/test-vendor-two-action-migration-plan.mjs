// Authorization and backup predicates only; no production connection or mutation.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { target, hash } from './vendor-two-action-release-checks.mjs';
import { sqlFiles, validateAuthorization, validateBackupManifest, backupNeedsRefresh, validateLiveCompatibility } from './vendor-two-action-migration-plan.mjs';
const source = { a: 'a', b: 'b', c: 'c', d: 'd' };
const preparation = { target, source_sha256: source };
const approval = { target, explicit_user_approval: true, consumed: false, approval_scope: 'migration-202611140001', user_quote: 'Setuju migration sampel dua langkah ke HARMAS produksi', sql_files: sqlFiles, release_source_sha256: source };
const checks = [];
function check(name, fn) { fn(); checks.push({ name, pass: true }); console.log('PASS ' + name); }
check('Exact target/SQL/source and explicit user authorization accepted', () => validateAuthorization(approval, preparation));
for (const [name, patch] of [
  ['Wrong project rejected', { target: 'https://other.supabase.co' }],
  ['Missing explicit authorization rejected', { explicit_user_approval: false }],
  ['Consumed authorization rejected', { consumed: true }],
  ['Different SQL rejected', { sql_files: [] }],
  ['Different executor source rejected', { release_source_sha256: {} }],
  ['Unrelated approval rejected', { approval_scope: 'migration-202611130001' }],
]) check(name, () => assert.throws(() => validateAuthorization({ ...approval, ...patch }, preparation)));
const fresh = { baseline: { vendors: { count: 10, checksum: 'same' } }, storage_objects_checksum: 'same', functions: [], buckets: [], policies: [], relations: [], triggers: [], rls: {} };
const now = Date.now();
const manifest = { target, sql_files: sqlFiles, started_at: new Date(now - 60000).toISOString(), preflight_pass: true, database_backup_created: true, application_restore_verified: true, migrations_and_rollbacks_twice_offline: true, stale_transaction_rejected: true, storage_blob_backup_verified: true, restore_container_stopped: true, production_migration_executed: false, production_write_requests: 0, logical_restore_tables: 152, logical_restore_rows: 1951, dump_snapshot: fresh, post_dump_baseline: fresh };
check('Fully verified backup accepted', () => { validateBackupManifest(manifest, approval); assert.equal(backupNeedsRefresh(manifest, fresh, now), false); validateLiveCompatibility(manifest, fresh); });
check('Incomplete Storage rejected', () => assert.throws(() => validateBackupManifest({ ...manifest, storage_blob_backup_verified: false }, approval)));
check('Missing offline rehearsal rejected', () => assert.throws(() => validateBackupManifest({ ...manifest, migrations_and_rollbacks_twice_offline: false }, approval)));
check('Previously applied migration rejected', () => assert.throws(() => validateBackupManifest({ ...manifest, production_migration_executed: true }, approval)));
check('Old or invalid timestamp requires fresh read-only backup', () => { for (const started_at of [new Date(now - 3600000).toISOString(), 'invalid', new Date(now + 1).toISOString()]) assert.equal(backupNeedsRefresh({ ...manifest, started_at }, fresh, now), true); });
check('Data changed since dump requires fresh backup', () => assert.equal(backupNeedsRefresh(manifest, { ...fresh, baseline: { vendors: { count: 11, checksum: 'changed' } } }, now), true));
check('Storage changed since dump requires fresh backup', () => assert.equal(backupNeedsRefresh(manifest, { ...fresh, storage_objects_checksum: 'changed' }, now), true));
check('Schema/security change stops release', () => assert.throws(() => validateLiveCompatibility(manifest, { ...fresh, policies: [{ changed: true }] })));
check('Ordinary data changes do not weaken schema/security comparison', () => validateLiveCompatibility(manifest, { ...fresh, baseline: {} }));
const driver = fs.readFileSync('scripts/apply-approved-vendor-two-action-samples.mjs', 'utf8');
check('Single write connector call occurs after authorization consumption', () => { assert.equal([...driver.matchAll(/production\([^\n]*, true\)/g)].length, 1); assert.ok(driver.indexOf('approval.consumed = true') < driver.indexOf('const output = production(')); assert.match(driver, /loadAuthorization\(\); assert.ok\(same\(current, approval\)/); assert.match(driver, /fs.openSync\(lockFile, 'wx'\)/); assert.match(driver, /Executor|executor: fresh.executor/); });
check('No blind retry after ambiguous write outcome', () => { assert.match(driver, /MIGRATION_OUTCOME_REVIEW_REQUIRED/); assert.ok(!/approval.consumed\s*=\s*false/.test(driver)); });
fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/MIGRATION_HELPER_TESTS.json', JSON.stringify({ checked_at: new Date().toISOString(), production_connections: 0, production_writes: 0, passed: checks.length, checks, driver_sha256: hash(driver) }, null, 2) + '\n');
