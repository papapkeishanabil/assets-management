// No .env or credentials: synthetic browser requests are intercepted before IO.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { displayProductCode, legacyProductCodesForSearch, OFISSIO_SKU_CORRECTIONS } from '../src/lib/vendor-product-code.js';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_PACKAGE_PATH || 'C:/Users/user/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs').href);
const api = 'http://127.0.0.1:54329', origin = 'http://127.0.0.1:7042';
const correction = OFISSIO_SKU_CORRECTIONS[0], old = correction.sourceSku;
const uuid = n => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sample = { id: uuid(1), sample_code: 'S-FIXTURE', candidate_id: uuid(2), business_name: 'Vendor fixture', sample_type: 'JAHIT_PRODUK', product_code: old, brief: 'Brief fixture kemeja', material_source: 'HARMAS', quantity: 1, unit: 'pcs', cost: null, status: 'BRIEF_DIBUAT', qc_count: 0, updated_at: '2026-11-13T03:00:00Z' };
const product = { id: correction.productId, sku: old, model_code: 'KK-013', name: correction.productName, material: 'Twil Katun', image_url: origin + '/test-fixtures/vendor-ofissio/ks-003.webp' };
const reference = { product_id: product.id, product_code: old, product_name: product.name, material: product.material, captured_at: '2026-11-13T02:35:00Z', image_path: 'fixture/photo.webp', product_url: 'https://ofissio.com/product/kemeja-kerja-kk-013' };
const options = { users: [], candidates: [{ id: sample.candidate_id, candidate_code: 'VR-FIXTURE', business_name: sample.business_name }], categories: [], employees: [], parameters: [] };
const evidence = 'docs/vendor-management/product-model-evidence';
fs.mkdirSync(evidence, { recursive: true });
const results = [], errors = [], external = [], blockedFonts = [], requests = [];
const pass = check => { results.push({ check, pass: true }); console.log('PASS | ' + check); };
let server, browser, context, page;
const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmas-sku-env-'));
async function open(mode, sku = old, mobile = false, productPatch = {}) {
  if (context) await context.close();
  context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, serviceWorkers: 'block' });
  await context.addInitScript(fixture => { window.skuFixture = fixture; }, { mode, sample, reference, options });
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) {
      blockedFonts.push(url.hostname);
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    }
    if (url.origin !== api) { external.push(url.hostname); return route.abort(); }
    const payload = req.method() !== 'GET' && req.method() !== 'OPTIONS' ? req.postDataJSON() : null;
    requests.push({ method: req.method(), path: url.pathname, search: url.search, payload });
    const json = (body, headers = {}) => route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body) });
    if (url.pathname === '/functions/v1/vendor-ofissio-catalog') {
      const selected = { ...product, sku, ...productPatch };
      if (payload.action === 'create_sample' && !selected.model_code && selected.sku.startsWith('OFS-')) return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Kode model belum tersedia dari katalog Ofissio.' }) });
      return json(payload.action === 'search' ? { products: [selected] } : { sample: { id: sample.id } });
    }
    if (url.pathname.startsWith('/storage/v1/object/sign/')) return json({ signedURL: '/fixture-image' });
    if (url.pathname === '/storage/v1/fixture-image') return route.fulfill({ status: 200, contentType: 'image/webp', body: fs.readFileSync('test-fixtures/vendor-ofissio/ks-003.webp') });
    if (url.pathname === '/rest/v1/vendor_sample_monitor') return json(mode === 'search' ? [sample] : sample, { 'content-range': '0-0/1' });
    if (url.pathname === '/rest/v1/vendor_sample_product_references') return json(reference);
    if (url.pathname === '/rest/v1/vendor_samples') return json([sample]);
    if (req.method() === 'GET') return json([]);
    throw Error('Unexpected fixture request: ' + req.method() + ' ' + url.pathname);
  });
  page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/scripts/fixtures/vendor-product-code-browser.html', { waitUntil: 'networkidle' });
}
async function selectAndSave(expected = 'KK-013', selectedName = product.name) {
  await page.getByLabel('Sumber produk acuan', { exact: true }).selectOption('OFISSIO');
  await page.getByLabel('Cari produk', { exact: true }).fill(expected);
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await page.getByRole('button', { name: 'Pilih ' + selectedName, exact: true }).click();
  assert.equal(await page.getByLabel('Kode produk', { exact: true }).inputValue(), expected);
  assert.equal(await page.getByLabel('Kode produk', { exact: true }).isDisabled(), true);
  assert.ok(!(await page.locator('main').innerText()).includes(old));
  await page.getByLabel('Brief / spesifikasi *', { exact: true }).fill('Brief fixture tanpa mengubah SKU sumber');
  await page.getByRole('button', { name: 'Simpan Sampel', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('output')?.textContent === 'true');
  return requests.filter(r => r.path === '/functions/v1/vendor-ofissio-catalog' && r.payload?.action === 'create_sample').at(-1).payload;
}
try {
  assert.equal(displayProductCode(old), 'KK-013');
  for (const code of ['KK-013', 'KS-003', 'KK-013-XL', 'PRODUK HARMAS']) assert.equal(displayProductCode(code), code);
  assert.equal(displayProductCode('OFS-00000000-0000-4000-8000-000000000000'), 'Kode model belum tersedia');
  assert.equal(displayProductCode('OFS-00000000-0000-4000-8000-000000000000', 'FUTURE-001'), 'FUTURE-001');
  assert.equal(displayProductCode(null), '');
  assert.deepEqual(legacyProductCodesForSearch(' kk-013 '), [old]);
  assert.deepEqual(legacyProductCodesForSearch('KS-003'), []);
  assert.deepEqual(legacyProductCodesForSearch(''), []);
  pass('Authoritative model and verified historical alias display correctly; normal/variant/manual codes remain intact and unknown technical IDs stay hidden');
  server = await createServer({ configFile: false, envDir, plugins: [react()], define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(api), 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_loopback_fixture') }, server: { host: '127.0.0.1', port: 7042, strictPort: true }, clearScreen: false });
  await server.listen(); browser = await chromium.launch({ headless: true });
  await open('detail');
  await page.getByRole('heading', { name: product.name, exact: true }).waitFor();
  assert.equal(await page.getByText('KK-013 · Twil Katun', { exact: true }).count(), 1);
  assert.ok(!(await page.locator('main').innerText()).includes(old));
  assert.equal(requests.filter(r => !['GET', 'OPTIONS'].includes(r.method) && !r.path.startsWith('/storage/v1/object/sign/')).length, 0);
  await page.screenshot({ path: evidence + '/DETAIL_DESKTOP.png' });
  pass('Existing snapshot and sample summary both show KK-013 without database writes');
  await open('detail', old, true);
  await page.getByText('KK-013 · Twil Katun', { exact: true }).waitFor();
  assert.equal(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  await page.screenshot({ path: evidence + '/DETAIL_MOBILE.png' });
  pass('Existing reference remains readable on mobile without horizontal overflow');
  await open('create'); const legacyRequest = await selectAndSave();
  assert.equal(legacyRequest.sku, old); assert.equal(legacyRequest.product_id, product.id);
  assert.ok(!('product_code' in legacyRequest.sample));
  pass('Picker, selection and form show KK-013; create retains exact upstream SKU for backend lookup and immutable capture');
  await open('create', 'KK-013'); const correctedRequest = await selectAndSave();
  assert.equal(correctedRequest.sku, 'KK-013'); assert.equal(correctedRequest.product_id, product.id);
  pass('Legacy business SKU catalog remains compatible alongside a separate model code');
  const futureSku = 'OFS-33333333-3333-4333-8333-333333333333';
  await open('create', futureSku, false, { id: 'wc-1900', model_code: 'FUTURE-001', name: 'Produk baru fixture' });
  const futureRequest = await selectAndSave('FUTURE-001', 'Produk baru fixture');
  assert.equal(futureRequest.sku, futureSku); assert.equal(futureRequest.product_id, 'wc-1900');
  assert.ok(!('model_code' in futureRequest) && !('model_code' in futureRequest.sample));
  pass('Future product outside the historical alias list displays its API model while submitting only exact source identity');
  await open('create', futureSku, false, { model_code: null });
  await page.getByLabel('Sumber produk acuan', { exact: true }).selectOption('OFISSIO');
  await page.getByLabel('Cari produk', { exact: true }).fill('KK-013');
  await page.getByRole('button', { name: 'Cari', exact: true }).click();
  await page.getByRole('button', { name: 'Pilih ' + product.name, exact: true }).click();
  assert.equal(await page.getByLabel('Kode produk', { exact: true }).inputValue(), 'Kode model belum tersedia');
  await page.getByLabel('Brief / spesifikasi *', { exact: true }).fill('Brief fixture metadata belum tersedia');
  await page.getByRole('button', { name: 'Simpan Sampel', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Kode model belum tersedia' }).waitFor();
  assert.equal(await page.getByLabel('Tersimpan', { exact: true }).innerText(), 'false');
  pass('Missing upstream model metadata produces a clear error without claiming the sample was saved');
  await open('edit');
  assert.equal(await page.getByLabel('Kode produk', { exact: true }).inputValue(), 'KK-013');
  assert.equal(await page.getByLabel('Kode produk', { exact: true }).isDisabled(), true);
  await page.getByLabel('Catatan', { exact: true }).fill('Catatan fixture');
  await page.getByRole('button', { name: 'Simpan Sampel', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('output')?.textContent === 'true');
  const update = requests.filter(r => r.method === 'PATCH').at(-1);
  assert.equal(update.path, '/rest/v1/vendor_samples'); assert.equal(update.payload.product_code, old);
  assert.ok(update.search.includes('updated_at='));
  pass('Editing notes preserves the locked original SKU and optimistic concurrency guard');
  await open('search'); await page.getByRole('button', { name: 'Cari sampel KK-013' }).click();
  await page.getByText('KK-013', { exact: true }).waitFor();
  const query = new URLSearchParams(requests.filter(r => r.path === '/rest/v1/vendor_sample_monitor').at(-1).search);
  assert.ok(query.get('or').includes('product_code.eq.' + old));
  assert.ok(query.get('or').includes('product_code.ilike.%KK-013%'));
  assert.equal(query.get('candidate_archived_at'), 'is.null');
  pass('Searching displayed KK-013 finds old and canonical stored codes while preserving the archive filter');
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  assert.ok(requests.filter(r => !['GET', 'OPTIONS'].includes(r.method)).every(r => ['/functions/v1/vendor-ofissio-catalog', '/rest/v1/vendor_samples'].includes(r.path) || r.path.startsWith('/storage/v1/object/sign/')));
  pass('No browser exceptions or external traffic; every fixture write was intercepted on loopback');
  fs.writeFileSync(evidence + '/LOCAL_RESULTS.json', JSON.stringify({ checked_at: new Date().toISOString(), results, browser_errors: errors, unexpected_external_requests: external, intercepted_font_requests: blockedFonts.length, production_accessed: false, credentials_used: false, api_requests_intercepted: requests.length }, null, 2) + '\n');
} finally {
  if (context) await context.close();
  if (browser) await browser.close();
  if (server) await server.close();
  fs.rmSync(envDir, { recursive: true, force: true });
}
