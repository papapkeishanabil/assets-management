// Upload only the reviewed prebuilt artifact, without assigning a production domain.
// Default mode is local validation. --execute additionally requires verified migration.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { hash, assertReleasePins } from './vendor-two-action-release-checks.mjs';
assertReleasePins();
const dir='docs/vendor-management/two-action-sample-evidence';
const approval=JSON.parse(fs.readFileSync('.vercel/two-action-deployment-approval.json'));
const artifact=JSON.parse(fs.readFileSync('.vercel/two-action-artifact.json'));
assert.equal(approval.explicit_user_approval,true);
assert.equal(approval.approval_scope,'two-action-edge-and-frontend');
assert.equal(approval.staging_and_promotion_authorized,true);
assert.equal(approval.frontend_artifact_sha256,hash(fs.readFileSync('.vercel/two-action-artifact.json')));
assert.equal(artifact.commit,approval.frontend_commit);
assert.equal(artifact.project_id,'prj_2MBxDEiNjz80jfB2L0dQ55hUbG0P');
assert.equal(artifact.team_id,'team_gulGpJeEXpB77MplKv8w4Ilo');
assert.equal(approval.project_id,artifact.project_id);assert.equal(approval.team_id,artifact.team_id);
const output=path.join(artifact.build_directory,'.vercel/output');
const linked=JSON.parse(fs.readFileSync(path.join(artifact.build_directory,'.vercel/project.json')));
assert.equal(linked.projectId,artifact.project_id);assert.equal(linked.orgId,artifact.team_id);
for(const asset of artifact.assets){
 assert.match(asset.path,/^\/[A-Za-z0-9._/-]*$/);assert.ok(!asset.path.includes('..'));
 assert.equal(hash(fs.readFileSync(path.join(output,'static',asset.path.slice(1)))),asset.sha256,asset.path);
}
const walk=folder=>fs.readdirSync(folder,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(folder,e.name)):[path.join(folder,e.name)]);
const outputFiles=walk(output).map(file=>({file:path.relative(output,file).replaceAll('\\','/'),sha256:hash(fs.readFileSync(file))}));
const preparationFile=dir+'/DEPLOYMENT_PREPARATION.json';
const execute=process.argv[2]==='--execute';
assert.ok(!process.argv[2]||['--check','--execute'].includes(process.argv[2]));
if(!execute){
 fs.writeFileSync(preparationFile,JSON.stringify({prepared_at:new Date().toISOString(),source_commit:artifact.commit,
  project_id:artifact.project_id,team_id:artifact.team_id,frontend_artifact_sha256:approval.frontend_artifact_sha256,
  stage_script_sha256:hash(fs.readFileSync('scripts/stage-vendor-two-action-release.mjs')),
  output_files:outputFiles,deploy_command:'vercel deploy --prebuilt --prod --skip-domain --yes',deployed:false},null,2)+'\n');
 console.log(JSON.stringify({validated:true,prebuilt_files:outputFiles.length,static_assets:artifact.assets.length,source_commit:artifact.commit,deployed:false}));
}else{
 const prepared=JSON.parse(fs.readFileSync(preparationFile));
 assert.equal(prepared.frontend_artifact_sha256,approval.frontend_artifact_sha256);
 assert.equal(prepared.stage_script_sha256,hash(fs.readFileSync('scripts/stage-vendor-two-action-release.mjs')));
 assert.deepEqual(outputFiles,prepared.output_files,'Prebuilt output changed');
 const migration=JSON.parse(fs.readFileSync('.vercel/two-action-migration-status.json'));
 assert.equal(migration.state,'MIGRATION_COMMITTED_VERIFIED');
 const statusFile='.vercel/two-action-deploy-status.json',lockFile='.vercel/two-action-staging-execution.lock';
 assert.ok(!fs.existsSync(statusFile),'An upload was previously attempted; review existing deployment before retry');
 const lock=fs.openSync(lockFile,'wx');
 const status={state:'STAGING_UPLOAD_STARTED',started_at:new Date().toISOString(),source_commit:artifact.commit,
  frontend_artifact_sha256:approval.frontend_artifact_sha256,production_domain_assigned:false,frontend_promoted:false};
 const write=()=>fs.writeFileSync(statusFile,JSON.stringify(status,null,2)+'\n');
 try{
  write();
  const r=spawnSync('cmd.exe',['/d','/s','/c','vercel.cmd deploy --prebuilt --prod --skip-domain --yes'],{
   cwd:artifact.build_directory,env:{...process.env,VERCEL_NO_UPDATE_NOTIFIER:'1'},encoding:'utf8',timeout:240000,maxBuffer:8e6,windowsHide:true});
  fs.writeFileSync('.vercel/two-action-staging-upload.private.log',(r.stdout||'')+'\n'+(r.stderr||''));
  assert.equal(r.status,0,'Upload did not report success; inspect private log/outcome before retry');
  const urls=(r.stdout||'').match(/https:\/\/harmas-asset-management-[a-z0-9-]+\.vercel\.app/g);
  assert.ok(urls?.length,'Deployment URL missing; inspect upload outcome before retry');
  status.deployment_url=urls.at(-1);status.state='STAGED_WAITING_FOR_VERIFICATION';status.updated_at=new Date().toISOString();write();
  console.log(JSON.stringify({staged:true,deployment_url:status.deployment_url,source_commit:artifact.commit,production_domain_assigned:false}));
 }catch(error){status.state='STAGING_UPLOAD_OUTCOME_REVIEW_REQUIRED';status.message=error.message;status.updated_at=new Date().toISOString();write();throw error;}
 finally{fs.closeSync(lock);fs.unlinkSync(lockFile);}
}
