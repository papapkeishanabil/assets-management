// Recover only immutable catalog photos from their recorded PUBLIC originals.
// Bytes must match the saved SHA-256, size, MIME and native Storage ETag.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
export async function recoverRecordedReferenceImages({ local, objects, folder, fetchImpl = fetch }) {
  const references = JSON.parse(local("SELECT coalesce(jsonb_agg(jsonb_build_object('name',image_path,'url',source_image_url,'sha256',image_sha256,'mime',image_mime,'bytes',image_size)),'[]') FROM public.vendor_sample_product_references;"));
  const records = [];
  for (const reference of references) {
    const object = objects.find(o => o.bucket === 'vendor-product-references' && o.name === reference.name && !o.public);
    if (!object) continue;
    const url = new URL(reference.url);
    assert.equal(url.origin, 'https://woo.ofissio.com');
    assert.ok(!url.username && !url.password && !url.search && !url.hash);
    assert.match(url.pathname, /^\/wp-content\/uploads\/[A-Za-z0-9_./%~-]+\.(?:webp|png|jpe?g)$/);
    assert.match(reference.sha256, /^[a-f0-9]{64}$/);
    assert.ok(reference.bytes > 0 && reference.bytes <= 5242880);
    let response;
    try { response = await fetchImpl(url.href, { redirect: 'error', signal: AbortSignal.timeout(20000) }); }
    catch { continue; } // Availability is optional; verified cache/import remains authoritative.
    if (response.status !== 200) continue; // Existing verified private cache may still satisfy this object.
    assert.equal(response.headers.get('content-type')?.split(';')[0], reference.mime);
    const chunks = []; let size = 0;
    for await (const chunk of response.body) { size += chunk.length; assert.ok(size <= reference.bytes); chunks.push(chunk); }
    const bytes = Buffer.concat(chunks);
    assert.equal(bytes.length, reference.bytes);
    assert.equal(Number(object.metadata.size), reference.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), reference.sha256);
    const expected = String(object.metadata.eTag || object.metadata.etag || '').replaceAll('"', '').toLowerCase();
    assert.match(expected, /^[a-f0-9]{32}$/);
    assert.equal(createHash('md5').update(bytes).digest('hex'), expected);
    const extension = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }[reference.mime];
    assert.ok(extension);
    const directory = path.join(folder, 'private-import'); fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, reference.sha256 + '.' + extension);
    if (fs.existsSync(file)) assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), reference.sha256);
    else fs.writeFileSync(file, bytes);
    records.push({ bucket: object.bucket, name: object.name, source_url: url.href, sha256: reference.sha256, bytes: bytes.length, original_etag_verified: true });
  }
  fs.writeFileSync(path.join(folder, 'recorded-public-originals.json'), JSON.stringify(records, null, 2) + '\n');
  return records;
}
