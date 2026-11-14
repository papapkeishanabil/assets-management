// Build a Dashboard-pasteable bundle from the reviewed commit. Never deploys.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = args => execFileSync('git', args, { encoding: 'utf8' }).trim();
const commit = git(['rev-parse', 'f5a5aaa7^{commit}']);
const file = 'supabase/functions/vendor-ofissio-catalog/handler.js';
const bytes = execFileSync('git', ['show', `${commit}:${file}`]);
const handler = bytes.toString('utf8').replaceAll('\r', '');
const review = JSON.parse(fs.readFileSync('docs/vendor-management/two-action-sample-evidence/IMPLEMENTATION_REVIEW.json'));
assert.equal(hash(handler), review.sources.find(s => s.path === file).sha256_lf);
const release = 'two-action-' + hash(handler).slice(0, 8);
const bundle = "// Generated from reviewed HARMAS commit " + commit + ". Function: vendor-ofissio-catalog.\n"
  + "import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.8'\n"
  + handler + "\nconst handle = createOfissioCatalogHandler({ createClient, env: (key: string) => Deno.env.get(key) });\n"
  + "Deno.serve(async request => { const response = await handle(request); response.headers.set('X-Harmas-Catalog-Release', '" + release + "'); return response; });\n";
assert.ok(bundle.includes('vendor_create_assigned_ofissio_sample'));
assert.ok(bundle.includes("'create_sample'"));
assert.ok(!bundle.includes('ofissio-model-d624225f'));
const output = '.vercel/two-action-function-bundle.ts';
fs.writeFileSync(output, bundle);
const result = { prepared_at: new Date().toISOString(), source_commit: commit, function_name: 'vendor-ofissio-catalog',
  handler_sha256_lf: hash(handler), release, bundle_sha256: hash(bundle), bundle_file: output,
  old_action_supported: true, new_action_supported: true, verify_jwt_must_remain_enabled: true, deployed: false };
fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/EDGE_PREFLIGHT.json', JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
