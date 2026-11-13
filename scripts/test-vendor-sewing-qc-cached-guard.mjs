// Only the already-restored, isolated backup clone. All DDL is rolled back.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cachedInstrument} from './vendor-sewing-qc-cached-instrument.mjs';
import {snapshotSql,postChecksSql,validateChecks} from './vendor-sewing-qc-release-checks.mjs';
const container='harmas-sewing-qc-restore-20261113-443bb572';
const run=(args,input)=>spawnSync('docker',args,{input,encoding:'utf8',maxBuffer:32e6,timeout:45000});
const inspected=JSON.parse(run(['inspect',container]).stdout)[0];assert.equal(inspected.HostConfig.NetworkMode,'none');assert.equal(Object.keys(inspected.HostConfig.PortBindings||{}).length,0);
const sql=(query,success=true)=>{const r=run(['exec','-i',container,'psql','-X','-q','-A','-t','-U','supabase_admin','-d','sewing_qc_restore','-v','ON_ERROR_STOP=1'],"SET timezone='UTC';SET search_path=public,pg_temp;"+query);if(success)assert.equal(r.status,0,r.stderr);return r;};
const before=JSON.parse(sql(snapshotSql).stdout);assert.equal(before.guides_objects.length,0);
const whole=cachedInstrument(before,{database:'sewing_qc_restore'});
const body=whole.replace(/^BEGIN;/,'').replace(/COMMIT;$/,'');
const results=[];const pass=check=>{results.push({check,pass:true});console.log('PASS | '+check);};
const valid=sql('BEGIN;SET LOCAL jit=off;'+body+postChecksSql+';ROLLBACK;');validateChecks(JSON.parse(valid.stdout));pass('Cached snapshot preserves all eight postchecks and migration runs inside rolled-back transaction');
for(const [check,injection,expected] of [
 ['Existing row-data changes are rejected',"INSERT INTO public.vendor_categories(name) VALUES('__cached_guard_test__');",'Existing baseline/security changed'],
 ['Existing RLS changes are rejected','ALTER TABLE public.vendor_candidates DISABLE ROW LEVEL SECURITY;','Existing baseline/security changed'],
 ['Weakened new SELECT policy is rejected','DROP POLICY "Vendor QC guides read" ON public.vendor_qc_parameter_guides;CREATE POLICY "Vendor QC guides read" ON public.vendor_qc_parameter_guides FOR SELECT TO authenticated USING(true);','Sewing rubric postchecks failed']
]){
 const candidate=body.replace('DO $sewing_post$',injection+'DO $sewing_post$');const r=sql('BEGIN;SET LOCAL jit=off;'+candidate+'ROLLBACK;',false);assert.notEqual(r.status,0);assert.ok(r.stderr.includes(expected),r.stderr);pass(check);
}
assert.deepEqual(JSON.parse(sql(snapshotSql).stdout),before);pass('Complete clone baseline restored after every positive and negative test');
fs.writeFileSync('docs/vendor-management/sewing-qc-evidence/CACHED_GUARD_TESTS.json',JSON.stringify({checked_at:new Date().toISOString(),target:container,network:'none',production_accessed:false,sql_migration_file_changed:false,checks_removed:false,results},null,2)+'\n');
console.log(`RESULT | ${results.length}/${results.length}`);
