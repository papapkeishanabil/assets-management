// Only user-approved 202611130001. No business fixtures, deployment, or Git push.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { target, hash, same, snapshotSql, privilegesSql, validateBefore, validateAfter, validateChecks, postChecksSql, instrument } from './vendor-ofissio-model-release-checks.mjs';
import { approvalFile, statusFile, loadAuthorization, validateBackupManifest, backupNeedsRefresh, validateLiveCompatibility } from './vendor-ofissio-model-migration-plan.mjs';
const approval = loadAuthorization();
assert.ok(process.env.PGPASSWORD, 'Provide PostgreSQL password through the hidden terminal, never chat');
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
let folder = '', attempted = false, committed = false, lock;
const lockFile = '.vercel/ofissio-model-migration-execution.lock';
function status(state, extra = {}) { write(statusFile, { state, updated_at: new Date().toISOString(), backup_directory: folder || approval.backup_directory, migration_attempted: attempted, production_migration_executed: committed, ...extra }); console.log(state); }
function run(args, input, timeout = 180000) {
  const result = spawnSync('docker', args, { input, env: process.env, encoding: 'utf8', maxBuffer: 128e6, timeout });
  if (result.status !== 0) { if (folder) fs.writeFileSync(path.join(folder, attempted ? 'private-model-migration-error.log' : 'private-model-final-preflight-error.log'), result.stderr || String(result.error)); throw Error('PostgreSQL operation failed; inspect private diagnostic/status before retry'); }
  return result.stdout.trim();
}
function production(query, writeMode = false) {
  const options = `-c default_transaction_read_only=${writeMode ? 'off' : 'on'} -c client_min_messages=warning -c statement_timeout=120000`;
  return run(['run', '--rm', '-i', '--env', 'PGPASSWORD', '--env', 'PGHOST=aws-0-ap-southeast-1.pooler.supabase.com', '--env', 'PGPORT=6543', '--env', 'PGUSER=postgres.uwlxkwyauxwewoexfgwi', '--env', 'PGDATABASE=postgres', '--env', 'PGSSLMODE=require', '--env', 'PGCONNECT_TIMEOUT=20', '--env', 'PGOPTIONS=' + options, 'postgres:17', 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], writeMode ? query : `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL jit=off; SET LOCAL timezone='UTC'; SET LOCAL search_path=public,pg_temp; ${query}; ROLLBACK;`);
}
const collect = () => JSON.parse(production(snapshotSql));
function backup(directory) {
  folder = fs.realpathSync(directory);
  assert.match(folder.replaceAll('\\', '/'), /^D:\/Backups\/harmas-pre-ofissio-model-\d{8}-\d{6}-[a-f0-9]{8}$/);
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json')));
  validateBackupManifest(manifest, approval);
  assert.equal(hash(fs.readFileSync(path.join(folder, 'database.dump'))), manifest.sha256, 'Database dump changed');
  const storage = JSON.parse(fs.readFileSync(path.join(folder, 'storage-backup-manifest.json')));
  assert.equal(storage.target, target); assert.equal(storage.complete, true);
  assert.equal(storage.objects.length, storage.expected_objects); assert.equal(storage.objects.length, manifest.storage_blobs);
  for (const object of storage.objects) {
    assert.match(object.file, /^[a-f0-9]{64}\.blob$/);
    const file = fs.realpathSync(path.join(folder, 'storage-blobs', object.file));
    assert.equal(path.dirname(file), fs.realpathSync(path.join(folder, 'storage-blobs')));
    const bytes = fs.readFileSync(file); assert.equal(bytes.length, object.bytes); assert.equal(hash(bytes), object.sha256, 'Backup blob changed');
  }
  return manifest;
}
try {
  lock = fs.openSync(lockFile, 'wx');
  let manifest = backup(approval.backup_directory);
  assert.equal(manifest.sha256, approval.backup_dump_sha256, 'Approved backup changed');
  status('APPROVED_FINAL_READONLY_PREFLIGHT');
  let fresh = collect(); validateBefore(fresh, JSON.parse(production(privilegesSql))); validateLiveCompatibility(manifest, fresh);
  if (backupNeedsRefresh(manifest, fresh)) {
    status('APPROVED_REFRESHING_BACKUP_READONLY');
    const refresh = spawnSync(process.execPath, ['scripts/backup-vendor-ofissio-model.mjs'], { env: process.env, stdio: 'inherit', timeout: 1200000 });
    assert.equal(refresh.status, 0, 'Read-only backup refresh failed; migration not attempted');
    const refreshed = JSON.parse(fs.readFileSync('.vercel/ofissio-model-backup-status.json'));
    assert.equal(refreshed.state, 'BACKUP_VERIFIED_WAITING_FOR_EXPLICIT_MIGRATION_APPROVAL');
    manifest = backup(refreshed.backup_directory);
    fresh = collect(); validateBefore(fresh, JSON.parse(production(privilegesSql))); validateLiveCompatibility(manifest, fresh);
  }
  assert.equal(backupNeedsRefresh(manifest, fresh), false, 'Live data/Storage differs from current verified backup, or backup is stale');
  assert.equal(fresh.database, 'postgres'); assert.ok(['postgres', 'supabase_admin'].includes(fresh.executor));
  const sql = instrument(fresh, { database: 'postgres', executor: fresh.executor });
  fs.writeFileSync(path.join(folder, 'approved-ofissio-model-migration.sql'), sql);
  const current = loadAuthorization(); assert.ok(same(current, approval), 'Approval changed during preflight');
  approval.consumed = true; approval.attempted_at = new Date().toISOString(); approval.backup_directory = folder; write(approvalFile, approval);
  attempted = true; status('APPROVED_MODEL_MIGRATION_EXECUTION_STARTED');
  const output = production(sql + "\nSELECT 'OFISSIO_MODEL_COMMIT_CONFIRMED';", true);
  assert.ok(output.split(/\r?\n/).includes('OFISSIO_MODEL_COMMIT_CONFIRMED'), 'Commit marker missing; inspect outcome before retry');
  committed = true; status('MIGRATION_COMMITTED_VERIFYING');
  const after = collect(); validateAfter(fresh, after);
  const checks = JSON.parse(production(postChecksSql)); validateChecks(checks);
  write(path.join(folder, 'production-after-ofissio-model.json'), after);
  manifest.production_migration_executed = true; manifest.production_commit_confirmed = true; manifest.production_verified_at = new Date().toISOString(); write(path.join(folder, 'manifest.json'), manifest);
  const report = { checked_at: manifest.production_verified_at, target, sql_files: approval.sql_files, backup_directory: folder, database_dump_sha256: manifest.sha256, logical_restore_tables: manifest.logical_restore_tables, logical_restore_rows: manifest.logical_restore_rows, storage_blobs: manifest.storage_blobs, storage_blob_backup_verified: true, baseline_tables_verified: 30, existing_data_owners_acls_policies_and_guards_preserved: true, reviewed_model_rpc_body_change_only: true, production_migration_executed: true, production_commit_confirmed: true, post_checks: checks, business_fixture_created: false, accounts_created: false, git_push: false, edge_function_deployed: false, frontend_promoted: false };
  write('docs/vendor-management/product-model-evidence/PRODUCTION_MIGRATION_CHECKS.json', report);
  status('MIGRATION_COMMITTED_VERIFIED', { report_file: 'docs/vendor-management/product-model-evidence/PRODUCTION_MIGRATION_CHECKS.json' });
} catch (error) {
  if (lock !== undefined) status(committed ? 'MIGRATION_COMMITTED_REVIEW_REQUIRED' : attempted ? 'MIGRATION_OUTCOME_REVIEW_REQUIRED' : 'FINAL_PREFLIGHT_FAILED_NO_PRODUCTION_WRITE', { message: error.message });
  else console.error('Another migration session owns the execution lock; status was not overwritten.');
  process.exitCode = 1;
} finally { if (lock !== undefined) { fs.closeSync(lock); fs.unlinkSync(lockFile); } }
