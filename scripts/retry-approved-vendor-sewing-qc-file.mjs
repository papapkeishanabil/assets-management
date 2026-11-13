// Continues the user's unchanged SQL consent only after a failed attempt is proven rolled back.
// Uses the existing owned task container's PGPASSWORD without reading/exporting its value.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { target,source,hash,same,assertReleasePins,snapshotSql,privilegesSql,validateBefore,validateAfter,validateChecks,postChecksSql,instrument } from './vendor-sewing-qc-release-checks.mjs';
const container='d4318503f3f2',authorizationFile='.vercel/sewing-qc-file-retry-authorization.json';
const authorization=JSON.parse(fs.readFileSync(authorizationFile));
assert.equal(authorization.target,target);assert.equal(authorization.consumed,false);
assert.equal(authorization.basis,'UNCHANGED_USER_CONSENT_AFTER_VERIFIED_ROLLBACK');
const original=JSON.parse(fs.readFileSync('.vercel/sewing-qc-migration-approval.json'));
assert.equal(original.explicit_user_approval,true);assert.equal(original.consumed,true);
assert.equal(hash(fs.readFileSync('.vercel/sewing-qc-migration-approval.json')),authorization.original_approval_sha256);
assert.equal(original.user_quote,authorization.user_quote);assert.ok(same(original.sql_files,authorization.sql_files));
assert.ok(same(authorization.sql_files,source.map(({file,sha256})=>({file,sha256}))));
assertReleasePins();
const preparation=JSON.parse(fs.readFileSync('docs/vendor-management/sewing-qc-evidence/RELEASE_PREPARATION.json'));
assert.ok(same(preparation.source_sha256,authorization.release_source_sha256));
const folder=fs.realpathSync(authorization.backup_directory);
assert.match(folder.replaceAll('\\','/'),/^D:\/Backups\/harmas-pre-sewing-qc-\d{8}-\d{6}-[a-f0-9]{8}$/);
const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json')));
assert.equal(manifest.target,target);assert.equal(hash(fs.readFileSync(path.join(folder,'database.dump'))),manifest.sha256);
assert.ok(manifest.application_restore_verified&&manifest.storage_blob_backup_verified&&manifest.migrations_and_rollbacks_twice_offline);
assert.ok(Date.now()-Date.parse(manifest.started_at)<3600000,'Require a recent backup');
const blobs=JSON.parse(fs.readFileSync(path.join(folder,'storage-backup-manifest.json')));
assert.equal(blobs.complete,true);for(const blob of blobs.objects){assert.match(blob.file,/^[a-f0-9]{64}\.blob$/);assert.equal(hash(fs.readFileSync(path.join(folder,'storage-blobs',blob.file))),blob.sha256);}
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');
let counter=0,attempted=false,committed=false,verified=false;
function status(state,extra={}){write('.vercel/sewing-qc-release-status.json',{state,updated_at:new Date().toISOString(),backup_directory:folder,migration_attempted:attempted,production_migration_executed:committed,...extra});console.log(state);}
function run(args,timeout=30000){const result=spawnSync('docker',args,{encoding:'utf8',maxBuffer:128e6,timeout});if(result.status!==0){write(path.join(folder,'private-file-retry-error.json'),{status:result.status,signal:result.signal,error:result.error?.code||null});fs.writeFileSync(path.join(folder,'private-file-retry-error.log'),result.stderr||'');throw Error('File transport failed; inspect private report before retry');}return result.stdout.trim();}
function execute(query,writeMode=false){
 if(writeMode)assert.ok(attempted&&authorization.consumed,'One-use authorization must be consumed first');
 const name='sewing-file-'+(++counter)+'.sql',file=path.join(folder,name);
 fs.writeFileSync(file,writeMode?query:`BEGIN READ ONLY;SET LOCAL timezone='UTC';SET LOCAL search_path=public,pg_temp;${query};ROLLBACK;`);
 run(['cp',file,container+':/tmp/'+name]);
 return run(['exec','--env',`PGOPTIONS=-c default_transaction_read_only=${writeMode?'off':'on'} -c statement_timeout=120000 -c client_min_messages=warning`,container,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','--file=/tmp/'+name],180000);
}
try{
 assert.ok(/^T/.test(run(['exec',container,'ps','-o','stat=','-p','1'])),'Original stalled client must remain frozen');
 status('APPROVED_FILE_TRANSPORT_FINAL_PREFLIGHT');
 const fresh=JSON.parse(execute(snapshotSql));validateBefore(fresh,JSON.parse(execute(privilegesSql)));
 assert.ok(same(fresh,manifest.post_dump_baseline),'Live baseline must exactly match verified backup');
 const activity=JSON.parse(execute("SELECT jsonb_build_object('transactions',(SELECT count(*) FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND datname=current_database() AND xact_start IS NOT NULL),'locks',(SELECT count(*) FROM pg_locks WHERE pid<>pg_backend_pid() AND relation IN ('public.vendor_categories'::regclass,'public.vendor_qc_parameters'::regclass)))"));
 assert.equal(activity.transactions,0);assert.equal(activity.locks,0);
 const sql=instrument(fresh),previous=fs.readFileSync(path.join(folder,'approved-sewing-qc-migration.sql'),'utf8');
 assert.equal(hash(sql),hash(previous),'Retry must send byte-identical reviewed SQL');
 authorization.consumed=true;authorization.attempted_at=new Date().toISOString();write(authorizationFile,authorization);attempted=true;
 status('APPROVED_FILE_TRANSPORT_EXECUTION_STARTED');
 const result=execute(sql+"\nSELECT 'SEWING_QC_COMMIT_CONFIRMED';",true);
 assert.ok(result.split(/\r?\n/).includes('SEWING_QC_COMMIT_CONFIRMED'),'No commit marker; inspect outcome');committed=true;
 status('MIGRATION_COMMITTED_VERIFYING');
 const after=JSON.parse(execute(snapshotSql));validateAfter(fresh,after);const checks=JSON.parse(execute(postChecksSql));validateChecks(checks);verified=true;
 write(path.join(folder,'production-after-sewing-qc.json'),after);
 Object.assign(manifest,{production_migration_executed:true,production_commit_confirmed:true,production_verified_at:new Date().toISOString()});write(path.join(folder,'manifest.json'),manifest);
 const report={checked_at:manifest.production_verified_at,target,sql_files:authorization.sql_files,backup_directory:folder,database_dump_sha256:manifest.sha256,logical_restore_tables:manifest.logical_restore_tables,logical_restore_rows:manifest.logical_restore_rows,storage_blob_backup_verified:true,storage_blobs:manifest.storage_blobs,baseline_tables_verified:29,existing_data_owners_acls_policies_and_guards_preserved:true,reviewed_recording_function_change_only:true,production_migration_executed:true,production_commit_confirmed:true,post_checks:checks,previous_attempt_rollback_verified:true,identical_sql_file_transport:true,business_fixture_created:false,accounts_created:false,git_push:false,frontend_promoted:false};
 write('docs/vendor-management/sewing-qc-evidence/PRODUCTION_MIGRATION_CHECKS.json',report);
 status('MIGRATION_COMMITTED_VERIFIED',{report_file:'docs/vendor-management/sewing-qc-evidence/PRODUCTION_MIGRATION_CHECKS.json'});
}catch(error){status(committed?'MIGRATION_COMMITTED_REVIEW_REQUIRED':attempted?'MIGRATION_OUTCOME_REVIEW_REQUIRED':'FILE_RETRY_PREFLIGHT_FAILED_NO_PRODUCTION_WRITE',{message:error.message});process.exitCode=1;}
finally{if(verified){run(['rm','--force',container]);console.log('Owned task container removed; its password environment is gone.');}}
