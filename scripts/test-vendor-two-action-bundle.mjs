// Evaluate the actual Dashboard bundle with synthetic env and no network/client IO.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const dir='docs/vendor-management/two-action-sample-evidence';
const expected=JSON.parse(fs.readFileSync(dir+'/EDGE_PREFLIGHT.json'));
const bundle=fs.readFileSync(expected.bundle_file,'utf8');
assert.equal(createHash('sha256').update(bundle).digest('hex'),expected.bundle_sha256);
const code=bundle.replace(/^import \{ createClient \} from 'https:\/\/esm.sh\/@supabase\/supabase-js@2\.110\.8'\s*$/m,'')
 .replace(/^export /gm,'').replaceAll('(key: string)','(key)');
let handle;
const noIO=()=>{throw Error('Unexpected IO');};
vm.runInNewContext(code,{Deno:{env:{get:()=> 'synthetic-value'},serve:fn=>{handle=fn;}},
 createClient:noIO,fetch:noIO,Response,Request,TextEncoder,TextDecoder,URL,crypto:globalThis.crypto,console}, {timeout:1000});
const checks=[];
for(const [name,method,status] of [['preflight','OPTIONS',200],['anonymous','POST',401],['wrong method','GET',405]]){
 const response=await handle(new Request('https://synthetic.invalid/',{method}));
 assert.equal(response.status,status,name);
 assert.equal(response.headers.get('X-Harmas-Catalog-Release'),expected.release);
 assert.equal(response.headers.get('Cache-Control'),'no-store');
 assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*');
 checks.push({name,pass:true,status,release:expected.release});
}
fs.writeFileSync(dir+'/EDGE_BUNDLE_TESTS.json',JSON.stringify({checked_at:new Date().toISOString(),passed:checks.length,
 bundle_sha256:expected.bundle_sha256,production_connections:0,network_calls:0,checks},null,2)+'\n');
console.log('PASS actual Edge bundle: version header, CORS, anonymous rejection, method guard; no IO');
