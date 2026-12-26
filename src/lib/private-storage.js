// Stable references stay in database; signed URLs exist only in the active UI session.
export const PRIVATE_BUCKETS = new Set(['assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents','asset-service-photos','vendor-photos','vendor-sample-files','vendor-product-references','vendor-decision-files']);
const cache=new Map();
export function clearPrivateStorageCache(){cache.clear();}
export function storageReference(value,origin){
 if(typeof value!=='string'||!origin)return null;
 try{const u=new URL(value),base=new URL(origin);if(u.origin!==base.origin)return null;
 const m=u.pathname.match(/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/);if(!m||!PRIVATE_BUCKETS.has(m[1]))return null;
 const path=decodeURIComponent(m[2]);if(path.split('/').some(x=>!x||x==='.'||x==='..')||path.includes('\\'))return null;
 return{bucket:m[1],path,canonical:base.origin+'/storage/v1/object/public/'+m[1]+'/'+path.split('/').map(encodeURIComponent).join('/')};
 }catch{return null;}
}
export function stableStorageValues(value,origin){
 if(typeof value==='string')return storageReference(value,origin)?.canonical||value;
 if(Array.isArray(value))return value.map(x=>stableStorageValues(x,origin));
 if(value&&Object.getPrototypeOf(value)===Object.prototype)return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,stableStorageValues(v,origin)]));
 return value;
}
export async function privateStorageUrl(client,value,origin,{force=false}={}){
 const ref=storageReference(value,origin);if(!ref)return value;
 const {data:{session}={}}=await client.auth.getSession();if(!session?.user?.id)return '';
 const key=session.user.id+'|'+session.access_token+'|'+ref.canonical,existing=cache.get(key);
 if(!force&&existing&&existing.until>Date.now())return existing.value;
 const pending=(async()=>{const r=await client.storage.from(ref.bucket).createSignedUrl(ref.path,60);if(r.error||!r.data?.signedUrl)throw Error('Akses dokumen tidak diizinkan');return r.data.signedUrl;})();
 cache.set(key,{value:pending,until:Date.now()+35000});try{return await pending;}catch{cache.delete(key);return '';}
}
export async function authenticatedUploadPath(client,path){
 const {data:{session}={}}=await client.auth.getSession();if(!session?.user?.id)throw Error('Sesi aktif diperlukan');
 return session.user.id+'/'+path;
}
export function withStableStorageWrites(client,origin){
 client.auth.onAuthStateChange?.(()=>clearPrivateStorageCache());
 const wrap=t=>new Proxy(t,{get(target,key){const value=Reflect.get(target,key,target);
  if(typeof value!=='function')return value;
  if(key==='then'||key==='catch'||key==='finally')return value.bind(target);
  return(...args)=>{if(['insert','update','upsert'].includes(key))args[0]=stableStorageValues(args[0],origin);
   const out=value.apply(target,args);return out&&typeof out.then==='function'?wrap(out):out;};
 }});
 return new Proxy(client,{get(target,key){if(key==='from')return(...args)=>wrap(target.from(...args));const v=Reflect.get(target,key,target);return typeof v==='function'?v.bind(target):v;}});
}
