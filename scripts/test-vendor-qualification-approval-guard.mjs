// Negative startup tests only. No approval is created and no production connection can start.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const approval = '.vercel/qualification-migration-approval.json', state = '.vercel/qualification-release-status.json';
assert.equal(fs.existsSync(approval), false, 'Do not test over a real approved execution');
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const before = hash(state), env = { ...process.env }; delete env.PGPASSWORD;
const results = [];
for (const script of ['scripts/apply-approved-vendor-qualification.mjs', 'scripts/start-vendor-qualification-migration.mjs']) {
  const run = spawnSync(process.execPath, [script], { env, encoding: 'utf8', timeout: 10000 });
  assert.notEqual(run.status, 0); assert.ok(run.stderr.includes('ENOENT') && run.stderr.includes('qualification-migration-approval.json'));
  assert.equal(fs.existsSync(approval), false); assert.equal(hash(state), before);
  results.push({ script, missing_approval_rejected_before_credentials_or_connection: true, status_untouched: true });
}
fs.writeFileSync('docs/vendor-management/qualification-workflow-evidence/APPROVAL_GUARD_TESTS.json', JSON.stringify({ checked_at: new Date().toISOString(), production_accessed: false, credentials_used: false, approval_created: false, results }, null, 2) + '\n');
console.log('PASS | Both migration entry points refuse to start without explicit approval; no credentials, connection or state change.');
