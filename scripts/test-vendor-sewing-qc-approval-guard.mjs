// Fault-injected startup tests; a real approval is never removed or consumed.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const approval='.vercel/sewing-qc-migration-approval.json',state='.vercel/sewing-qc-release-status.json';
const hash=file=>fs.existsSync(file)?createHash('sha256').update(fs.readFileSync(file)).digest('hex'):null;
const originalApproval=hash(approval),originalState=hash(state),env={...process.env};
const finalApproval='.vercel/sewing-qc-final-authorization.json',originalFinalApproval=hash(finalApproval);
for(const name of ['PGPASSWORD','DATABASE_URL','SUPABASE_SERVICE_KEY','SUPABASE_ACCESS_TOKEN'])delete env[name];
const loader=path.resolve('.vercel/sewing-approval-fault-'+randomUUID()+'.mjs');
fs.writeFileSync(loader,`import fs from 'node:fs';import cp from 'node:child_process';import {syncBuiltinESMExports} from 'node:module';
const read=fs.readFileSync;fs.readFileSync=function(file,...args){if(['.vercel/sewing-qc-migration-approval.json','.vercel/sewing-qc-final-authorization.json'].some(name=>String(file).replaceAll('\\\\','/').endsWith(name))){const error=new Error('ENOENT simulated sewing-qc-migration-approval.json');error.code='ENOENT';throw error;}return read.call(this,file,...args);};
cp.spawnSync=cp.spawn=()=>{throw new Error('Connection or child process attempted before approval guard');};syncBuiltinESMExports();`);
const results=[];
try{
 for(const script of ['scripts/apply-approved-vendor-sewing-qc.mjs','scripts/start-vendor-sewing-qc-migration.mjs','scripts/apply-approved-vendor-sewing-qc-final.mjs','scripts/start-vendor-sewing-qc-final.mjs']){
  const run=spawnSync(process.execPath,['--import',pathToFileURL(loader).href,script],{env,encoding:'utf8',timeout:10000});
  assert.notEqual(run.status,0);assert.ok(run.stderr.includes('ENOENT simulated sewing-qc-migration-approval.json'),run.stderr);
  assert.equal(hash(approval),originalApproval);assert.equal(hash(state),originalState);
  assert.equal(hash(finalApproval),originalFinalApproval);
  results.push({script,source_sha256:hash(script),missing_approval_rejected_before_credentials_or_connection:true,actual_approval_preserved:true,status_untouched:true});
 }
}finally{fs.unlinkSync(loader);}
fs.writeFileSync('docs/vendor-management/sewing-qc-evidence/APPROVAL_GUARD_TESTS.json',JSON.stringify({checked_at:new Date().toISOString(),fault_injected_missing_approval:true,production_accessed:false,credentials_used:false,actual_approval_preserved:true,results},null,2)+'\n');
console.log('PASS | Both entry points reject missing approval before credentials/connection; real approval and status preserved.');
