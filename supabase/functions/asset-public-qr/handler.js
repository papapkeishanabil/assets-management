const fields=['asset_code','asset_name','brand','model','category_name','condition_name','status_name','is_active'];
export function createPublicQrHandler({env,createClient}){return async request=>{
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, OPTIONS'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 try{
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='GET')return reply(405,{code:'READ_ONLY'});
  if(env('ASSET_PUBLIC_QR_ENABLED')!=='true')return reply(503,{code:'QR_DISABLED'});
  const u=new URL(request.url),token=u.searchParams.get('token');
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token||'')||[...u.searchParams.keys()].some(k=>k!=='token')||u.searchParams.getAll('token').length!==1)return reply(422,{code:'INVALID_QR'});
  const origin=env('SUPABASE_URL');if(origin!=='https://uwlxkwyauxwewoexfgwi.supabase.co'||!env('SUPABASE_SERVICE_ROLE_KEY'))return reply(503,{code:'SOURCE_NOT_CONFIGURED'});
  const db=createClient(origin,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
  const info=await db.rpc('get_public_asset_by_qr',{p_token:token});if(info.error)throw Error();if(!info.data)return reply(404,{code:'QR_NOT_FOUND'});
  const data=Object.fromEntries(fields.map(k=>[k,info.data[k]??null]));data.photo_url=null;
  const photo=await db.rpc('asset_qr_photo_ref',{p_token:token});if(photo.error)throw Error();
  if(photo.data){const p=new URL(photo.data);const prefix='/storage/v1/object/public/assets/';
   if(p.origin===origin&&p.pathname.startsWith(prefix)){const path=decodeURIComponent(p.pathname.slice(prefix.length));
    if(path&&!path.split('/').some(x=>!x||x==='.'||x==='..')&&!path.includes('\\')){const signed=await db.storage.from('assets').createSignedUrl(path,60);if(!signed.error)data.photo_url=signed.data?.signedUrl||null;}
   }
  }
  return reply(200,data);
 }catch{return reply(503,{code:'QR_UNAVAILABLE'});}
};}
