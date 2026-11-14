// Copied only into the isolated Ofissio source snapshot for contract verification.
import assert from 'node:assert/strict';
import { productServerService } from '../src/features/products/product.server-service';
import { searchCatalogProducts } from '../src/features/catalog-taxonomy/catalog-product-search.service';
import { getCommerceRuntimeConfig } from '../src/features/commerce/commerce.config';
import { getRepositoryProvider } from '../src/features/repositories/repository.config';
import { getGineeConfig } from '../src/features/integrations/ginee/ginee.config';

async function main() {
  assert.equal(getCommerceRuntimeConfig().productSource, 'mock');
  assert.equal(getRepositoryProvider(), 'mock');
  assert.equal(getGineeConfig().useLiveProvider, false);
  const original = productServerService.getPublishedProducts, originalFetch = globalThis.fetch;
  let fetches = 0;
  globalThis.fetch = (async () => { fetches++; throw Error('No external IO in contract test'); }) as typeof fetch;
  try {
    const base = (await original())[0]; assert.ok(base);
    const sourceSku = 'OFS-00000000-0000-4000-8000-000000000000';
    productServerService.getPublishedProducts = async () => [{ ...base, id: 'wc-728', name: 'Kemeja Kerja KK-013', sku: sourceSku, modelCode: 'KK-013' }];
    const product = (await searchCatalogProducts('KK-013')).products.find(p => p.id === 'wc-728');
    assert.ok(product); assert.equal(product.modelCode, 'KK-013'); assert.equal(product.sku, sourceSku);
    console.log('PASS | Real catalog service exports human modelCode and unchanged technical SKU');
    productServerService.getPublishedProducts = async () => [{ ...base, id: 'wc-462', name: 'Kemeja Safety KS-003', sku: 'KS-003', modelCode: undefined }];
    const legacy = (await searchCatalogProducts('KS-003')).products.find(p => p.id === 'wc-462');
    assert.ok(legacy); assert.equal(legacy.modelCode, undefined); assert.equal(legacy.sku, 'KS-003');
    console.log('PASS | Legacy product without modelCode keeps its original business SKU contract');
    productServerService.getPublishedProducts = async () => [
      { ...base, id: 'wc-1603', name: 'SN Brown', sku: 'OFS-11111111-1111-4111-8111-111111111111', modelCode: 'SN' },
      { ...base, id: 'wc-1707', name: 'SN Pink', sku: 'OFS-22222222-2222-4222-8222-222222222222', modelCode: 'SN' }
    ];
    const shared = (await searchCatalogProducts('SN')).products;
    assert.equal(shared.length, 2); assert.equal(new Set(shared.map(p => p.id)).size, 2); assert.equal(new Set(shared.map(p => p.sku)).size, 2);
    assert.ok(shared.every(p => p.modelCode === 'SN'));
    console.log('PASS | Products sharing modelCode preserve distinct IDs and technical SKUs');
    assert.equal(fetches, 0);
    console.log('PASS | Contract verification uses only mock providers and performs zero fetches');
  } finally { productServerService.getPublishedProducts = original; globalThis.fetch = originalFetch; }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
