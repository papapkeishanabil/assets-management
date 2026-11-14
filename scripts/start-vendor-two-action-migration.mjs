// Interactive hidden input; exact migration authorization is validated first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { loadAuthorization, statusFile } from './vendor-two-action-migration-plan.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); process.chdir(root);
if (!process.stdin.isTTY) throw Error('Open this helper in an interactive terminal');
const approval = loadAuthorization();
process.stdout.write('\x1b]0;HARMAS - Migration Sampel Dua Langkah DISETUJUI\x07');
console.log('HARMAS uwlxkwyauxwewoexfgwi: hanya migration 202611140001 yang sudah disetujui.');
console.log('Backup dan baseline diperiksa ulang; SQL hanya dijalankan jika seluruh pemeriksaan lulus.');
console.log('Tidak deploy Edge/frontend atau push Git. Password PostgreSQL HARMAS, bukan Ofissio/VPS; jangan kirim di chat.');
fs.writeFileSync(statusFile, JSON.stringify({ state: 'WAITING_FOR_APPROVED_MIGRATION_PASSWORD', backup_directory: approval.backup_directory, pid: process.pid, updated_at: new Date().toISOString(), migration_attempted: false, production_migration_executed: false }) + '\n');
async function password() {
  readline.emitKeypressEvents(process.stdin); process.stdin.setRawMode(true); process.stdin.resume(); process.stdout.write('Password PostgreSQL HARMAS: ');
  return new Promise((resolve, reject) => {
    let value = '';
    function done() { process.stdin.off('keypress', key); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); }
    function key(text, event) {
      if (event?.ctrl && event.name === 'c') { done(); value = ''; reject(Error('Dibatalkan')); }
      else if (event?.name === 'return') { done(); resolve(value); value = ''; }
      else if (event?.name === 'backspace') value = value.slice(0, -1);
      else if (text && !event?.ctrl && !event?.meta && !/[\r\n\x1b]/.test(text)) value += text;
    }
    process.stdin.on('keypress', key);
  });
}
try {
  process.env.PGPASSWORD = await password(); if (!process.env.PGPASSWORD.trim()) throw Error('Password kosong');
  const child = spawn(process.execPath, ['scripts/apply-approved-vendor-two-action-samples.mjs'], { cwd: root, env: process.env, stdio: 'inherit' });
  const code = await new Promise((resolve, reject) => { child.once('exit', resolve); child.once('error', reject); }); process.exitCode = code || 0;
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { delete process.env.PGPASSWORD; console.log('Password dibersihkan. Periksa status sebelum mengulang langkah apa pun.'); }
