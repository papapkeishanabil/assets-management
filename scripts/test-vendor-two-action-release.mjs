// Offline release-helper checks. Creates/drops only model_restore in the named
// network-none restore container. Never reads environment credentials.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { snapshotSql, privilegesSql, validateBefore, validateAfter, validateChecks,
  postChecksSql, stable, instrument, same, migration, rollback, hash } from './vendor-two-action-release-checks.mjs';
const container = 'harmas-two-action-release-test-' + randomUUID().slice(0, 8);
const backup = 'D:/Backups/harmas-pre-ofissio-model-20261114-024329-f44fa158';
const run = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 180000, maxBuffer: 32e6 });
const invoke = (query, database = 'model_restore') => run(['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'supabase_admin', '-d', database, '-v', 'ON_ERROR_STOP=1'], `SET jit=off; SET timezone='UTC'; SET search_path=public,pg_temp; ${query}`);
const sql = (query, database) => { const r = invoke(query, database); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const snapshot = () => JSON.parse(sql(`BEGIN READ ONLY; ${snapshotSql}; ROLLBACK;`));
const checks = [];
const pass = name => { checks.push({ name, pass: true }); console.log('PASS ' + name); };
const reject = (query, pattern, name) => { const r = invoke(query); assert.notEqual(r.status, 0); assert.match(r.stderr, pattern); pass(name); };
let created = false;
try {
  assert.ok(fs.existsSync(backup + '/database.dump'));
  const launch = spawnSync('docker', ['run', '-d', '--name', container, '--network', 'none', '--label', 'harmas.task=two-action-release-helper-test', '--mount', `type=bind,source=${backup},target=/backup,readonly`, '--env', 'POSTGRES_PASSWORD', 'public.ecr.aws/supabase/postgres:17.11.0.011', 'postgres', '-D', '/etc/postgresql', '-c', 'shared_preload_libraries=pg_stat_statements,pg_net,pg_cron', '-c', 'cron.database_name=model_restore', '-c', 'cron.launch_active_jobs=off'], { env: { ...process.env, POSTGRES_PASSWORD: randomUUID() }, encoding: 'utf8' });
  assert.equal(launch.status, 0, launch.stderr); created = true;
  const inspected = JSON.parse(run(['inspect', container]).stdout)[0];
  assert.equal(inspected.HostConfig.NetworkMode, 'none');
  assert.equal(Object.keys(inspected.HostConfig.PortBindings || {}).length, 0);
  let ready = false;
  for (let i = 0; i < 60; i++) { if (run(['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-d', 'postgres']).status === 0) { ready = true; break; } await new Promise(r => setTimeout(r, 1000)); }
  assert.ok(ready);
  const schema = run(['exec', container, 'pg_restore', '--schema-only', '--file=-', '/backup/database.dump']); assert.equal(schema.status, 0, schema.stderr);
  const roles = [...new Set([...schema.stdout.matchAll(/^(?:GRANT[^\r\n]+ TO|REVOKE[^\r\n]+ FROM|ALTER[^\r\n]+ OWNER TO) ([a-z_][a-z_0-9]*);/gm)].map(m => m[1]))].filter(r => r !== 'PUBLIC');
  for (const role of roles) { assert.match(role, /^(?:supabase_[a-z_]+|postgres|pgbouncer|anon|authenticated|authenticator|service_role|dashboard_user|pg_database_owner|pgsodium_[a-z_]+)$/); sql(`DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='${role}') THEN CREATE ROLE "${role}" NOLOGIN; END IF; END $$;`, 'postgres'); }
  sql('CREATE DATABASE model_restore OWNER supabase_admin TEMPLATE template0;', 'postgres'); created = true;
  const restore = run(['exec', container, 'pg_restore', '--exit-on-error', '-U', 'supabase_admin', '-d', 'model_restore', '/backup/database.dump']);
  assert.equal(restore.status, 0, restore.stderr); pass('Existing verified dump restores with production driver role/extension settings');
  for (const file of ['202611130001_vendor_ofissio_model_code.sql']) sql(fs.readFileSync('supabase/migrations/' + file, 'utf8'));
  const before = snapshot();
  validateBefore(before, JSON.parse(sql(privilegesSql))); pass('Installed model-code baseline accepted');
  const stale = structuredClone(before); stale.baseline.vendors.checksum = 'stale';
  reject(instrument(stale, { database: 'model_restore' }), /Baseline changed before migration/, 'Stale baseline aborts before DDL');
  reject(instrument(before, { database: 'postgres' }), /Executor\/database mismatch/, 'Wrong database aborts');
  reject(instrument(before, { database: 'model_restore', executor: 'postgres' }), /Executor\/database mismatch/, 'Wrong executor aborts');
  const inject = statement => instrument(before, { database: 'model_restore' }).replace('UPDATE two_action_release_snapshot SET after_value=', statement + '\nUPDATE two_action_release_snapshot SET after_value=');
  reject(inject('ALTER TABLE public.vendor_sample_product_references DISABLE ROW LEVEL SECURITY;'), /Existing baseline\/security changed/, 'RLS weakening rolls back');
  reject(inject('GRANT EXECUTE ON FUNCTION public.vendor_create_ofissio_sample(uuid,jsonb,jsonb,uuid) TO authenticated;'), /Existing baseline\/security changed/, 'RPC privilege widening rolls back');
  reject(inject("UPDATE public.vendor_categories SET name=name||' test' WHERE id=(SELECT id FROM public.vendor_categories LIMIT 1);"), /Existing baseline\/security changed/, 'Unexpected existing data write rolls back');
  reject(inject('GRANT EXECUTE ON FUNCTION public.vendor_complete_sample(uuid,jsonb,uuid,timestamptz) TO service_role;'), /Two-action schema postcheck failed/, 'New result RPC service-role exposure rolls back');
  reject(inject('ALTER TABLE public.vendor_sample_workflow_requests DISABLE ROW LEVEL SECURITY;'), /Two-action schema postcheck failed/, 'New workflow RLS weakening rolls back');
  assert.ok(same(before, snapshot())); pass('Rejected attempts leave baseline unchanged');
  sql(instrument(before, { database: 'model_restore' }));
  validateAfter(before, snapshot()); validateChecks(JSON.parse(sql(postChecksSql))); pass('Instrumented migration preserves all 30 baseline tables/security');
  sql(migration); validateAfter(before, snapshot()); pass('Second migration is idempotent');
  sql(rollback); sql(rollback); assert.ok(same(stable(before), stable(snapshot()))); pass('Rollback twice preserves installed model-code baseline');
  const altered = structuredClone(before); altered.functions.find(f => f.name === 'vendor_create_ofissio_sample').authenticated_execute = true;
  assert.throws(() => validateBefore(altered, JSON.parse(sql(privilegesSql)))); pass('Preflight rejects exposed source RPC');
  // Prove the driver only submits read-only SQL/pg_dump to its production connector.
  const driver = fs.readFileSync('scripts/backup-vendor-two-action-samples.mjs', 'utf8');
  assert.match(driver, /default_transaction_read_only=on/);
  assert.match(driver, /BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY/);
  assert.deepEqual([...driver.matchAll(/production\(([^)]*)\)/g)].map(m => m[1]), ['q', 'snapshotSql', 'privilegesSql', 'privilegesSql']);
  assert.match(driver, /local\(instrument\(cloneBefore/);
  pass('Production connector restricted to read-only snapshots/privileges and pg_dump');
  fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/BACKUP_HELPER_TESTS.json', JSON.stringify({ checked_at: new Date().toISOString(), network: 'none', published_ports: [], production_connections: 0, production_writes: 0, passed: checks.length, checks, source_sha256: { 'scripts/vendor-two-action-release-checks.mjs': hash(fs.readFileSync('scripts/vendor-two-action-release-checks.mjs')), 'scripts/backup-vendor-two-action-samples.mjs': hash(driver) } }, null, 2) + '\n');
} finally {
  if (created) { const r = run(['rm', '-f', container]); assert.equal(r.status, 0, r.stderr); }
}
