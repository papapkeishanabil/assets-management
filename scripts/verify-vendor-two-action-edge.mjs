// Read-only runtime checks; no sessions or business CRUD.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { hash, assertReleasePins, target } from './vendor-two-action-release-checks.mjs';
assertReleasePins();
const approval=JSON.parse(fs.readFileSync('.vercel/two-action-deployment-approval.json'));
assert.equal(approval.explicit_user_approval,true);
assert.equal(hash(fs.readFileSync('.vercel/two-action-function-bundle.ts')),approval.edge_bundle_sha256);
const url=target+'/functions/v1/vendor-ofissio-catalog?release_check='+Date.now();
const response=await fetch(url,{method:'OPTIONS',headers:{Origin:'https://harmas-asset-management.vercel.app','Cache-Control':'no-cache'},signal:AbortSignal.timeout(30000)});
const observed=response.headers.get('X-Harmas-Catalog-Release');
const checks={options_ok:response.status===200,expected_release:observed===approval.edge_release,
 cors_origin:response.headers.get('Access-Control-Allow-Origin')==='*',
 cors_methods:response.headers.get('Access-Control-Allow-Methods')==='POST, OPTIONS',
 cache_disabled:response.headers.get('Cache-Control')==='no-store'};
await response.arrayBuffer();
const anonymous=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'search',query:'KK-013'}),signal:AbortSignal.timeout(30000)});
checks.anonymous_rejected=anonymous.status===401;await anonymous.arrayBuffer();
const report={checked_at:new Date().toISOString(),target,function_name:'vendor-ofissio-catalog',expected_release:approval.edge_release,
 observed_release:observed,checks,passed:Object.values(checks).filter(Boolean).length,production_business_writes:0,
 edge_source_byte_for_byte_verified:false,authenticated_user_uat:false};
fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/EDGE_DEPLOYMENT_CHECKS.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({passed:report.passed,total:Object.keys(checks).length,observed_release:observed,expected_release:approval.edge_release}));
if(!Object.values(checks).every(Boolean))process.exitCode=2;
