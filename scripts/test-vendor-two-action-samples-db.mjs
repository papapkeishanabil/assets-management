// Offline release-helper checks. Creates/drops only model_restore in the named
// network-none restore container. Never reads environment credentials.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const container = 'harmas-two-action-test-' + randomUUID().slice(0, 8);
const backup = 'D:/Backups/harmas-pre-ofissio-model-20261114-024329-f44fa158';
const run = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 180000, maxBuffer: 32e6 });
const invoke = (query, database = 'model_restore') => run(['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'supabase_admin', '-d', database, '-v', 'ON_ERROR_STOP=1'], `SET jit=off; SET timezone='UTC'; SET search_path=public,pg_temp; ${query}`);
const sql = (query, database) => { const r = invoke(query, database); assert.equal(r.status, 0, r.stderr + r.stdout.split(/\r?\n/).filter(line=>line.startsWith('AUDIT_DEBUG ')).join('\n')); return r.stdout.trim(); };
const checks = [];
const pass = name => { checks.push({ name, pass: true }); console.log('PASS ' + name); };
let created = false;
try {
  assert.ok(fs.existsSync(backup + '/database.dump'));
  const launch = spawnSync('docker', ['run', '-d', '--name', container, '--network', 'none', '--label', 'harmas.task=two-action-sample-test', '--mount', `type=bind,source=${backup},target=/backup,readonly`, '--env', 'POSTGRES_PASSWORD', 'public.ecr.aws/supabase/postgres:17.11.0.011', 'postgres', '-D', '/etc/postgresql', '-c', 'shared_preload_libraries=pg_stat_statements,pg_net,pg_cron', '-c', 'cron.database_name=model_restore', '-c', 'cron.launch_active_jobs=off'], { env: { ...process.env, POSTGRES_PASSWORD: randomUUID() }, encoding: 'utf8' });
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

  sql(fs.readFileSync('supabase/migrations/202611130001_vendor_ofissio_model_code.sql','utf8'));

  const quote=v=>"'"+v.replaceAll("'","''")+"'";
  const tables=JSON.parse(sql("SELECT jsonb_agg(quote_ident(schemaname)||'.'||quote_ident(tablename) ORDER BY schemaname,tablename) FROM pg_tables WHERE schemaname IN ('public','auth','storage');"));
  const dataSQL="SELECT md5(coalesce(string_agg(row_hash,'|' ORDER BY name),'')) FROM ("+tables.map(name=>`SELECT ${quote(name)} name,md5(coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text COLLATE "C")::text FROM ${name} t),'')) row_hash`).join(' UNION ALL ')+') d;';
  const oldMetadataSQL=`SELECT md5(jsonb_build_object('functions',(SELECT jsonb_agg(jsonb_build_object('sig',oid::regprocedure::text,'body',prosrc,'owner',proowner,'acl',proacl,'config',proconfig,'definer',prosecdef) ORDER BY oid::regprocedure::text) FROM pg_proc WHERE pronamespace='public'::regnamespace AND prokind='f' AND proname NOT IN ('vendor_assign_sample','vendor_complete_sample','vendor_create_assigned_ofissio_sample','vendor_sample_workflow_access','vendor_sample_workflow_immutable')),'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname,tablename,policyname) FROM pg_policies p WHERE schemaname IN ('public','storage') AND tablename<>'vendor_sample_workflow_requests'),'relations',(SELECT jsonb_agg(jsonb_build_object('name',oid::regclass::text,'owner',relowner,'acl',relacl,'rls',relrowsecurity,'force',relforcerowsecurity) ORDER BY oid::regclass::text) FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'storage'::regnamespace) AND relkind IN ('r','v') AND relname<>'vendor_sample_workflow_requests'))::text);`;
  const before=sql(dataSQL),metadata=sql(oldMetadataSQL);
  const sequences=JSON.parse(sql("SELECT jsonb_agg(quote_ident(n.nspname)||'.'||quote_ident(c.relname)) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='S' AND n.nspname IN ('public','storage','auth');")).map(name=>({name,value:JSON.parse(sql(`SELECT jsonb_build_object('last_value',last_value,'is_called',is_called) FROM ${name};`))}));
  const migration=fs.readFileSync('supabase/migrations/202611140001_vendor_sample_two_actions.sql','utf8'),rollback=fs.readFileSync('supabase/rollbacks/202611140001_vendor_sample_two_actions_rollback.sql','utf8');
  sql(migration);sql(migration);assert.equal(sql(dataSQL),before);assert.equal(sql(oldMetadataSQL),metadata);pass('Migration twice preserves all existing data/functions/RLS/ACL/owners');
  const {buildChecks}=await import('./fixtures/vendor-two-action-db-checks.mjs');
  const output=sql(fs.readFileSync('scripts/fixtures/vendor-two-action-samples.sql','utf8')+buildChecks(rollback));
  for(const line of output.split(/\r?\n/).filter(x=>x.startsWith('PASS | ')))pass(line.slice(7));
  for(const {name,value} of sequences)sql(`SELECT setval('${name}',${value.last_value},${value.is_called});`);
  assert.equal(sql(dataSQL),before);assert.equal(sql(oldMetadataSQL),metadata);pass('Fixture rollback restores all existing data/security and sequences');
  sql(rollback);sql(rollback);assert.equal(sql(dataSQL),before);assert.equal(sql(oldMetadataSQL),metadata);pass('Empty rollback twice removes only new objects');
  fs.mkdirSync('docs/vendor-management/two-action-sample-evidence',{recursive:true});fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/DATABASE_RESULTS.json',JSON.stringify({checked_at:new Date().toISOString(),network:'none',published_ports:[],production_accessed:false,baseline_tables_checked:tables.length,passed:checks.length,checks,baseline_data_unchanged:true,baseline_security_unchanged:true},null,2)+'\n');
} finally { if(created){const r=run(['rm','-f',container]);assert.equal(r.status,0,r.stderr);} }
