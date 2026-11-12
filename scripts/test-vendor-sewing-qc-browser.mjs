// Actual components; all API traffic intercepted. Never reads .env or real data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_PACKAGE_PATH || 'C:/Users/user/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs').href);
const origin = 'http://127.0.0.1:7040', api = 'http://127.0.0.1:54329';
const id = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const names = ['Kesesuaian Spek','Ukuran/Gramasi','Hasil Pengerjaan','Bahan/Warna','Finishing','Fungsi/Ketahanan'];
const parameters = names.map((name, index) => ({ id: id(index + 1), parameter_name: name, display_order: index + 1, weight: 1, is_active: true, category_id: null }));
const sql = fs.readFileSync('supabase/migrations/202611120002_vendor_sewing_qc_rubric.sql', 'utf8');
const guides = [...sql.matchAll(/\('(10000000-1200-4000-8000-\d{12})'::uuid,'([^']*)','([^']*)','([^']*)'\)/g)].map(match => ({ id: match[1], parameter_id: parameters.find(p => p.parameter_name === match[2]).id, category_id: id(20), material_source: 'HARMAS', parameter_name: match[3], guidance: match[4], is_active: true }));
assert.equal(guides.length, 6);
const options = { parameters, parameterGuides: guides, categories: [{ id: id(20), name: 'Jahit' }, { id: id(21), name: 'Bordir' }], employees: [], users: [], candidates: [] };
const sample = { id: id(30), candidate_id: id(31), category_id: id(20), sample_code: 'S-FIXTURE', sample_type: 'JAHIT_PRODUK', material_source: 'HARMAS', product_code: 'KS-003', brief: 'Brief kemeja fixture', quantity: 1, unit: 'pcs', qc_count: 0, status: 'SEDANG_QC' };
const historical = { id: id(40), sample_id: sample.id, run_no: 1, qc_code: 'QC-FIXTURE', inspector_name: 'Pemeriksa fixture', inspected_at: '2026-11-12T08:00:00Z', parameter_scores: Object.fromEntries(parameters.map(p => [p.id, 4])), pass_mark: 4, avg_score: 4, decision: 'LULUS', photos: [], parameter_snapshot: parameters.map(p => ({ id: p.id, name: p.parameter_name, weight: p.weight })), updated_at: '2026-11-12T08:00:00Z' };
const results = [], errors = [], blocked = [], writes = [];
const pass = check => { results.push({ check, pass: true }); console.log('PASS | ' + check); };
const dir = 'docs/vendor-management/sewing-qc-evidence'; fs.mkdirSync(dir, { recursive: true });
let server, browser, page, fixture, context;
async function open(input = {}, viewport = { width: 1280, height: 900 }) {
  fixture = structuredClone({ sample, options, mode: 'qc', editing: null, ...input });
  if (context) await context.close();
  context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  await context.addInitScript(data => { window.sewingFixture = data; }, fixture);
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) { blocked.push(url.hostname); return route.abort(); }
    if (url.origin !== api) return route.continue();
    if (!['GET','HEAD','OPTIONS'].includes(request.method())) {
      writes.push({ path: url.pathname, method: request.method(), payload: request.postDataJSON() });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(url.pathname.includes('/rpc/') ? id(40) : []) });
    }
    const body = url.pathname.endsWith('/vendor_sample_monitor') ? fixture.sample : url.pathname.endsWith('/vendor_sample_qc_runs') ? [fixture.editing] : [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/scripts/fixtures/vendor-sewing-qc-browser.html', { waitUntil: 'networkidle' });
  await page.getByRole('dialog').waitFor();
}
async function fill() {
  await page.getByLabel('Nama pemeriksa QC *', { exact: true }).fill('Pemeriksa fixture');
  await page.getByLabel('Batas nilai lulus (1–5) *', { exact: true }).fill('4');
  for (const guide of guides) await page.getByLabel(guide.parameter_name + ' (bobot 1)', { exact: true }).fill('4');
  await page.getByLabel('Hasil pemeriksaan *', { exact: true }).selectOption('LULUS');
}
try {
  const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmas-sewing-qc-env-'));
  server = await createServer({ configFile: false, envDir, plugins: [react()], define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(api), 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_loopback_fixture') }, server: { host: '127.0.0.1', port: 7040, strictPort: true }, clearScreen: false });
  await server.listen(); browser = await chromium.launch({ headless: true });
  await open();
  for (const guide of guides) { assert.equal(await page.getByLabel(guide.parameter_name + ' (bobot 1)', { exact: true }).count(), 1); assert.equal(await page.getByText(guide.guidance, { exact: true }).count(), 1); }
  assert.equal(await page.getByLabel('Ukuran/Gramasi (bobot 1)', { exact: true }).count(), 0);
  assert.equal(await page.getByLabel('Bahan/Warna (bobot 1)', { exact: true }).count(), 0);
  pass('Six sewing-specific labels and guidance replace generic material and grammage labels');
  await fill(); assert.equal(await page.getByText('Pratinjau nilai: 4.00 / 5', { exact: true }).count(), 1);
  await page.getByRole('button', { name: 'Simpan Hasil QC', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('output')?.textContent === 'true');
  const request = writes.at(-1); assert.equal(request.path, '/rest/v1/rpc/vendor_record_sample_qc');
  assert.deepEqual(request.payload.p_payload.parameter_scores, historical.parameter_scores);
  assert.ok(!('parameter_snapshot' in request.payload.p_payload));
  assert.deepEqual(request.payload.p_payload.expected_rubric, guides.map(g => ({ id: g.parameter_id, name: g.parameter_name, weight: 1, guidance: g.guidance })));
  pass('Actual QC form saves original parameter IDs and scores; contextual snapshot remains server-authoritative');
  await open(); await fill(); await page.getByLabel('Kualitas Jahitan (bobot 1)', { exact: true }).fill('1');
  const count = writes.length; await page.getByRole('button', { name: 'Simpan Hasil QC', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Nilai di bawah batas lulus' }).waitFor(); assert.equal(writes.length, count);
  pass('Below-threshold Lulus is blocked before API submission');
  for (const change of [{ material_source: 'VENDOR' }, { category_id: id(21) }]) {
    await open({ sample: { ...sample, ...change } });
    assert.equal(await page.getByLabel('Bahan/Warna (bobot 1)', { exact: true }).count(), 1);
    assert.equal(await page.getByLabel('Ukuran/Gramasi (bobot 1)', { exact: true }).count(), 1);
  }
  pass('Vendor-supplied material and other vendor categories retain their general rubric');
  await open({ editing: historical });
  assert.equal(await page.getByLabel('Bahan/Warna (bobot 1)', { exact: true }).inputValue(), '4');
  assert.equal(await page.getByLabel('Ukuran/Gramasi (bobot 1)', { exact: true }).count(), 1);
  pass('Correcting historical QC keeps the original generic labels and saved scores');
  const contextual = { ...historical, parameter_snapshot: guides.map(g => ({ id: g.parameter_id, name: g.parameter_name, weight: 1, guidance: g.guidance })) };
  const changedOptions = structuredClone(options); changedOptions.parameterGuides[3].parameter_name = 'Label baru setelah QC';
  await open({ editing: contextual, options: changedOptions });
  assert.equal(await page.getByLabel('Penanganan Bahan HARMAS (bobot 1)', { exact: true }).count(), 1);
  pass('Contextual QC correction keeps the stored names despite later master changes');
  await open({ mode: 'detail', editing: contextual, options: changedOptions, sample: { ...sample, status: 'SELESAI', qc_count: 1 } });
  await page.getByRole('heading', { name: 'Putaran QC (1)', exact: true }).waitFor();
  assert.equal(await page.getByText(guides[3].guidance, { exact: true }).count(), 1);
  assert.equal(await page.getByText(/Penanganan Bahan HARMAS:/).count(), 1);
  pass('Saved sample detail displays the original contextual rubric and guidance');
  await open({ mode: 'masters' });
  await page.getByRole('button', { name: 'Edit panduan Penanganan Bahan HARMAS', exact: true }).click();
  await page.getByLabel('Petunjuk pemeriksaan *', { exact: true }).fill('Panduan admin lokal yang telah disesuaikan.');
  await page.getByRole('button', { name: 'Simpan Panduan', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('output')?.textContent === 'true');
  const master = writes.at(-1); assert.equal(master.path, '/rest/v1/vendor_qc_parameter_guides');
  assert.deepEqual(Object.keys(master.payload).sort(), ['guidance','is_active','parameter_name']);
  pass('Administrator can edit guidance without changing category source parameter IDs or weights');
  await open({}, { width: 390, height: 844 });
  assert.ok(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await page.screenshot({ path: dir + '/QC_JAHIT_MOBILE.png', fullPage: true });
  await open(); await page.screenshot({ path: dir + '/QC_JAHIT_DESKTOP.png', fullPage: true });
  pass('QC form fits mobile viewport and desktop with readable contextual guidance');
  assert.deepEqual(errors, []); assert.ok(!blocked.some(host => host.includes('supabase') || host.includes('vercel')));
  pass('Zero browser errors and zero production API connections');
} finally {
  await browser?.close(); await server?.close();
  fs.writeFileSync(dir + '/BROWSER_RESULTS.json', JSON.stringify({ checked_at: new Date().toISOString(), target: 'actual components, loopback synthetic APIs only', production_accessed: false, browser_errors: errors, external_hosts_blocked: [...new Set(blocked)], results }, null, 2) + '\n');
}
console.log(`RESULT | ${results.length}/${results.length}`);
