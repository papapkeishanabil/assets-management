// Public GETs only. Does not read credentials, .env or either database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { OFISSIO_SKU_CORRECTIONS } from '../src/lib/vendor-product-code.js';
const target = OFISSIO_SKU_CORRECTIONS[0];
const endpoints = {
  catalog: 'https://ofissio.com/api/catalog/search?q=KK-013',
  woo: 'https://woo.ofissio.com/wp-json/wc/store/v1/products/728'
};
const get = async url => {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200);
  return response.json();
};
const [catalog, woo] = await Promise.all([get(endpoints.catalog), get(endpoints.woo)]);
assert.equal(catalog.ok, true);
const product = catalog.result.products.find(item => item.id === target.productId);
assert.ok(product);
assert.equal(woo.id, 728);
assert.equal(woo.name, target.productName);
assert.equal(woo.slug, target.slug);
assert.equal(product.name, woo.name);
assert.equal(product.sku, woo.sku);
assert.ok([target.sourceSku, target.sku].includes(woo.sku), 'Unexpected SKU: review before any correction');
const evidence = {
  checked_at: new Date().toISOString(), endpoints,
  product: { id: woo.id, catalog_id: product.id, name: product.name, slug: woo.slug, sku: woo.sku },
  confirmed_sku: target.sku, source_correction_pending: woo.sku !== target.sku,
  credentials_used: false, database_accessed: false, production_writes: false
};
fs.mkdirSync('docs/vendor-management/product-code-evidence', { recursive: true });
fs.writeFileSync('docs/vendor-management/product-code-evidence/PUBLIC_SOURCE_PROBE.json', JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify(evidence));
