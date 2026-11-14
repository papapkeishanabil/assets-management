// Synthetic identities, storage, RPC and upstream responses only. No real IO.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createOfissioCatalogHandler, normalizeOfissioProduct } from '../supabase/functions/vendor-ofissio-catalog/handler.js';
const id = n => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const technical = 'OFS-00000000-0000-4000-8000-000000000000';
const base = { id: 'wc-999', sku: technical, modelCode: 'MODEL-NEW', name: 'Unknown future product', slug: 'future-product', material: 'Cotton', mainImage: 'https://woo.ofissio.com/wp-content/uploads/2026/11/fixture.webp' };
const image = fs.readFileSync('test-fixtures/vendor-ofissio/ks-003.webp');
const sample = { candidate_id: id(3), sample_type: 'JAHIT_PRODUK', brief: 'Fixture model product brief', material_source: 'HARMAS', quantity: 1, unit: 'pcs' };
const payload = { action: 'create_sample', product_id: base.id, sku: base.sku, sample, request_id: id(4) };
const results = [];
const pass = check => { results.push({ check, pass: true }); console.log('PASS | ' + check); };
function fixture({ products = [base], role = 'sourcing', active = true, permission = true } = {}) {
  const trace = { upstream: [], uploads: 0, rpc: [], previous: null, saved: null };
  function from(table) {
    const builder = { select() { return this; }, eq() { return this; }, single() { return this.finish(); }, maybeSingle() { return this.finish(); },
      async finish() {
        const data = table === 'user_profiles' ? { id: id(1), role_id: id(2), account_status: active ? 'ACTIVE' : 'PENDING' }
          : table === 'roles' ? { role_name: role }
          : table === 'role_permissions' ? { can_access: permission }
          : table === 'vendor_candidates' ? { id: id(3), archived_at: null }
          : table === 'vendor_sample_product_references' ? trace.previous
          : table === 'vendor_samples' ? trace.saved : null;
        return { data, error: null };
      }
    }; return builder;
  }
  const client = { auth: { async getUser() { return { data: { user: { id: id(1) } }, error: null }; } }, from,
    storage: { from() { return { async upload() { trace.uploads++; return { error: null }; } }; } },
    async rpc(name, args) {
      trace.rpc.push({ name, args });
      assert.ok(['vendor_create_ofissio_sample', 'vendor_create_assigned_ofissio_sample'].includes(name));
      trace.saved = { id: args.p_request_id, product_code: args.p_reference.model_code || args.p_reference.sku };
      trace.previous = { sample_id: args.p_request_id, captured_by: id(1), request_payload: { sample: args.p_sample, product_id: args.p_reference.id, sku: args.p_reference.sku } };
      return { data: trace.saved, error: null };
    }
  };
  const handler = createOfissioCatalogHandler({ createClient: () => client, env: key => ({ SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_ANON_KEY: 'fixture', SUPABASE_SERVICE_ROLE_KEY: 'fixture-service' })[key], log() {},
    fetchImpl: async url => {
      trace.upstream.push(url);
      if (url.startsWith('https://ofissio.com/api/catalog/search?q=')) return Response.json({ ok: true, result: { products } });
      assert.equal(url, base.mainImage);
      return new Response(image, { headers: { 'Content-Type': 'image/webp' } });
    }
  });
  return { trace, call: async body => {
    const response = await handler(new Request('http://127.0.0.1/catalog', { method: 'POST', headers: { Authorization: 'Bearer fixture-session', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    return { status: response.status, data: await response.json() };
  } };
}
assert.equal(normalizeOfissioProduct(base).model_code, 'MODEL-NEW');
assert.equal(normalizeOfissioProduct(base).sku, technical);
assert.equal(normalizeOfissioProduct({ ...base, modelCode: undefined }).model_code, null);
for (const modelCode of [42, {}, 'X'.repeat(81), 'javascript:bad', 'A/B']) assert.equal(normalizeOfissioProduct({ ...base, modelCode }), null);
pass('Authoritative optional modelCode is validated independently from immutable source SKU');
{
  const f = fixture(); const search = await f.call({ action: 'search', query: 'MODEL-NEW' });
  assert.equal(search.status, 200); assert.equal(search.data.products[0].model_code, 'MODEL-NEW'); assert.equal(search.data.products[0].sku, technical);
  const saved = await f.call(payload); assert.equal(saved.status, 200); assert.equal(saved.data.sample.product_code, 'MODEL-NEW');
  const reference = f.trace.rpc[0].args.p_reference;
  assert.equal(reference.model_code, 'MODEL-NEW'); assert.equal(reference.sku, technical); assert.equal(reference.id, base.id);
  assert.equal(new URL(f.trace.upstream[1]).searchParams.get('q'), technical);
  pass('Search exports model separately; creation resolves exact ID/source SKU and passes only server model to RPC');
  const count = f.trace.upstream.length;
  assert.equal((await f.call(payload)).status, 200); assert.equal(f.trace.upstream.length, count); assert.equal(f.trace.rpc.length, 1);
  assert.equal((await f.call({ ...payload, sample: { ...sample, quantity: 2 } })).status, 409);
  pass('Retry retains raw SKU identity and original captured result without recataloging');
}
{
  const f = fixture({ products: [{ ...base, modelCode: undefined }] });
  assert.equal((await f.call(payload)).status, 409); assert.equal(f.trace.uploads, 0); assert.equal(f.trace.rpc.length, 0);
  pass('Technical product without model metadata stops before photo upload or database write');
}
{
  const f = fixture({ products: [{ ...base, sku: 'KS-003', modelCode: undefined }] });
  assert.equal((await f.call({ ...payload, sku: 'KS-003' })).status, 200); assert.ok(!('model_code' in f.trace.rpc[0].args.p_reference));
  pass('Legacy catalog with a business SKU remains compatible without model metadata');
}
{
  const second = { ...base, id: 'wc-1000', sku: 'OFS-11111111-1111-4111-8111-111111111111', modelCode: 'MODEL-NEW' };
  const f = fixture({ products: [base, second] });
  assert.equal((await f.call({ ...payload, product_id: second.id, sku: second.sku })).status, 200);
  assert.equal(f.trace.rpc[0].args.p_reference.id, second.id); assert.equal(f.trace.rpc[0].args.p_reference.sku, second.sku);
  const wrong = fixture({ products: [base, second] });
  assert.equal((await wrong.call({ ...payload, product_id: second.id })).status, 409);
  pass('Duplicate model codes never replace exact product ID and raw SKU matching');
}
for (const body of [{ ...payload, model_code: 'FORGED' }, { ...payload, sample: { ...sample, model_code: 'FORGED' } }]) {
  const f = fixture(); assert.equal((await f.call(body)).status, 400); assert.equal(f.trace.rpc.length, 0);
}
pass('Browser cannot supply or forge model metadata in either request object');
for (const [options, expected] of [[{ role: 'direksi' }, 403], [{ role: 'finance' }, 403], [{ active: false }, 403], [{ permission: false }, 403]]) {
  const f = fixture(options); assert.equal((await f.call(payload)).status, expected); assert.equal(f.trace.uploads, 0);
}
pass('Read-only/other roles, inactive profiles and disabled module cannot create samples');

const assigned={...sample,assigned_at:new Date(Date.now()-60000).toISOString(),target_date:new Date(Date.now()+7*3600000).toISOString().slice(0,10),internal_pic_id:id(1),received_at:null};
{
 const f=fixture();const body={...payload,action:'assign_sample',sample:assigned};
 assert.equal((await f.call(body)).status,200);
 assert.equal(f.trace.rpc[0].name,'vendor_create_assigned_ofissio_sample');assert.equal(f.trace.rpc[0].args.p_reference.sku,base.sku);assert.equal(f.trace.rpc[0].args.p_reference.model_code,base.modelCode);
 assert.equal((await f.call(body)).status,200);assert.equal(f.trace.rpc.length,1);
 pass('Assigned Ofissio action uses atomic wrapper, keeps raw SKU/model and reuses request');
}
for(const patch of [{internal_pic_id:null},{target_date:null},{assigned_at:null},{received_at:new Date().toISOString()}]){
 const f=fixture();assert.equal((await f.call({...payload,action:'assign_sample',sample:{...assigned,...patch}})).status,400);assert.equal(f.trace.uploads,0);assert.equal(f.trace.rpc.length,0);
}
pass('Incomplete assignment or premature receipt rejected before upload/RPC');
{
 const f=fixture();assert.equal((await f.call({...payload,action:'assign_sample',sample:{...assigned,status:'SELESAI'}})).status,400);assert.equal(f.trace.uploads,0);
 const denied=fixture({role:'direksi'});assert.equal((await denied.call({...payload,action:'assign_sample',sample:assigned})).status,403);assert.equal(denied.trace.uploads,0);
 pass('New action preserves status allowlist and writer role boundary');
}
fs.mkdirSync('docs/vendor-management/two-action-sample-evidence', { recursive: true });
fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/HANDLER_RESULTS.json', JSON.stringify({ checked_at: new Date().toISOString(), results, passed: results.length, network_accessed: false, credentials_used: false, production_accessed: false }, null, 2) + '\n');
