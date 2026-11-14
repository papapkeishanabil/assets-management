// Read-only verification of the exact authorized staged production deployment.
// Uses existing Vercel CLI auth; never prints auth headers or deployment sharing URLs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { hash, assertReleasePins } from './vendor-two-action-release-checks.mjs';
assertReleasePins();
const staged=JSON.parse(fs.readFileSync('.vercel/two-action-deploy-status.json'));
const deployment=staged.deployment_url, deploymentId=staged.deployment_id;
assert.match(deployment,/^https:\/\/harmas-asset-management-[a-z0-9-]+\.vercel\.app$/);
assert.match(deploymentId,/^dpl_[A-Za-z0-9]+$/);
const artifact = JSON.parse(fs.readFileSync('.vercel/two-action-artifact.json'));
const approval = JSON.parse(fs.readFileSync('.vercel/two-action-deployment-approval.json'));
assert.equal(approval.explicit_user_approval, true); assert.equal(approval.staging_and_promotion_authorized, true);
assert.equal(approval.frontend_artifact_sha256, hash(fs.readFileSync('.vercel/two-action-artifact.json')));
assert.equal(artifact.commit, approval.frontend_commit);
assert.equal(artifact.project_id, approval.project_id); assert.equal(artifact.team_id, approval.team_id);
const paths = artifact.selected;
assert.ok(paths.includes('/index.html') && paths.includes(artifact.entry));
const results = [];
async function request(resource, file) {
  assert.match(resource, /^\/[A-Za-z0-9._/-]*$/); assert.ok(!resource.includes('..'));
  assert.match(file, /^\.vercel\/two-action-staging-[a-z0-9-]+\.bin$/);
  // All command parts are fixed or restricted to the safe character sets above;
  // no credentials or values from HTTP responses enter this command.
  const command = `vercel.cmd curl ${resource} --deployment ${deployment} --scope papapkeishanabil-7882s-projects -- --silent --show-error --max-time 30 --output ${file} --write-out %{http_code}`;
  return await new Promise((resolve, reject) => {
    const child = spawn('cmd.exe', ['/d', '/s', '/c', command], { cwd: process.cwd(), windowsHide: true });
    let stdout = '', stderr = ''; const timer = setTimeout(() => child.kill(), 90000);
    child.stdout.on('data', value => { stdout += value; }); child.stderr.on('data', value => { stderr += value; });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => { clearTimeout(timer); if (code !== 0) { fs.writeFileSync(file + '.private-log', stderr); reject(Error('Authenticated staging fetch failed: ' + resource)); } else resolve(stdout.trim()); });
  });
}
let cursor = 0;
async function worker() {
  while (cursor < paths.length) {
    const index = cursor++, resource = paths[index], file = `.vercel/two-action-staging-asset-${index}.bin`;
    assert.equal(await request(resource, file), '200', resource);
    const expected = artifact.assets.find(item => item.path === resource); assert.ok(expected);
    const actual = hash(fs.readFileSync(file)); assert.equal(actual, expected.sha256, resource);
    results.push({ path: resource, http_status: 200, sha256_matches: true });
  }
}
const workers = await Promise.allSettled([worker(), worker(), worker()]);
for (const result of workers) if (result.status === 'rejected') throw result.reason;
for (const [index, route] of ['/vendors', '/vendor', '/vendor/database', '/vendor/followups', '/vendor/map', '/vendor/samples', '/vendor/approvals'].entries()) {
  const file = `.vercel/two-action-staging-route-${index}.bin`;
  assert.equal(await request(route, file), '200', route);
  const html = fs.readFileSync(file, 'utf8'); assert.ok(html.includes(artifact.entry));
  results.push({ path: route, http_status: 200, expected_app_shell: true });
}
const report = { checked_at: new Date().toISOString(), deployment_id: deploymentId, deployment_url: deployment, target: 'production', production_domain_assigned: false, frontend_commit: artifact.commit, artifact_hash: approval.frontend_artifact_sha256, passed: results.length, results: results.sort((a, b) => a.path.localeCompare(b.path)), authenticated_app_uat: 'pending user account; no dummy accounts or production CRUD', backend_version_gate_required_before_promotion: true, git_push: false };
fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/STAGING_CHECKS.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, deployment_id: deploymentId, frontend_promoted: false }));
