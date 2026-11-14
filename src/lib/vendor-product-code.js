// Verified alias for old immutable snapshots captured before modelCode was
// exported. New products use the authoritative model_code from the catalog.
export const OFISSIO_SKU_CORRECTIONS = Object.freeze([
  Object.freeze({
    productId: 'wc-728',
    productName: 'Kemeja Kerja KK-013',
    slug: 'kemeja-kerja-kk-013',
    sourceSku: 'OFS-5003a91c-e364-4474-b66c-1ae8b9816f04',
    sku: 'KK-013'
  })
]);

export function isTechnicalProductSku(code) {
  return /^OFS-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(code || '');
}

// Presentation only. Identity and idempotent requests always retain source SKU.
export function displayProductCode(code, modelCode) {
  if (typeof modelCode === 'string' && modelCode.trim()) return modelCode.trim();
  return OFISSIO_SKU_CORRECTIONS.find(item => item.sourceSku === code)?.sku
    ?? (isTechnicalProductSku(code) ? 'Kode model belum tersedia' : code ?? '');
}

// The database still searches stored values. Include the confirmed old SKU so
// searching the code shown to staff also finds existing sample snapshots.
export function legacyProductCodesForSearch(query) {
  const text = query.trim().toLowerCase();
  return text ? OFISSIO_SKU_CORRECTIONS.filter(item => item.sku.toLowerCase().includes(text)).map(item => item.sourceSku) : [];
}
