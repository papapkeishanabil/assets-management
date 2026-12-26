import { Buffer } from 'node:buffer';
// Native Asset owner read adapter. Reuses the D365 resource/field contract;
// service keys stay on the backend; business tables are never written here.
import {createHash,timingSafeEqual}from'node:crypto';
const definitions={employee:['employees','Employee','full_name','id,employee_code,full_name,division_id,department_id,sub_department_id,position,position_level,employment_status,is_active,updated_at'],department:['departments','Department','department_name','id,department_code,department_name,division_id,is_active,updated_at'],position:['employee_position_options','Position','position_name','id,position_name,position_scope,is_active,updated_at'],supplier:['vendors','Vendor','vendor_name','id,vendor_code,vendor_name,vendor_type,is_active,updated_at'],vendor:['vendors','Vendor','vendor_name','id,vendor_code,vendor_name,vendor_type,is_active,updated_at'],'partner-status':['vendors','Vendor','vendor_name','id,vendor_code,vendor_name,vendor_type,is_active,updated_at'],'supplier-qualification':['vendor_candidates','SupplierQualification','business_name','id,business_name,vendor_id,qualification_status,operational_status,archived_at,updated_at']};
const canonical=v=>JSON.stringify(v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):v);
const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
const same=(a,b)=>{const x=Buffer.from(a||''),y=Buffer.from(b||'');return y.length>=32&&x.length===y.length&&timingSafeEqual(x,y);};
export function createMasterReadHandler({env,createClient}){
 const response=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 return async request=>{try{
  if(env('ECOSYSTEM_MASTER_READ_ENABLED')!=='true')return response(503,{code:'ASSET_MASTER_DISABLED'});
  const key=request.headers.get('X-Master-Read-Key');const peer=['PROCUREMENT','FINANCE','IDENTITY_EMPLOYEE'].find(p=>same(key,env('ECOSYSTEM_'+p+'_MASTER_KEY')));
  if(!peer)return response(401,{code:'MASTER_SERVICE_AUTH_REQUIRED'});
  if(request.method!=='GET')return response(405,{code:'READ_ONLY_CONTRACT'});
  const url=new URL(request.url),parts=url.pathname.split('/ecosystem-master-read/')[1]?.split('/')||[],resource=parts[0],id=parts[1];
  if(parts.length>2||!definitions[resource])return response(404,{code:'RESOURCE_NOT_SUPPORTED'});
  if(peer==='IDENTITY_EMPLOYEE'&&(resource!=='employee'||!id))return response(403,{code:'EMPLOYEE_DETAIL_SCOPE_ONLY'});
  if(id&&!/^[a-zA-Z0-9_-]{1,128}$/.test(id))return response(422,{code:'INVALID_ID'});
  const allowed=new Set(['offset','limit']);if([...url.searchParams.keys()].some(k=>!allowed.has(k)||url.searchParams.getAll(k).length!==1))return response(422,{code:'INVALID_QUERY'});
  const offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||200);
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000||!Number.isSafeInteger(limit)||limit<1||limit>200)return response(422,{code:'INVALID_PAGE'});
  const origin=new URL(env('SUPABASE_URL')||''),instance='asset-'+origin.hostname.split('.')[0]+'-live';
  if(origin.protocol!=='https:'||origin.hostname!=='uwlxkwyauxwewoexfgwi.supabase.co')return response(503,{code:'SOURCE_INSTANCE_NOT_CONFIGURED'});
  const db=createClient(origin.origin,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}}),[table,type,name,select]=definitions[resource];
  let query=db.from(table).select(select).order('id',{ascending:true});if(id)query=query.eq('id',id);const {data:rows,error}=await query.range(offset,offset+limit);if(error)throw Error('READ_FAILED');
  const selected=rows.slice(0,limit);let qualifications=[];
  if(selected.length&&['supplier','vendor','partner-status'].includes(resource)){const result=await db.from('vendor_candidates').select('id,vendor_id,qualification_status,operational_status,archived_at,updated_at').in('vendor_id',selected.map(x=>x.id)).order('updated_at',{ascending:false}).limit(1000);if(result.error)throw Error('QUALIFICATION_READ_FAILED');qualifications=result.data;}
  const items=selected.map(row=>{const qualification=qualifications.find(x=>x.vendor_id===row.id),active=!row.archived_at&&(resource==='supplier-qualification'?row.operational_status==='ACTIVE':row.is_active===true&&(resource!=='employee'||row.employment_status==='ACTIVE'));return{sourceRef:{sourceSystem:'ASSET',sourceInstance:instance,entityType:type,entityId:String(row.id)},sourceHash:digest({row,qualification:qualification||null}),sourceRevision:row.updated_at||'1',classification:'LIVE_VERIFIED',name:row[name],active,qualified:['supplier','vendor','partner-status'].includes(resource)?active&&qualification?.qualification_status==='APPROVED'&&qualification?.operational_status==='ACTIVE'&&!qualification?.archived_at:null,data:{...row,...(qualification?{qualification_status:qualification.qualification_status,operational_status:qualification.operational_status}:{})}};});
  if(id)return items.length===1?response(200,items[0]):response(404,{code:'EMPLOYEE_NOT_FOUND'});
  return response(200,{contractVersion:1,owner:'ASSET',sourceInstance:instance,classification:'LIVE_VERIFIED',asOf:new Date().toISOString(),items,next:rows.length>limit?offset+limit:null,canonicalWrites:0});
 }catch{return response(503,{code:'ASSET_READ_SOURCE_UNAVAILABLE'});}};
}
