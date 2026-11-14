// Real public production app boot with a fresh anonymous browser; no login or writes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { chromium }=await import(pathToFileURL(process.env.PLAYWRIGHT_PACKAGE_PATH||'C:/Users/user/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs').href);
const browser=await chromium.launch({headless:true});
const checks=[],errors=[],blockedWrites=[];
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const context=await browser.newContext({viewport,serviceWorkers:'block'});
  await context.route('**/*',route=>{
   if(!['GET','HEAD','OPTIONS'].includes(route.request().method())){blockedWrites.push(new URL(route.request().url()).pathname);return route.abort();}
   return route.continue();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push({viewport:name,message:error.message}));
  const response=await page.goto('https://harmas-asset-management.vercel.app/vendor/samples',{waitUntil:'networkidle',timeout:45000});
  assert.equal(response.status(),200);
  await page.locator('input[type=email]').waitFor({state:'visible',timeout:15000});
  assert.equal(new URL(page.url()).pathname,'/login');
  assert.equal(new URL(page.url()).searchParams.get('returnTo'),'/vendor/samples');
  assert.ok(await page.locator('input[type=password]').isVisible());
  assert.ok(await page.getByRole('button',{name:'Masuk',exact:true}).isVisible());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false,'Login overflow '+name);
  checks.push({viewport:name,app_boot:true,protected_sample_route_redirects_to_login:true,login_form_visible:true,no_horizontal_overflow:true});
  await context.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(blockedWrites,[]);
 fs.writeFileSync('docs/vendor-management/two-action-sample-evidence/PRODUCTION_BROWSER_SMOKE.json',JSON.stringify({
  checked_at:new Date().toISOString(),production_url:'https://harmas-asset-management.vercel.app',passed:checks.length,checks,
  page_errors:errors,blocked_writes:blockedWrites,production_business_writes:0,
  authenticated_user_uat:'Pending actual Super Admin/Sourcing accounts; this checks anonymous app boot and login guard only.'},null,2)+'\n');
 console.log('PASS production app boots and protects Sampel route on desktop/mobile; no page errors, login attempts or business writes.');
}finally{await browser.close();}
