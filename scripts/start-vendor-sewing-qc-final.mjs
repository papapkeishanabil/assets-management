// Interactive execution only after separate explicit approval has been recorded by the release agent.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import readline from 'node:readline';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {assertReleasePins} from './vendor-sewing-qc-release-checks.mjs';
import {randomUUID} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');process.chdir(root);
const approval=JSON.parse(fs.readFileSync('.vercel/sewing-qc-final-authorization.json','utf8'));assert.equal(approval.explicit_user_approval,true);assert.equal(approval.consumed,false);assert.ok(process.stdin.isTTY);assertReleasePins();
process.stdout.write('\x1b]0;HARMAS - Finalisasi Rubrik Jahit DISETUJUI\x07');
console.log('Target produksi: uwlxkwyauxwewoexfgwi. Hanya 202611120002.');
console.log('Migration sudah disetujui terpisah. Backup diperiksa/diulang bila berubah, lalu migration rubrik Jahit dalam satu transaksi.');
console.log('Tidak mengaktifkan kandidat, membuat akun, push Git, atau deploy frontend. Password tidak ditampilkan/disimpan.');
fs.writeFileSync('.vercel/sewing-qc-release-status.json',JSON.stringify({state:'WAITING_FOR_APPROVED_MIGRATION_PASSWORD',backup_directory:approval.backup_directory,updated_at:new Date().toISOString(),pid:process.pid,production_migration_executed:false})+'\n');
async function password(){readline.emitKeypressEvents(process.stdin);process.stdin.setRawMode(true);process.stdin.resume();process.stdout.write('Password PostgreSQL HARMAS: ');return new Promise((resolve,reject)=>{let value='';function key(text,event){if(event?.ctrl&&event.name==='c'){done();value='';reject(Error('Dibatalkan'));}else if(event?.name==='return'){done();resolve(value);value='';}else if(event?.name==='backspace'){value=value.slice(0,-1);}else if(text&&!event?.ctrl&&!event?.meta&&!/[\r\n\x1b]/.test(text))value+=text;}function done(){process.stdin.off('keypress',key);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');}process.stdin.on('keypress',key);});}
try{
 process.env.PGPASSWORD=await password();if(!process.env.PGPASSWORD.trim())throw Error('Password kosong');
 for(let attempt=0;attempt<3;attempt++){
  assertReleasePins();
  const child=spawn(process.execPath,['scripts/apply-approved-vendor-sewing-qc-final.mjs'],{cwd:root,env:process.env,stdio:'inherit'});
  const code=await new Promise((resolve,reject)=>{child.once('exit',resolve);child.once('error',reject);});process.exitCode=code||0;
  if(!code)break;
  const state=JSON.parse(fs.readFileSync('.vercel/sewing-qc-release-status.json'));
  const permission=JSON.parse(fs.readFileSync('.vercel/sewing-qc-final-authorization.json'));
  if(state.migration_attempted||permission.consumed||state.state!=='FINAL_PREFLIGHT_FAILED_NO_PRODUCTION_WRITE'||attempt===2)break;
  const nonce=randomUUID(),deadline=Date.now()+10*60*1000;
  fs.writeFileSync('.vercel/sewing-qc-review-session.json',JSON.stringify({pid:process.pid,nonce,waiting:true,expires_at:new Date(deadline).toISOString(),backup_directory:state.backup_directory})+'\n');
  console.log('Belum ada penulisan produksi. Menunggu tinjauan diagnostik; password tetap di memori maksimal 10 menit, lalu dibersihkan.');
  let resume=false;
  while(Date.now()<deadline){
   await new Promise(resolve=>setTimeout(resolve,1000));
   const file='.vercel/sewing-qc-review-continue.json';if(!fs.existsSync(file))continue;
   const command=JSON.parse(fs.readFileSync(file));if(command.nonce!==nonce)continue;
   if(command.action!=='retry-same-approved-migration')break;
   const current=JSON.parse(fs.readFileSync('.vercel/sewing-qc-final-authorization.json'));
   assert.equal(current.explicit_user_approval,true);assert.equal(current.consumed,false);
   assert.deepEqual(current.sql_files,approval.sql_files);assertReleasePins();resume=true;break;
  }
  fs.writeFileSync('.vercel/sewing-qc-review-session.json',JSON.stringify({pid:process.pid,nonce,waiting:false,continued:resume})+'\n');
  if(!resume)break;
  console.log('Melanjutkan SQL yang sama setelah review; pemeriksaan lengkap diulang.');
 }
}
catch(error){console.error(error.message);process.exitCode=1;}
finally{delete process.env.PGPASSWORD;console.log('Password dibersihkan. Periksa status sebelum mengulang langkah apa pun.');}
