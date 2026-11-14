// Builds the reviewed VPS source copy locally with sterile mock-only environment.
// Never writes to the VPS, loads production env, deploys or calls production APIs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = process.cwd();
const source = JSON.parse(fs.readFileSync('.vercel/ofissio-model-build-source.json'));
const folder = fs.realpathSync(source.source_directory);
assert.ok(folder.startsWith(path.join(fs.realpathSync(root), '.vercel') + path.sep));
assert.ok(!fs.readdirSync(folder).some(file => file.startsWith('.env')));
const pins = JSON.parse(fs.readFileSync('docs/vendor-management/product-code-evidence/UPSTREAM_CONTRACT_PATCH.json'));
const service = 'src/features/catalog-taxonomy/catalog-product-search.service.ts', types = 'src/features/catalog-taxonomy/catalog-taxonomy.types.ts';
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const originals = path.join(root, '.vercel/ofissio-model-contract-source');
for (const [file, expected] of Object.entries(pins.source_sha256)) assert.equal(sha(path.join(originals, file)), expected);
assert.ok(fs.readFileSync(path.join(folder, service), 'utf8').includes('modelCode: product.modelCode || undefined,'));
assert.ok(fs.readFileSync(path.join(folder, types), 'utf8').includes('modelCode?: string;'));
fs.copyFileSync('scripts/fixtures/ofissio-model-contract.ts', path.join(folder, 'scripts/__harmas-model-code-contract.ts'));
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(?:path|systemroot|windir|comspec|pathext|temp|tmp|userprofile|appdata|localappdata|number_of_processors|processor_architecture)$/i.test(key)));
Object.assign(env, { NEXT_TELEMETRY_DISABLED: '1', PRODUCT_SOURCE: 'mock', DATABASE_PROVIDER: 'mock', AUTH_PROVIDER: 'mock', AUTH_MODE: 'development', STORAGE_PROVIDER: 'mock', WOOCOMMERCE_ENABLED: 'false', GINEE_ENABLED: 'false', GINEE_TEST_LIVE: 'false', IPAYMU_TEST_CREATE_PAYMENT: 'false', BITESHIP_TEST_CREATE_SHIPMENT: 'false' });
const commands = [
  ['catalog-contract', 'npx.cmd --no-install tsx --require ./scripts/register-server-only.cjs scripts/__harmas-model-code-contract.ts'],
  ['variants', 'npm.cmd run test:product-variants'],
  ['ginee', 'npm.cmd run check:ginee'],
  ['stock', 'npm.cmd run check:woocommerce-stock'],
  ['build', 'npm.cmd run build'],
  ['typecheck', 'npm.cmd run typecheck']
];
const results = [];
for (const [check, command] of commands) {
  console.log('RUN | Ofissio isolated ' + check);
  const result = spawnSync('cmd.exe', ['/d', '/s', '/c', command], { cwd: folder, env, encoding: 'utf8', maxBuffer: 18e6, timeout: 600000 });
  const log = '.vercel/ofissio-model-' + check + '.log'; fs.writeFileSync(log, (result.stdout || '') + '\n' + (result.stderr || ''));
  results.push({ check, pass: result.status === 0, log });
  if (result.status !== 0) {
    console.log('FAIL | ' + check + '; verifying unchanged source baseline');
    const patched = [service, types].map(file => ({ file, bytes: fs.readFileSync(path.join(folder, file)) }));
    let baseline;
    try {
      for (const { file } of patched) fs.copyFileSync(path.join(originals, file), path.join(folder, file));
      baseline = spawnSync('cmd.exe', ['/d', '/s', '/c', command], { cwd: folder, env, encoding: 'utf8', maxBuffer: 18e6, timeout: 600000 });
    } finally { for (const { file, bytes } of patched) fs.writeFileSync(path.join(folder, file), bytes); }
    fs.writeFileSync('.vercel/ofissio-model-' + check + '-baseline.log', (baseline.stdout || '') + '\n' + (baseline.stderr || ''));
    const failure = value => ((value.stderr || '') + '\n' + (value.stdout || '')).split('\n').find(line => /^(?:SecurityApiError|AssertionError|Error|TypeError):/.test(line))?.trim();
    results.at(-1).baseline_failure = baseline.status === result.status && Boolean(failure(result)) && failure(result) === failure(baseline);
    results.at(-1).failure_summary = failure(result) || 'Inspect private log';
    console.log(results.at(-1).baseline_failure ? 'BASELINE FAILURE | ' + check + '; same failure without modelCode patch' : 'UNRESOLVED FAILURE | ' + check);
  } else console.log('PASS | Ofissio isolated ' + check);
}
const report = { checked_at: new Date().toISOString(), source_release: source.source_release, source_archive_sha256: source.archive_sha256, source_directory: folder, mock_environment_only: true, production_credentials_loaded: false, production_write: false, deployed: false, results, patched_sha256: { [service]: sha(path.join(folder, service)), [types]: sha(path.join(folder, types)) } };
fs.writeFileSync('.vercel/ofissio-model-upstream-checks.json', JSON.stringify(report, null, 2) + '\n');
fs.mkdirSync('docs/vendor-management/product-model-evidence', { recursive: true });
fs.writeFileSync('docs/vendor-management/product-model-evidence/UPSTREAM_CHECKS.json', JSON.stringify({ ...report, source_directory: undefined, results: results.map(({ log, ...r }) => r) }, null, 2) + '\n');
assert.ok(results.length === commands.length && results.every(result => result.pass || result.baseline_failure), 'Upstream checks incomplete; no release authorized/performed');
assert.ok(results.find(r => r.check === 'build')?.pass && results.find(r => r.check === 'typecheck')?.pass && results.find(r => r.check === 'catalog-contract')?.pass, 'Build, types and changed catalog contract must pass');
