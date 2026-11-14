// Synthetic images and temporary local files only; no HTTP/database access.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { recoverRecordedReferenceImages } from './vendor-ofissio-model-backup-utils.mjs';
const root = path.resolve('.vercel'); fs.mkdirSync(root, { recursive: true });
const folder = fs.mkdtempSync(path.join(root, 'model-backup-util-test-'));
const bytes = Buffer.from('synthetic immutable product image');
const digest = algorithm => createHash(algorithm).update(bytes).digest('hex');
const reference = { name: 'candidate/sample/image.png', url: 'https://woo.ofissio.com/wp-content/uploads/2026/11/image.png', sha256: digest('sha256'), mime: 'image/png', bytes: bytes.length };
const object = { bucket: 'vendor-product-references', name: reference.name, public: false, metadata: { size: bytes.length, eTag: digest('md5') } };
let selected = reference, calls = 0;
const invoke = (fetchImpl, objects = [object]) => recoverRecordedReferenceImages({ folder, objects, local: () => JSON.stringify([selected]), fetchImpl });
const response = (body = bytes, mime = 'image/png') => async () => { calls++; return new Response(body, { status: 200, headers: { 'content-type': mime } }); };
const checks = [];
const pass = name => { checks.push({ name, pass: true }); console.log('PASS ' + name); };
try {
  const records = await invoke(response()); assert.equal(records.length, 1); assert.equal(records[0].sha256, digest('sha256'));
  assert.deepEqual(fs.readFileSync(path.join(folder, 'private-import', digest('sha256') + '.png')), bytes); pass('Recorded public original requires exact saved bytes/SHA256/MIME/ETag');
  await invoke(response()); pass('Repeated recovery is idempotent');
  await assert.rejects(invoke(response(Buffer.from('different image')))); pass('Changed image rejected');
  await assert.rejects(invoke(response(bytes, 'image/jpeg'))); pass('MIME mismatch rejected');
  await assert.rejects(invoke(response(), [{ ...object, metadata: { ...object.metadata, eTag: '0'.repeat(32) } }])); pass('Storage ETag mismatch rejected');
  selected = { ...reference, url: 'https://evil.example/image.png' }; const before = calls;
  await assert.rejects(invoke(response())); assert.equal(calls, before); pass('Other host rejected before request');
  selected = { ...reference, url: reference.url + '?token=secret' };
  await assert.rejects(invoke(response())); assert.equal(calls, before); pass('Credential-bearing URL rejected before request');
  selected = reference;
  assert.deepEqual(await invoke(async () => { throw Error('timeout'); }), []);
  assert.deepEqual(await invoke(async () => new Response(null, { status: 404 })), []); pass('Unavailable original permits verified-cache fallback');
  assert.deepEqual(await invoke(response(), [{ ...object, public: true }]), []); pass('Recovery restricted to recorded private reference objects');
  fs.writeFileSync('docs/vendor-management/product-model-evidence/BACKUP_UTIL_TESTS.json', JSON.stringify({ checked_at: new Date().toISOString(), production_connections: 0, production_writes: 0, passed: checks.length, checks }, null, 2) + '\n');
} finally {
  const relative = path.relative(root, fs.realpathSync(folder));
  assert.ok(relative.startsWith('model-backup-util-test-') && !relative.includes(path.sep));
  fs.rmSync(folder, { recursive: true });
}
