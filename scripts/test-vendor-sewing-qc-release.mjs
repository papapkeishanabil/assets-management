// Release gate rehearsal in a disposable database inside an offline backup container.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { snapshotSql,privilegesSql,validateBefore,validateAfter,validateChecks,postChecksSql,stable,same,instrument,source } from './vendor-sewing-qc-release-checks.mjs';
import { snapshotSql as installedSnapshot } from './vendor-phase45-release-checks.mjs';
const container='harmas-ofissio-restore-20261111-05d1c5e6',database='ofissio_restore';
const run=(args,input,success=true)=>{const r=spawnSync('docker',args,{input,encoding:'utf8',maxBuffer:24e6});if(success)assert.equal(r.status,0,r.stderr);return r;};
const info=JSON.parse(run(['inspect',container]).stdout)[0];assert.equal(info.HostConfig.NetworkMode,'none');assert.equal(Object.keys(info.HostConfig.PortBindings||{}).length,0);
const sql=(query,db=database,success=true)=>run(['exec','-i',container,'psql','-X','-q','-A','-t','-U','supabase_admin','-d',db,'-v','ON_ERROR_STOP=1'],`SET search_path=public,pg_temp;SET timezone='UTC';${query}`,success);
const collect=()=>JSON.parse(sql(snapshotSql).stdout);
const results=[];const pass=check=>{results.push({check,pass:true});console.log('PASS | '+check);};
const restoreSource=sql(installedSnapshot).stdout;
assert.equal(sql("SELECT to_regclass('public.vendor_qualification_requests') IS NULL;").stdout.trim(),'t','Refuse an installed qualification workflow');
const transaction=state=>instrument(state,{database:'sewing_qc_restore'}).replace("current_database()<>'sewing_qc_restore'","current_database()<>'ofissio_restore'");
let created=false,catalog=false;
try {
 if(sql("SELECT to_regclass('public.vendor_sample_product_references') IS NULL;").stdout.trim()==='t'){
  sql(fs.readFileSync('supabase/migrations/202611110003_vendor_sample_ofissio_references.sql','utf8'));catalog=true;
 }
 sql(fs.readFileSync('supabase/migrations/202611120001_vendor_qualification_workflow.sql','utf8'));created=true;
 const before=collect(),privileges=JSON.parse(sql(privilegesSql).stdout);validateBefore(before,privileges);pass('Installed qualification Phase 4/5 and Ofissio preflight passes with 29 protected baseline tables');
 const stale=structuredClone(before);stale.baseline.vendors.checksum='stale';
 const denied=sql(transaction(stale),database,false);assert.notEqual(denied.status,0);assert.match(denied.stderr,/Baseline changed/);assert.equal(collect().guides_objects.length,0);pass('Stale baseline stops before DDL and leaves no guides');
 sql(transaction(before));const after=collect();validateAfter(before,after);validateChecks(JSON.parse(sql(postChecksSql).stdout));pass('Atomic instrument commits only reviewed rubric changes and all eight SQL postchecks pass');
 for(const item of source)sql(item.sql);validateAfter(before,collect());pass('Idempotent migration replay preserves all existing data owners ACL policies and qualification workflow');
 const weak=JSON.parse(sql(`BEGIN;DROP POLICY "Vendor QC guides read" ON public.vendor_qc_parameter_guides;CREATE POLICY "Vendor QC guides read" ON public.vendor_qc_parameter_guides FOR SELECT TO authenticated USING(true);${postChecksSql};ROLLBACK;`).stdout);
 assert.equal(weak.policies_complete,false);assert.throws(()=>validateChecks(weak));pass('Postchecks detect a weakened guide SELECT policy');
 const tampered=structuredClone(after);tampered.functions.find(f=>f.name==='vendor_record_sample_qc').source+='-- unreviewed';assert.throws(()=>validateAfter(before,tampered));pass('Post-validation rejects unreviewed recording function changes');
 const rollback=fs.readFileSync('supabase/rollbacks/202611120002_vendor_sewing_qc_rubric_rollback.sql','utf8');sql(rollback);sql(rollback);const final=collect();assert.ok(same(stable(final),stable(before)));assert.equal(final.guides_objects.length,0);pass('Rollback twice restores the complete installed baseline and removes only new rubric objects');
 const backup=fs.readFileSync('scripts/backup-vendor-sewing-qc-release.mjs','utf8');assert.ok(backup.includes('default_transaction_read_only=on'));assert.ok(backup.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));assert.ok(!backup.includes('qualification-migration-approval.json'));assert.ok(backup.includes("local(instrument(cloneBefore"));pass('Backup driver uses read-only production connections and keeps DDL on offline clone');
} finally {
 if(created){
  if(collect().guides_objects.length)sql(fs.readFileSync('supabase/rollbacks/202611120002_vendor_sewing_qc_rubric_rollback.sql','utf8'));
  sql(fs.readFileSync('supabase/rollbacks/202611120001_vendor_qualification_workflow_rollback.sql','utf8'));
 }
 if(catalog)sql(fs.readFileSync('supabase/rollbacks/202611110003_vendor_sample_ofissio_references_rollback.sql','utf8'));
 assert.equal(sql(installedSnapshot).stdout,restoreSource);
 fs.writeFileSync('docs/vendor-management/sewing-qc-evidence/RELEASE_GATE_TESTS.json',JSON.stringify({checked_at:new Date().toISOString(),target:container,network:'none',original_backup_baseline_restored:true,production_accessed:false,results},null,2)+'\n');
}
console.log(`RESULT | ${results.length}/${results.length}`);
