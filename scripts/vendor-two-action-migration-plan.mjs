// Pure authorization/backup predicates; no connection on import.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { target, source, hash, same, stable, assertReleasePins } from './vendor-two-action-release-checks.mjs';
export const approvalFile = '.vercel/two-action-migration-approval.json';
export const statusFile = '.vercel/two-action-migration-status.json';
export const preparationFile = 'docs/vendor-management/two-action-sample-evidence/MIGRATION_PREPARATION.json';
export const sqlFiles = source.map(({ file, sha256 }) => ({ file, sha256 }));
export function validateAuthorization(approval, preparation) {
  assert.equal(approval.target, target); assert.equal(preparation.target, target);
  assert.equal(approval.explicit_user_approval, true); assert.equal(approval.consumed, false);
  assert.equal(approval.approval_scope, 'migration-202611140001');
  assert.ok(typeof approval.user_quote === 'string' && approval.user_quote.trim().length > 0, 'User authorization evidence required');
  assert.ok(same(approval.sql_files, sqlFiles), 'Approved SQL differs from reviewed SQL');
  assert.ok(same(approval.release_source_sha256, preparation.source_sha256), 'Approved execution source differs');
  assert.ok(Object.keys(preparation.source_sha256).length >= 4, 'Execution sources must be pinned');
}
export function loadAuthorization() {
  assertReleasePins();
  const approval = JSON.parse(fs.readFileSync(approvalFile));
  const preparation = JSON.parse(fs.readFileSync(preparationFile));
  validateAuthorization(approval, preparation);
  for (const [file, digest] of Object.entries(preparation.source_sha256)) assert.equal(hash(fs.readFileSync(file)), digest, 'Execution source changed: ' + file);
  return approval;
}
export function validateBackupManifest(manifest, approval) {
  assert.equal(manifest.target, target); assert.ok(same(manifest.sql_files, approval.sql_files));
  for (const field of ['preflight_pass', 'database_backup_created', 'application_restore_verified', 'migrations_and_rollbacks_twice_offline', 'stale_transaction_rejected', 'storage_blob_backup_verified', 'restore_container_stopped']) assert.equal(manifest[field], true, field);
  assert.equal(manifest.production_migration_executed, false);
  assert.equal(manifest.production_write_requests, 0);
  assert.ok(manifest.logical_restore_tables >= 90);
  assert.ok(Number.isSafeInteger(manifest.logical_restore_rows) && manifest.logical_restore_rows >= 0);
  assert.ok(manifest.dump_snapshot && manifest.post_dump_baseline);
}
export function backupNeedsRefresh(manifest, fresh, now = Date.now()) {
  const age = now - Date.parse(manifest.started_at);
  return !Number.isFinite(age) || age < 0 || age >= 3600000 ||
    !same(manifest.dump_snapshot.baseline, fresh.baseline) ||
    manifest.dump_snapshot.storage_objects_checksum !== fresh.storage_objects_checksum;
}
export function validateLiveCompatibility(manifest, fresh) {
  assert.ok(same(stable(manifest.post_dump_baseline, { schemaOnly: true }), stable(fresh, { schemaOnly: true })), 'Live schema/security changed since approved backup');
}
