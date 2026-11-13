// Only the exact, separately approved sewing QC rubric migration. Production business CRUD is never exercised here.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cachedInstrument} from './vendor-sewing-qc-cached-instrument.mjs';
import {target,source,hash,snapshotSql,privilegesSql,validateBefore,validateAfter,validateChecks,postChecksSql,instrument,same,assertReleasePins} from './vendor-sewing-qc-release-checks.mjs';
const approvalFile='.vercel/sewing-qc-final-authorization.json',statusFile='.vercel/sewing-qc-release-status.json';
const approval=JSON.parse(fs.readFileSync(approvalFile,'utf8'));assert.equal(approval.target,target);assert.equal(approval.explicit_user_approval,true);assert.equal(approval.consumed,false);assert.ok(approval.user_quote);
assert.equal(approval.basis,'RECOVER_OR_CONTINUE_SAME_APPROVED_MIGRATION');
assert.deepEqual(approval.previous_authorizations.map(item=>item.file),['.vercel/sewing-qc-migration-approval.json','.vercel/sewing-qc-file-retry-authorization.json']);
assert.equal(JSON.parse(fs.readFileSync(approval.previous_authorizations[0].file)).explicit_user_approval,true);
for(const previous of approval.previous_authorizations){const bytes=fs.readFileSync(previous.file);assert.equal(hash(bytes),previous.sha256);const permission=JSON.parse(bytes);assert.equal(permission.user_quote,approval.user_quote);assert.equal(permission.consumed,true);assert.ok(same(permission.sql_files,approval.sql_files));}
assert.ok(same(approval.sql_files,source.map(({file,sha256})=>({file,sha256}))));for(const[file,digest]of Object.entries(approval.release_source_sha256||{}))assert.equal(hash(fs.readFileSync(file)),digest,'Release driver changed: '+file);
assertReleasePins();
const preparation=JSON.parse(fs.readFileSync('docs/vendor-management/sewing-qc-evidence/RELEASE_PREPARATION.json'));
assert.ok(same(approval.release_source_sha256,preparation.source_sha256),'Approval must pin every release source');
assert.ok(process.env.PGPASSWORD,'Provide PGPASSWORD through the interactive terminal, never chat');
let folder='',attempted=false,committed=false;
const write=(file,v)=>fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n');
function status(state,extra={}){write(statusFile,{state,updated_at:new Date().toISOString(),backup_directory:folder,production_migration_executed:committed,migration_attempted:attempted,...extra});console.log(state);}
function run(args,input,timeout=180000){const r=spawnSync('docker',args,{input,env:process.env,encoding:'utf8',maxBuffer:128e6,timeout});if(r.status!==0){if(folder)fs.writeFileSync(path.join(folder,attempted?'private-migration-error.log':'private-final-preflight-error.log'),r.stderr||String(r.error));throw Error('PostgreSQL operation failed; inspect private backup log and status before any retry');}return r.stdout;}
let sqlCounter=0;
function production(q,writeMode=false){
 if(writeMode)assert.ok(attempted&&approval.consumed,'One-use authorization must be consumed');
 const options='-c default_transaction_read_only='+(writeMode?'off':'on')+' -c client_min_messages=warning -c statement_timeout=120000 -c jit=off';
 const file='final-release-'+(++sqlCounter)+'.sql';
 fs.writeFileSync(path.join(folder,file),writeMode?q:concatReadOnly(q));
 return run(['run','--rm','--label','harmas.task=sewing-final-release','--env','PGPASSWORD','--env','PGHOST=aws-0-ap-southeast-1.pooler.supabase.com','--env','PGPORT=6543','--env','PGUSER=postgres.uwlxkwyauxwewoexfgwi','--env','PGDATABASE=postgres','--env','PGSSLMODE=require','--env','PGCONNECT_TIMEOUT=20','--env','PGOPTIONS='+options,'--mount','type=bind,source='+folder+',target=/release,readonly','postgres:17','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','--file=/release/'+file]).trim();
}
function concatReadOnly(q){return "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL timezone='UTC';SET LOCAL search_path=public,pg_temp;"+q+";ROLLBACK;";}
const collect=()=>JSON.parse(production(snapshotSql));
function backup(){const state=JSON.parse(fs.readFileSync(statusFile,'utf8'));folder=fs.realpathSync(state.backup_directory);assert.match(folder.replaceAll('\\','/'),/^D:\/Backups\/harmas-pre-sewing-qc-\d{8}-\d{6}-[a-f0-9]{8}$/);const m=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));assert.equal(m.target,target);assert.equal(m.sha256,hash(fs.readFileSync(path.join(folder,'database.dump'))));assert.ok(m.application_restore_verified&&m.migrations_and_rollbacks_twice_offline&&m.stale_transaction_rejected,'Restore/rehearsal backup belum terverifikasi');assert.ok(m.storage_blob_backup_verified,'Backup Storage belum lengkap; lengkapi file privat melalui Dashboard, lalu verifikasi ulang sebelum migration');assert.ok(same(m.sql_files,approval.sql_files));return m;}
function diagnose(fresh,manifest,label){
 write(path.join(folder,'private-final-live-'+label+'.json'),fresh);
 const previous=manifest.post_dump_baseline;
 const tables=Object.keys(previous.baseline).filter(name=>!same(previous.baseline[name],fresh.baseline[name])).map(name=>({name,before_count:previous.baseline[name].count,after_count:fresh.baseline[name].count}));
 const sections=Object.keys(previous).filter(key=>key!=='baseline'&&!same(previous[key],fresh[key]));
 write('docs/vendor-management/sewing-qc-evidence/FINAL_PREFLIGHT_DIFF.json',{checked_at:new Date().toISOString(),backup_directory:folder,changed_tables:tables,changed_metadata_sections:sections,exact_baseline_matches:same(fresh,previous),production_write_requests:0});
}
try{
 let manifest=backup();status('FINAL_READONLY_OUTCOME_INSPECTION');let fresh=collect();
 let recovered=false,checks,after;
 if(fresh.guides_objects.length){
  committed=true;status('INSTALLED_MIGRATION_READONLY_VERIFICATION');
  checks=JSON.parse(production(postChecksSql));validateChecks(checks);validateAfter(manifest.post_dump_baseline,fresh);after=fresh;recovered=true;
  approval.consumed=true;approval.inspection_only_completed=true;write(approvalFile,approval);
 }else{
  let privileges=JSON.parse(production(privilegesSql));validateBefore(fresh,privileges);diagnose(fresh,manifest,'initial');
  const age=Date.now()-Date.parse(manifest.started_at);
  if(age<0||age>=3600000||!same(fresh,manifest.post_dump_baseline)){
   const refreshed=spawnSync(process.execPath,['scripts/backup-vendor-sewing-qc-release.mjs'],{env:process.env,stdio:'inherit',timeout:1200000});assert.equal(refreshed.status,0,'Backup refresh failed; no migration attempted');manifest=backup();fresh=collect();privileges=JSON.parse(production(privilegesSql));validateBefore(fresh,privileges);diagnose(fresh,manifest,'refreshed');
  }
  assert.ok(same(fresh,manifest.post_dump_baseline),'Live baseline differs from verified backup');assert.ok(Date.now()-Date.parse(manifest.started_at)<3600000,'Verified backup too old');
  const blobManifest=JSON.parse(fs.readFileSync(path.join(folder,'storage-backup-manifest.json')));for(const file of blobManifest.objects){assert.match(file.file,/^[a-f0-9]{64}\.blob$/);assert.equal(hash(fs.readFileSync(path.join(folder,'storage-blobs',file.file))),file.sha256,'Backup blob changed');}
  const sql=cachedInstrument(fresh);fs.writeFileSync(path.join(folder,'approved-sewing-cached-migration.sql'),sql);
  approval.consumed=true;approval.attempted_at=new Date().toISOString();approval.backup_directory=folder;write(approvalFile,approval);attempted=true;status('APPROVED_CACHED_GUARD_MIGRATION_EXECUTION_STARTED');
  const output=production(sql+"\nSELECT 'SEWING_QC_COMMIT_CONFIRMED';",true);assert.ok(output.split(/\r?\n/).includes('SEWING_QC_COMMIT_CONFIRMED'),'Commit marker missing; inspect before retry');committed=true;status('MIGRATION_COMMITTED_VERIFYING');
  after=collect();validateAfter(fresh,after);checks=JSON.parse(production(postChecksSql));validateChecks(checks);
 }
 write(path.join(folder,'production-after-sewing-qc.json'),after);manifest.production_migration_executed=true;manifest.production_commit_confirmed=true;manifest.production_verified_at=new Date().toISOString();write(path.join(folder,'manifest.json'),manifest);
 const report={checked_at:manifest.production_verified_at,target,sql_files:approval.sql_files,backup_directory:folder,database_dump_sha256:manifest.sha256,logical_restore_tables:manifest.logical_restore_tables,logical_restore_rows:manifest.logical_restore_rows,storage_blob_backup_verified:true,storage_blobs:manifest.storage_blobs,baseline_tables_verified:29,existing_data_owners_acls_policies_and_guards_preserved:true,reviewed_recording_function_change_only:true,production_migration_executed:true,production_commit_confirmed:true,confirmation_method:recovered?'post_restart_readonly_schema_and_exact_baseline_verification':'commit_marker_and_postchecks',recovered_previously_committed_migration:recovered,post_checks:checks,business_fixture_created:false,accounts_created:false,git_push:false,frontend_promoted:false};
 write('docs/vendor-management/sewing-qc-evidence/PRODUCTION_MIGRATION_CHECKS.json',report);status('MIGRATION_COMMITTED_VERIFIED',{report_file:'docs/vendor-management/sewing-qc-evidence/PRODUCTION_MIGRATION_CHECKS.json'});
}catch(error){status(committed?'MIGRATION_COMMITTED_REVIEW_REQUIRED':attempted?'MIGRATION_OUTCOME_REVIEW_REQUIRED':'FINAL_PREFLIGHT_FAILED_NO_PRODUCTION_WRITE',{message:error.message});process.exitCode=1;}
