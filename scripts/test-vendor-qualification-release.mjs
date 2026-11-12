// Release gates only in a fresh network-none restore of the previously verified backup.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { source, snapshotSql, privilegesSql, validateBefore, validateAfter, validateChecks, postChecksSql, stable, same, instrument } from './vendor-qualification-release-checks.mjs';
const container = 'harmas-qualification-gates-' + randomUUID().slice(0, 8), database = 'qualification_restore';
const backupDirectory = 'D:/Backups/harmas-pre-ofissio-20261111-082620-05d1c5e6';
assert.match(container, /^harmas-qualification-gates-[a-f0-9]{8}$/);
const run = (args, input, env = process.env) => spawnSync('docker', args, { input, env, encoding: 'utf8', maxBuffer: 64e6 });
const checked = (args, input, env) => { const r = run(args, input, env); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const args = name => ['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'supabase_admin', '-d', name, '-v', 'ON_ERROR_STOP=1'];
const sql = (q, name = database) => checked(args(name), "SET timezone='UTC';SET search_path=public,pg_temp;" + q);
const snapshot = () => JSON.parse(sql(`BEGIN READ ONLY;${snapshotSql};ROLLBACK;`));
let created = false, stopped = false; const results = [];
const pass = check => { results.push({ check, pass: true }); console.log('PASS | ' + check); };
try {
  const manifest = JSON.parse(fs.readFileSync(backupDirectory + '/manifest.json'));
  const { hash } = await import('./vendor-qualification-release-checks.mjs'); assert.equal(hash(fs.readFileSync(backupDirectory + '/database.dump')), manifest.sha256);
  checked(['run', '-d', '--name', container, '--network', 'none', '--label', 'harmas.task=qualification-release-gates', '--mount', `type=bind,source=${backupDirectory},target=/backup,readonly`, '--env', 'POSTGRES_PASSWORD', 'public.ecr.aws/supabase/postgres:17.11.0.011', 'postgres', '-D', '/etc/postgresql', '-c', 'shared_preload_libraries=pg_stat_statements,pg_net,pg_cron', '-c', 'cron.database_name=qualification_restore', '-c', 'cron.launch_active_jobs=off'], undefined, { ...process.env, POSTGRES_PASSWORD: randomUUID() }); created = true;
  let ready = false; for (let attempt = 0; attempt < 60; attempt++) { if (run(['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-d', 'postgres']).status === 0) { ready = true; break; } await new Promise(resolve => setTimeout(resolve, 1000)); } assert.ok(ready);
  const config = JSON.parse(checked(['inspect', container]))[0]; assert.equal(config.HostConfig.NetworkMode, 'none'); assert.equal(Object.keys(config.HostConfig.PortBindings || {}).length, 0); assert.equal(config.Config.Labels['harmas.task'], 'qualification-release-gates');
  const schema = checked(['exec', container, 'pg_restore', '--schema-only', '--file=-', '/backup/database.dump']);
  const roles = [...new Set([...schema.matchAll(/^(?:GRANT[^\r\n]+ TO|REVOKE[^\r\n]+ FROM|ALTER[^\r\n]+ OWNER TO) ([a-z_][a-z_0-9]*);/gm)].map(match => match[1]))].filter(role => role !== 'PUBLIC');
  for (const role of roles) assert.match(role, /^(?:supabase_[a-z_]+|postgres|pgbouncer|anon|authenticated|authenticator|service_role|dashboard_user|pg_database_owner|pgsodium_[a-z_]+)$/);
  sql(roles.map(role => `DO $b$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='${role}') THEN CREATE ROLE ${role} NOLOGIN;END IF;END $b$;`).join('\n'), 'postgres');
  sql(`CREATE DATABASE ${database} OWNER supabase_admin TEMPLATE template0;`, 'postgres');
  checked(['exec', container, 'pg_restore', '--exit-on-error', '-U', 'supabase_admin', '-d', database, '/backup/database.dump']);
  sql(fs.readFileSync('supabase/migrations/202611110003_vendor_sample_ofissio_references.sql', 'utf8'));
  const before = snapshot(), privileges = JSON.parse(sql(privilegesSql)); validateBefore(before, privileges); pass('Installed Phase 4/5 + Ofissio sources/ACL/RLS recognized, 28-table baseline checked');
  const stale = structuredClone(before); stale.baseline.vendors.checksum = 'stale-release-test'; const rejected = run(args(database), instrument(stale, { database })); assert.notEqual(rejected.status, 0); assert.match(rejected.stderr, /Baseline changed before migration/); assert.equal(snapshot().workflow_objects.length, 0); pass('Stale baseline aborts transaction before any DDL');
  sql(instrument(before, { database })); const after = snapshot(); validateAfter(before, after); validateChecks(JSON.parse(sql(postChecksSql))); pass('Instrumented transaction preserves existing baseline and validates all new ACL/structure postchecks');
  for (const { sql: migration } of source) sql(migration); validateAfter(before, snapshot()); pass('Idempotent replay offline preserves installed data/security');
  const changed = structuredClone(after); changed.baseline.vendor_sample_product_references.checksum = 'changed-reference'; assert.throws(() => validateAfter(before, changed)); pass('Existing Ofissio reference history changes rejected by release validator');
  const weakened = structuredClone(after); weakened.functions.find(fn => fn.name === 'vendor_qualification_sync').authenticated_execute = true; assert.throws(() => validateAfter(before, weakened)); pass('Exposed internal SECURITY DEFINER helper rejected');
  const damaged = structuredClone(before); damaged.functions.find(fn => fn.name === 'vendor_create_ofissio_sample').source += ' '; assert.throws(() => validateBefore(damaged, privileges)); pass('Installed Ofissio source mismatch fails preflight');
  const badPrivileges = structuredClone(privileges); badPrivileges.installed_catalog_checks.rpc_service_only = false; assert.throws(() => validateBefore(before, badPrivileges)); pass('Existing Ofissio API/Storage privilege weakening fails preflight without requiring empty business data');
  sql('CREATE POLICY unexpected_release_policy ON public.vendor_qualification_requests FOR SELECT USING(true);'); const collision = run(args(database), source[0].sql); assert.notEqual(collision.status, 0); assert.match(collision.stderr, /Policy pengajuan tidak dikenal/); sql('DROP POLICY unexpected_release_policy ON public.vendor_qualification_requests;'); pass('Unknown workflow policy fails closed during idempotent replay');
  const rollback = fs.readFileSync('supabase/rollbacks/202611120001_vendor_qualification_workflow_rollback.sql', 'utf8'); sql(rollback); sql(rollback); assert.ok(same(stable(snapshot()), stable(before))); assert.equal(snapshot().workflow_objects.length, 0); pass('Rollback twice removes only new workflow objects and restores baseline');
} catch (error) { results.push({ check: error.message, pass: false }); throw error; }
finally {
  if (created) { checked(['stop', container]); stopped = true; }
  fs.writeFileSync('docs/vendor-management/qualification-workflow-evidence/RELEASE_GATE_TESTS.json', JSON.stringify({ checked_at: new Date().toISOString(), target: 'fresh offline backup restore; network none/no ports', restore_container: container, container_stopped: stopped, production_accessed: false, production_credentials_used: false, results }, null, 2) + '\n');
}
console.log(`RESULT | ${results.length}/${results.length}`);
