// Actual form components + intercepted synthetic APIs. No .env, database or production requests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const playwrightPath = process.env.PLAYWRIGHT_PACKAGE_PATH || 'C:/Users/user/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
const { chromium } = await import(pathToFileURL(playwrightPath).href);
const origin = 'http://127.0.0.1:7038', api = 'http://127.0.0.1:54329';
const id = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const roleNames = ['super_admin', 'sourcing', 'hrd'];
const user = (n, role, account_status = 'ACTIVE') => ({ id: id(n), full_name: `Pengguna fixture ${n}`, account_status, role_id: id(10001 + roleNames.indexOf(role)) });
const ordinary = [user(1, 'super_admin'), user(2, 'sourcing'), user(3, 'hrd'), user(4, 'sourcing', 'INACTIVE')];
const results = [], errors = [], external = [], writes = [], queries = [];
const pass = check => { results.push({ check, pass: true }); console.log('PASS | ' + check); };
const evidence = 'docs/vendor-management/pic-default-evidence'; fs.mkdirSync(evidence, { recursive: true });
const emptyEnv = fs.mkdtempSync(path.join(os.tmpdir(), 'harmas-pic-env-'));
let server, browser, page;
try {
  server = await createServer({ configFile: false, envDir: emptyEnv, plugins: [react()], define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(api), 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_loopback_fixture') }, server: { host: '127.0.0.1', port: 7038, strictPort: true }, clearScreen: false });
  await server.listen(); browser = await chromium.launch({ headless: true });
  const context = await browser.newContext(); let scenario = '';
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) { external.push(url.hostname); return route.abort(); }
    if (url.origin !== api) return route.continue();
    if (url.pathname === '/rest/v1/user_profiles') {
      assert.equal(req.method(), 'GET'); assert.equal(url.searchParams.get('account_status'), 'eq.ACTIVE');
      assert.equal(url.searchParams.get('select'), 'id,full_name,account_status,role_id');
      const rows = scenario === 'pagination'
        ? Array.from({ length: 501 }, (_, n) => n === 0 ? user(2, 'sourcing') : n === 500 ? user(900, 'sourcing') : user(n + 100, 'hrd'))
        : scenario.startsWith('multi') ? [...ordinary, user(5, 'sourcing')] : ordinary;
      const active = rows.filter(u => u.account_status === 'ACTIVE');
      const from = Number(url.searchParams.get('offset') || 0), limit = Number(url.searchParams.get('limit') || 500);
      queries.push({ scenario, from, limit });
      await new Promise(resolve => setTimeout(resolve, 150));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(active.slice(from, from + limit)) });
    }
    if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: url.pathname === '/rest/v1/roles' ? JSON.stringify(roleNames.map((role_name, n) => ({ id: id(10001 + n), role_name }))) : '[]' });
    const payload = req.postDataJSON(); writes.push({ scenario, path: url.pathname, method: req.method(), payload });
    if (req.method() === 'DELETE') return route.fulfill({ status: 204 });
    const body = url.pathname.endsWith('/vendor_candidates') ? [{ id: id(99) }] : { ...payload, id: id(99) };
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(body) });
  });
  page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  const pic = label => label === 'PIC internal *' ? page.locator('select[name="internal_pic_id"]') : page.getByLabel(label, { exact: true });
  async function expectPic(label, value) {
    const element = await pic(label).elementHandle();
    await page.waitForFunction(({ element, value }) => element.value === value, { element, value }, { timeout: 5000 });
  }
  async function open(value, count = value === 'pagination' ? 501 : value.startsWith('multi') ? 4 : 3) {
    scenario = value; await page.goto(origin + '/scripts/fixtures/vendor-pic-browser.html?scenario=' + value);
    await page.getByRole('main').waitFor();
    await page.waitForFunction(n => document.querySelector('output[aria-label="Jumlah opsi"]')?.textContent === String(n), count);
  }
  await open('candidate'); await expectPic("PIC Harmas", id(2)); pass('Calon vendor oleh Super Admin memilih satu akun Sourcing aktif, bukan akun pembuat');
  await pic('PIC Harmas').selectOption(id(3)); await page.evaluate(() => window.vendorPicTest.refresh()); await expectPic("PIC Harmas", id(3)); pass('Pilihan manual bertahan ketika data akun berubah menjadi beberapa staf Sourcing');
  await open('candidate'); await pic('PIC Harmas').selectOption(''); await page.evaluate(() => window.vendorPicTest.refresh()); await expectPic("PIC Harmas", ''); pass('Pilihan Belum ditugaskan tidak ditimpa oleh refresh opsi');
  await page.getByRole('button', { name: 'Batal', exact: true }).click(); await page.getByRole('button', { name: 'Buka form', exact: true }).click(); await expectPic("PIC Harmas", '');
  await open('candidate'); await pic('PIC Harmas').selectOption(''); await page.getByRole('button', { name: 'Batal', exact: true }).click(); await page.getByRole('button', { name: 'Buka form', exact: true }).click(); await expectPic("PIC Harmas", id(2)); pass('Form baru yang dibuka ulang memakai default baru tanpa membawa pilihan form sebelumnya');
  await open('candidate-edit'); await expectPic("PIC Harmas", id(3));
  await open('candidate-edit-empty'); await expectPic("PIC Harmas", ''); pass('Edit profil mempertahankan PIC tersimpan dan nilai kosong pada data lama');
  await open('sample-fixed'); await expectPic("PIC HARMAS", id(3)); pass('Sampel mendahulukan PIC calon vendor meskipun berbeda dari staf Sourcing tunggal');
  await open('sample'); await pic('Vendor *').selectOption(id(11)); await expectPic("PIC HARMAS", id(2)); await pic('Vendor *').selectOption(id(12)); await expectPic("PIC HARMAS", id(3)); pass('Pergantian vendor pada sampel global memperbarui PIC sesuai vendor yang dipilih');
  await pic('PIC HARMAS').selectOption(id(1)); await page.evaluate(() => window.vendorPicTest.refresh()); await expectPic("PIC HARMAS", id(1)); pass('PIC sampel yang dipilih manual bertahan saat opsi dimuat ulang');
  await open('sample-edit'); await expectPic("PIC HARMAS", id(2)); await open('sample-edit-empty'); await expectPic("PIC HARMAS", ''); pass('Edit sampel tidak mengganti PIC tersimpan atau mengisi PIC kosong secara diam-diam');
  await open('followup-fixed'); await expectPic("PIC internal *", id(3));
  await open('followup'); await page.locator('select[name="candidate_id"]').selectOption(id(11)); await expectPic("PIC internal *", id(2)); await page.locator('select[name="candidate_id"]').selectOption(id(12)); await expectPic("PIC internal *", id(3)); pass('Follow-up detail dan global mengikuti PIC vendor, termasuk saat vendor diganti');
  await open('status-empty'); await expectPic("PIC HARMAS", id(3)); await open('status-existing'); await expectPic("PIC HARMAS", id(2)); pass('Penugasan sampel mengisi PIC dari vendor hanya bila belum ada PIC sampel');
  await open('multi'); await expectPic("PIC Harmas", ''); await open('multi-actor'); await expectPic("PIC Harmas", id(2)); pass('Beberapa staf Sourcing: administrator memilih manual, staf Sourcing memakai akun sendiri');
  await open('pagination'); await expectPic("PIC Harmas", ''); assert.deepEqual(queries.filter(q => q.scenario === 'pagination').map(q => q.from), [0, 500]); pass('Pagination 501 akun membaca staf Sourcing pada halaman kedua dan menolak default ambigu');
  await open('candidate'); await page.getByPlaceholder('Nama usaha / perorangan').fill('Calon vendor fixture baru');
  await page.locator('select').filter({ has: page.getByRole('option', { name: 'Jahit fixture', exact: true }) }).selectOption(id(20));
  await page.getByRole('button', { name: 'Tambah Calon Vendor', exact: true }).click(); await page.waitForFunction(() => document.querySelector('output[aria-label="Tersimpan"]')?.textContent === 'true');
  const candidateWrite = writes.find(w => w.scenario === 'candidate' && w.method === 'POST' && w.path.endsWith('/vendor_candidates'));
  assert.equal(candidateWrite.payload[0].internal_pic_id, id(2)); assert.equal(candidateWrite.payload[0].created_by, id(1)); pass('Payload kandidat memisahkan PIC Resources dari identitas Super Admin pembuat');
  await open('sample-fixed'); await pic('Brief / spesifikasi *').fill('Brief fixture untuk sampel baru'); await page.getByRole('button', { name: 'Simpan Sampel', exact: true }).click(); await page.waitForFunction(() => document.querySelector('output[aria-label="Tersimpan"]')?.textContent === 'true');
  const sampleWrite = writes.find(w => w.scenario === 'sample-fixed' && w.path.endsWith('/vendor_samples')); assert.equal(sampleWrite.payload.internal_pic_id, id(3)); pass('Payload sampel baru menyimpan PIC yang diwarisi dari calon vendor');
  assert.deepEqual(errors, []); assert.deepEqual(external, []); assert.ok(writes.every(w => w.path.startsWith('/rest/v1/'))); pass('Tidak ada error browser atau koneksi eksternal; semua penulisan hanya API sintetis yang dicegat');
} catch (error) { results.push({ check: error.message, pass: false }); throw error; }
finally {
  await browser?.close(); await server?.close();
  fs.writeFileSync(evidence + '/BROWSER_RESULTS.json', JSON.stringify({ checked_at: new Date().toISOString(), target: 'loopback-only actual components with synthetic intercepted APIs', production_accessed: false, database_accessed: false, credentials_used: false, browser_errors: errors, external_requests: external, results }, null, 2) + '\n');
}
console.log(`RESULT | ${results.length}/${results.length}`);
