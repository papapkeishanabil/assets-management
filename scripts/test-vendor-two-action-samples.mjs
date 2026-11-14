// Real UI against synthetic loopback responses. Empty envDir, no production IO.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { getSampleAction, getSampleDue } from '../src/lib/vendor-sample-actions.js';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_PACKAGE_PATH || 'C:/Users/user/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs').href);
const origin = 'http://127.0.0.1:7044', api = 'http://127.0.0.1:54329';
const uuid = n => `60000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = { id: uuid(1), sample_code: 'S-UJI-001', candidate_id: uuid(2), internal_pic_id: uuid(3), business_name: 'Vendor uji lokal', category_id: uuid(4), sample_type: 'JAHIT_PRODUK', product_code: 'KS-003', brief: 'Sampel kemeja uji dengan bahan HARMAS', material_source: 'HARMAS', quantity: 1, unit: 'pcs', status: 'SEDANG_QC', qc_count: 0, assigned_at: '2026-11-01T02:00:00Z', target_date: '2026-11-05', received_at: '2026-11-12T02:00:00Z', updated_at: '2026-11-13T01:00:00Z' };
const options = { users: [{ id: uuid(3), full_name: 'PIC Sourcing Uji', role_name: 'sourcing', account_status: 'ACTIVE', role: { role_name: 'sourcing' } }], candidates: [{ id: uuid(2), candidate_code: 'VR-UJI', business_name: base.business_name, internal_pic_id: uuid(3) }], categories: [], employees: [], parameterGuides: [], parameters: [{ id: uuid(5), parameter_name: 'Kerapian jahitan', weight: 1, display_order: 1, is_active: true }] };
const evidence = 'docs/vendor-management/two-action-sample-evidence'; fs.mkdirSync(evidence, { recursive: true });
const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmas-sample-action-env-'));
const results = [], external = [], errors = [];
let browser, server, context, page, requests = [], current, runs = [];
const pass = check => { results.push({ check, pass: true }); console.log('PASS ' + check); };
const writes = () => requests.filter(r => r.method === 'PATCH' || r.path.startsWith('/rest/v1/rpc/'));
async function open(status = 'SEDANG_QC', patch = {}) {
  if (context) await context.close();
  current = { ...base, status, ...patch.sample };
  requests = []; runs = patch.runs || [];
  context = await browser.newContext({ viewport: patch.mobile ? { width: 390, height: 844 } : { width: 1280, height: 960 }, serviceWorkers: 'block' });
  await context.addInitScript(fixture => { window.sampleActionFixture = fixture; }, { ...patch, sample: current, options });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (url.origin !== api) { external.push(url.hostname); return route.abort(); }
    const payload = !['GET', 'OPTIONS'].includes(request.method()) ? request.postDataJSON() : null;
    requests.push({ method: request.method(), path: url.pathname, query: url.search, payload });
    const json = (data, headers = {}) => route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(data) });
    if (url.pathname === '/rest/v1/vendor_sample_monitor') return json(patch.mode === 'panel' ? [current] : current, { 'content-range': '0-0/1' });
    if (url.pathname === '/rest/v1/vendor_sample_product_references') return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    if (url.pathname === '/rest/v1/vendor_samples' && request.method() === 'PATCH') {
      if (patch.stale) return json([]);
      if (patch.delay) await new Promise(resolve => setTimeout(resolve, 200));
      current = { ...current, ...payload, updated_at: '2026-11-14T02:00:00Z' }; return json([current]);
    }
    if(url.pathname==='/functions/v1/vendor-ofissio-catalog'){
      const product={id:'wc-999',sku:'OFS-00000000-0000-4000-8000-000000000000',model_code:'KK-013',name:'Kemeja Uji KK-013',material:'Cotton',image_url:origin+'/test-fixtures/vendor-ofissio/ks-003.webp'};
      if(payload.action==='search')return json({products:[product]});
      assert.equal(payload.action,'assign_sample');return json({sample:{...current,status:'DITUGASKAN'}});
    }
    if (url.pathname === '/rest/v1/rpc/vendor_assign_sample') { current = { ...current, ...payload.p_payload, id: payload.p_sample_id || payload.p_request_id, status: 'DITUGASKAN' }; return json(current); }
    if (url.pathname === '/rest/v1/rpc/vendor_complete_sample') {
      if (patch.stale) return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'40001',message:'Sampel sudah berubah; muat ulang'})});
      if(patch.delay)await new Promise(resolve=>setTimeout(resolve,200));
      const result=payload.p_payload;current={...current,status:result.decision==='REVISI'?'PERLU_REVISI':'SELESAI',qc_count:current.qc_count+1,received_at:result.received_at};
      runs.push({...result,id:uuid(8),qc_code:'QC-UJI',run_no:runs.length+1,avg_score:5,parameter_snapshot:options.parameters.map(p=>({id:p.id,name:p.parameter_name,weight:1})),input_at:result.inspected_at,input_user:{full_name:'PIC Sourcing Uji'},revisions:[]});return json(uuid(8));
    }
    if(url.pathname==='/rest/v1/vendor_sample_qc_runs')return json(runs);
    if (url.pathname === '/rest/v1/vendor_candidates') return json(options.candidates);
    if (url.pathname === '/rest/v1/user_profiles') return json(options.users);
    if (url.pathname === '/rest/v1/vendor_qc_parameters') return json(options.parameters);
    if (request.method() === 'GET') return json([]);
    throw Error('Unexpected synthetic request: ' + request.method() + ' ' + url.pathname);
  });
  page = await context.newPage(); await page.clock.install({ time: new Date('2026-11-14T03:00:00Z') }); page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin + '/scripts/fixtures/vendor-two-action-browser.html', { waitUntil: 'networkidle' });
  if (patch.mode !== 'status' && patch.mode !== 'panel' && patch.mode !== 'assignment') await page.getByRole('region', { name: 'Tindakan berikutnya' }).waitFor();
}

try {
  const fixtureAuth = { name: 'synthetic-auth', enforce: 'pre', resolveId(source) { return /contexts\/AuthContext(?:\.jsx)?$/.test(source) ? '\0sample-auth' : /hooks\/useRolePermissions(?:\.js)?$/.test(source) ? '\0sample-permissions' : null; }, load(id) { return id === '\0sample-auth' ? "export const useAuth=()=>({role:{role_name:'sourcing'},profile:{id:window.sampleActionFixture.sample.internal_pic_id}});" : id === '\0sample-permissions' ? "export const useRolePermissions=()=>({loading:false,hasAccess:()=>true});" : null; } };
  server = await createServer({ configFile: false, envDir, cacheDir: path.join(envDir, 'vite-cache'), plugins: [fixtureAuth, react()], define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(api), 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_loopback_fixture') }, server: { host: '127.0.0.1', port: 7044, strictPort: true }, clearScreen: false });
  await server.listen(); browser = await chromium.launch({ headless: true });

  await open('BRIEF_DIBUAT',{mode:'assignment'});
  await page.getByRole('heading',{name:'Buat Penugasan Sampel',exact:true}).waitFor();
  assert.equal(await page.getByLabel('Tanggal diterima (WIB)',{exact:true}).count(),0);
  assert.equal(await page.getByLabel('Target selesai',{exact:true}).inputValue(),'2026-11-14');
  await page.getByLabel('Brief / spesifikasi *',{exact:true}).fill('Penugasan kemeja satu hari dengan bahan HARMAS');
  await page.getByRole('button',{name:'Buat Penugasan',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('output').textContent==='true');
  assert.equal(writes().length,1);assert.equal(writes()[0].path,'/rest/v1/rpc/vendor_assign_sample');
  assert.ok(writes()[0].payload.p_request_id);assert.equal(writes()[0].payload.p_payload.internal_pic_id,uuid(3));
  assert.ok(!('received_at' in writes()[0].payload.p_payload));
  pass('One assignment submit defaults today/PIC and atomically assigns without receipt');
  await open('BRIEF_DIBUAT',{mode:'assignment'});
  await page.getByLabel('Sumber produk acuan',{exact:true}).selectOption('OFISSIO');
  await page.getByLabel('Cari produk',{exact:true}).fill('KK-013');await page.getByRole('button',{name:'Cari',exact:true}).click();
  await page.getByRole('button',{name:'Pilih Kemeja Uji KK-013',exact:true}).click();assert.equal(await page.getByLabel('Kode produk',{exact:true}).inputValue(),'KK-013');
  await page.getByLabel('Brief / spesifikasi *',{exact:true}).fill('Penugasan Ofissio satu hari menggunakan bahan HARMAS');await page.getByRole('button',{name:'Buat Penugasan',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('output').textContent==='true');
  const ofissio=requests.find(r=>r.path==='/functions/v1/vendor-ofissio-catalog'&&r.payload.action==='assign_sample').payload;
  assert.equal(ofissio.product_id,'wc-999');assert.equal(ofissio.sku,'OFS-00000000-0000-4000-8000-000000000000');assert.ok(ofissio.sample.assigned_at&&ofissio.sample.target_date&&ofissio.sample.internal_pic_id);assert.ok(!('product_code' in ofissio.sample));
  pass('Ofissio picker shows model but submits raw identity through assigned action');
  async function resultForm(check=true){
    await page.getByLabel('Nama pemeriksa QC *',{exact:true}).fill('Pemeriksa Uji');
    await page.getByLabel(/Batas nilai lulus/).fill('4');
    await page.getByLabel('Kerapian jahitan (bobot 1)',{exact:true}).fill('5');
    await page.getByLabel('Hasil pemeriksaan *',{exact:true}).selectOption('LULUS');
    if(check)await page.getByLabel('Saya memastikan sampel sudah diterima dan diperiksa',{exact:true}).check();
  }
  await open('DITUGASKAN',{sample:{received_at:null}});
  await page.getByRole('button',{name:'Catat Hasil / QC',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Vendor Mulai Mengerjakan',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Mulai Pemeriksaan QC',exact:true}).count(),0);
  assert.equal(writes().length,0);await page.screenshot({path:evidence+'/TWO_ACTION_DETAIL.png'});
  await page.getByRole('button',{name:'Catat Hasil / QC',exact:true}).click();
  await resultForm(false);await page.getByRole('button',{name:'Simpan Hasil QC',exact:true}).click();assert.equal(writes().length,0);
  pass('No intermediate buttons; receipt/inspection confirmation is mandatory');
  await page.getByLabel('Saya memastikan sampel sudah diterima dan diperiksa',{exact:true}).check();
  await page.getByLabel('Saya memastikan sampel sudah diterima dan diperiksa',{exact:true}).evaluate(el=>el.blur()); await page.getByRole('dialog').last().evaluate(el=>{el.scrollTop=0;});
  await page.screenshot({path:evidence+'/COMBINED_RECEIPT_QC.png'});
  await page.getByRole('button',{name:'Simpan Hasil QC',exact:true}).click();await page.waitForFunction(()=>document.querySelector('output').textContent==='true');
  assert.equal(writes().length,1);assert.equal(writes()[0].path,'/rest/v1/rpc/vendor_complete_sample');
  assert.equal(writes()[0].payload.p_expected_updated_at,base.updated_at);
  assert.ok(writes()[0].payload.p_payload.received_at);assert.ok(!('edit_reason' in writes()[0].payload.p_payload));
  await page.getByRole('heading',{name:'Pengerjaan sampel sudah ditutup',exact:true}).waitFor();
  pass('One result submit saves receipt/QC together and refreshes final state');
  await open('SEDANG_QC',{sample:{received_at:'2026-11-12T02:00:00.123456Z'}});
  await page.getByRole('button',{name:'Catat Hasil / QC',exact:true}).click();await resultForm();
  assert.equal(await page.getByLabel('Waktu sampel diterima (WIB) *',{exact:true}).getAttribute('readonly'),'');
  await page.getByRole('button',{name:'Simpan Hasil QC',exact:true}).click();await page.waitForFunction(()=>document.querySelector('output').textContent==='true');
  assert.equal(writes()[0].payload.p_payload.received_at,'2026-11-12T02:00:00.123456Z');
  pass('Existing receipt keeps exact stored timestamp including subsecond precision');
  await open('DITUGASKAN',{sample:{received_at:null},delay:true});await page.getByRole('button',{name:'Catat Hasil / QC',exact:true}).click();await resultForm();
  await page.getByRole('dialog').last().locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await page.waitForFunction(()=>document.querySelector('output').textContent==='true');assert.equal(writes().length,1);
  pass('Double submit sends a single idempotent result request');
  await open('DITUGASKAN',{sample:{received_at:null},stale:true});await page.getByRole('button',{name:'Catat Hasil / QC',exact:true}).click();await resultForm();await page.getByRole('button',{name:'Simpan Hasil QC',exact:true}).click();await page.getByRole('alert').filter({hasText:'Sampel sudah berubah'}).waitFor();assert.equal(await page.locator('output').textContent(),'false');
  pass('Stale result reports error without claiming success');
  await open('PERLU_REVISI',{sample:{qc_count:1}});await page.getByRole('button',{name:'Catat Hasil Revisi',exact:true}).click();await resultForm();
  await page.getByLabel('Catatan pemeriksaan ulang',{exact:true}).fill('Perbaikan vendor telah diterima dan diperiksa ulang');
  await page.getByRole('button',{name:'Simpan Hasil QC',exact:true}).click();await page.waitForFunction(()=>document.querySelector('output').textContent==='true');
  assert.equal(writes().length,1);assert.ok(writes()[0].payload.p_payload.received_at>base.received_at);assert.ok(writes()[0].payload.p_payload.reinspection_note);
  pass('Reinspection records a new receipt and result in one action');
  await open('BRIEF_DIBUAT');await page.getByRole('button',{name:'Lengkapi Penugasan',exact:true}).click();await page.getByRole('button',{name:'Konfirmasi Penugasan',exact:true}).click();await page.waitForFunction(()=>document.querySelector('output').textContent==='true');assert.equal(writes()[0].payload.p_sample_id,base.id);
  pass('Legacy draft assignment is supported without creating another sample');
  await open('DITUGASKAN',{canWriteSamples:false});assert.equal(await page.getByRole('button',{name:'Catat Hasil / QC',exact:true}).count(),0);
  await open('DITUGASKAN',{readOnly:true});assert.equal(await page.getByRole('button',{name:'Catat Hasil / QC',exact:true}).count(),0);
  pass('Read-only or insufficient module permissions cannot offer combined writes');
  await open('DITUGASKAN',{mobile:true,theme:'dark',sample:{received_at:null}});await page.screenshot({path:evidence+'/TWO_ACTION_MOBILE_DARK.png'});assert.ok(await page.getByRole('region',{name:'Tindakan berikutnya'}).evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  pass('Two-action guidance fits mobile dark mode');
  await open('DITUGASKAN',{mode:'panel'});await page.getByRole('columnheader',{name:'Langkah berikutnya / PIC'}).waitFor();
  await page.getByLabel('Status sampel',{exact:true}).selectOption('BERJALAN');await page.waitForTimeout(200);
  assert.equal(new URLSearchParams(requests.filter(r=>r.path==='/rest/v1/vendor_sample_monitor').at(-1).query).get('status'),'in.(DITUGASKAN,DIKERJAKAN,SAMPEL_DITERIMA,SEDANG_QC)');
  assert.equal(await page.getByRole('option',{name:'Dikerjakan',exact:true}).count(),0);await page.screenshot({path:evidence+'/TWO_ACTION_LIST.png'});
  pass('List uses a combined running-work filter without hiding legacy rows');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);pass('No browser errors, credentials or non-loopback requests');
  fs.writeFileSync(evidence+'/BROWSER_RESULTS.json',JSON.stringify({checked_at:new Date().toISOString(),passed:results.length,results,browser_errors:errors,external_requests:external,production_accessed:false,credentials_used:false},null,2)+'\n');
}finally{if(context)await context.close();if(browser)await browser.close();if(server)await server.close();const actual=fs.realpathSync(envDir),root=fs.realpathSync(os.tmpdir());assert.equal(path.dirname(actual),root);assert.ok(path.basename(actual).startsWith('harmas-sample-action-env-'));fs.rmSync(actual,{recursive:true});}
