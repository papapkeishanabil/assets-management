// Public read-only release verification. No session, accounts, or business CRUD.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { hash, assertReleasePins } from './vendor-two-action-release-checks.mjs';
assertReleasePins();
const origin = 'https://harmas-asset-management.vercel.app';
const artifact = JSON.parse(fs.readFileSync('.vercel/two-action-artifact.json'));
const approval = JSON.parse(fs.readFileSync('.vercel/two-action-deployment-approval.json'));
const backend = JSON.parse(fs.readFileSync('docs/vendor-management/two-action-sample-evidence/EDGE_DEPLOYMENT_CHECKS.json'));
assert.equal(approval.explicit_user_approval, true); assert.equal(approval.staging_and_promotion_authorized, true);
assert.equal(approval.frontend_promoted, true);
const staged=JSON.parse(fs.readFileSync('.vercel/two-action-deploy-status.json'));
assert.equal(approval.production_deployment_id,staged.deployment_id);
assert.equal(staged.frontend_promoted,true);
assert.equal(artifact.commit, approval.frontend_commit);
assert.equal(hash(fs.readFileSync('.vercel/two-action-artifact.json')), approval.frontend_artifact_sha256);
assert.ok(Object.values(backend.checks).every(Boolean)); assert.equal(backend.observed_release, approval.edge_release);
const results = [];
const routes = ['/', '/vendors', '/vendor', '/vendor/database', '/vendor/followups', '/vendor/map', '/vendor/samples', '/vendor/approvals'];
const jobs = [...artifact.selected.map(resource => ({ resource, asset: true })), ...routes.map(resource => ({ resource, asset: false }))];
let cursor = 0;
async function worker() {
  while (cursor < jobs.length) {
    const { resource, asset } = jobs[cursor++];
    assert.match(resource, /^\/[A-Za-z0-9._/-]*$/); assert.ok(!resource.includes('..'));
    const response = await fetch(origin + resource, { redirect: 'error', headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(30000) });
    assert.equal(response.status, 200, resource);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (asset) {
      const expected = artifact.assets.find(a => a.path === resource); assert.ok(expected);
      assert.equal(hash(bytes), expected.sha256, resource);
      results.push({ path: resource, http_status: 200, sha256_matches_tested_artifact: true });
    } else {
      assert.ok(bytes.toString('utf8').includes(artifact.entry), resource + ' expected main entry');
      results.push({ path: resource, http_status: 200, expected_app_shell: true });
    }
  }
}
const workers = await Promise.allSettled([worker(), worker(), worker()]);
for (const result of workers) if (result.status === 'rejected') throw result.reason;
const report = { checked_at: new Date().toISOString(), production_url: origin, deployment_id: approval.production_deployment_id, previous_deployment_id: 'dpl_ETPBAvRxuM3FE5q3dLpGE5L1WfvG', source_commit: artifact.commit, same_tested_staging_promoted: true, rebuild_performed: false, frontend_promoted: true, backend_release: backend.observed_release, backend_checks_passed: Object.keys(backend.checks).length, passed: results.length, checks: results.sort((a, b) => a.path.localeCompare(b.path)), authenticated_user_uat: 'pending actual Super Admin/Sourcing accounts; no dummy account or production business writes', edge_source_byte_for_byte_verified: false, git_push: false };
fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/PRODUCTION_FRONTEND_CHECKS.json', JSON.stringify(report, null, 2) + '\n');
const status = JSON.parse(fs.readFileSync('.vercel/two-action-deploy-status.json'));
Object.assign(status, { state: 'MIGRATION_EDGE_AND_FRONTEND_LIVE_AUTHENTICATED_UAT_PENDING', updated_at: report.checked_at, frontend_checks_passed: results.length, backend_checks_passed: report.backend_checks_passed, report_file: 'docs/vendor-management/two-action-sample-evidence/PRODUCTION_FRONTEND_CHECKS.json' });
fs.writeFileSync('.vercel/two-action-deploy-status.json', JSON.stringify(status, null, 2) + '\n');
console.log(JSON.stringify({ frontend_passed: results.length, backend_passed: report.backend_checks_passed, production_url: origin, deployment_id: report.deployment_id, git_push: false }));
