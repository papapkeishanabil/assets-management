// Public GET/OPTIONS and rejected anonymous POST only. No login or business CRUD.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const origin = 'https://harmas-asset-management.vercel.app';
const target = 'https://uwlxkwyauxwewoexfgwi.supabase.co';
const prior = JSON.parse(fs.readFileSync('.vercel/ofissio-model-artifact.json'));
assert.equal(prior.commit, '014e19a7b99f95027a254bb22af81ad97342b732');
const routes = ['/', '/vendor/database', '/vendor/samples', '/vendor/approvals', '/vendor/map'];
const jobs = [...prior.selected.map(resource => ({resource, asset: true})), ...routes.map(resource => ({resource, asset: false}))];
let cursor = 0;
const checks = [];
async function worker() {
  while (cursor < jobs.length) {
    const {resource, asset} = jobs[cursor++];
    assert.match(resource, /^\/[A-Za-z0-9._/-]*$/); assert.ok(!resource.includes('..'));
    const r = await fetch(origin+resource, {redirect:'error', headers:{'Cache-Control':'no-cache'}, signal:AbortSignal.timeout(30000)});
    assert.equal(r.status,200,resource);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (asset) assert.equal(hash(bytes),prior.assets.find(a=>a.path===resource)?.sha256,resource);
    else assert.ok(bytes.toString('utf8').includes(prior.entry),resource+' app shell');
    checks.push({resource,pass:true,expected_asset_hash:asset,expected_app_shell:!asset});
  }
}
const results = await Promise.allSettled([worker(),worker(),worker()]);
for (const result of results) if(result.status==='rejected') throw result.reason;
const endpoint = target+'/functions/v1/vendor-ofissio-catalog';
const options = await fetch(endpoint,{method:'OPTIONS',headers:{Origin:origin,'Cache-Control':'no-cache'},signal:AbortSignal.timeout(30000)});
const backend = {
 options_ok:options.status===200,
 expected_release:options.headers.get('X-Harmas-Catalog-Release')==='ofissio-model-d624225f',
 cors_origin:options.headers.get('Access-Control-Allow-Origin')==='*',
 cors_methods:options.headers.get('Access-Control-Allow-Methods')==='POST, OPTIONS',
};
await options.arrayBuffer();
const anonymous = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'search',query:'KK-013'}),signal:AbortSignal.timeout(30000)});
backend.anonymous_rejected=anonymous.status===401;await anonymous.arrayBuffer();
assert.ok(Object.values(backend).every(Boolean),'Installed backend changed; inspect baseline before release');
const report={checked_at:new Date().toISOString(),production_url:origin,target,
 project_id:'prj_2MBxDEiNjz80jfB2L0dQ55hUbG0P',team_id:'team_gulGpJeEXpB77MplKv8w4Ilo',
 prior_source_commit:prior.commit,prior_entry:prior.entry,frontend_checks_passed:checks.length,
 checks:checks.sort((a,b)=>a.resource.localeCompare(b.resource)),backend_checks:backend,
 authenticated_user_uat:false,database_preflight_completed:false,production_writes:0,deployed:false,git_pushed:false};
fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/CURRENT_PRODUCTION_BASELINE.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({frontend_checks_passed:checks.length,backend_checks_passed:Object.keys(backend).length,production_writes:0}));
