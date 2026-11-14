-- Optional trusted model_code snapshot; identity/idempotency remain source SKU.
-- No tables, policies, grants, existing rows, stock or historical references change.
BEGIN;
DO $gate$
DECLARE f regprocedure := to_regprocedure('public.vendor_create_ofissio_sample(uuid,jsonb,jsonb,uuid)');
BEGIN
 IF f IS NULL THEN RAISE EXCEPTION 'Ofissio baseline RPC is required'; END IF;
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=f AND md5(replace(prosrc,chr(13),'')) IN ('9c8bd95481c06b6197f41cbc607fadf3','0c2234e29dfd400dc6da07c6b841c7a2')) THEN RAISE EXCEPTION 'Unexpected Ofissio RPC body; review production baseline'; END IF;
 IF NOT has_function_privilege('service_role',f,'EXECUTE') OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR EXISTS(SELECT FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid=f AND a.grantee=0 AND a.privilege_type='EXECUTE') THEN RAISE EXCEPTION 'Unexpected Ofissio RPC privileges'; END IF;
END $gate$;
CREATE OR REPLACE FUNCTION public.vendor_create_ofissio_sample(p_actor_auth_id uuid,p_sample jsonb,p_reference jsonb,p_request_id uuid)
RETURNS public.vendor_samples LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor uuid;role_name text;s public.vendor_samples%ROWTYPE;r public.vendor_sample_product_references%ROWTYPE;request_value jsonb;candidate uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Hanya backend terverifikasi' USING ERRCODE='42501'; END IF;
 SELECT p.id,roles.role_name INTO actor,role_name FROM public.user_profiles p JOIN public.roles ON roles.id=p.role_id
 WHERE p.auth_user_id=p_actor_auth_id AND p.account_status='ACTIVE';
 IF actor IS NULL OR role_name NOT IN ('sourcing','hrd','super_admin') OR (role_name<>'super_admin' AND NOT EXISTS(SELECT FROM public.user_profiles p JOIN public.role_permissions rp ON rp.role_id=p.role_id WHERE p.id=actor AND rp.module_key='vendor_samples' AND rp.can_access)) THEN
  RAISE EXCEPTION 'Akses sampel ditolak' USING ERRCODE='42501';
 END IF;
 IF p_request_id IS NULL OR jsonb_typeof(p_sample) IS DISTINCT FROM 'object' OR jsonb_typeof(p_reference) IS DISTINCT FROM 'object'
 OR EXISTS(SELECT FROM jsonb_object_keys(p_sample) k WHERE k NOT IN ('candidate_id','sample_type','brief','material_source','quantity','unit','cost','internal_pic_id','assigned_at','target_date','received_at','notes','revision_note','related_sample_id'))
 OR EXISTS(SELECT FROM jsonb_object_keys(p_reference) k WHERE k NOT IN ('id','sku','model_code','name','material','product_url','image_url','image_path','image_sha256','image_mime','image_size')) THEN
  RAISE EXCEPTION 'Payload referensi tidak valid';
 END IF;
 IF p_reference ? 'model_code' AND p_reference->'model_code' <> 'null'::jsonb THEN
  IF jsonb_typeof(p_reference->'model_code') IS DISTINCT FROM 'string' OR length(btrim(p_reference->>'model_code')) NOT BETWEEN 1 AND 80
   OR p_reference->>'model_code' IS DISTINCT FROM btrim(p_reference->>'model_code')
   OR btrim(p_reference->>'model_code') !~ '^[A-Za-z0-9._-]+$' THEN
   RAISE EXCEPTION 'Kode model katalog tidak valid';
  END IF;
 END IF;
 request_value:=jsonb_build_object('sample',p_sample,'product_id',p_reference->>'id','sku',p_reference->>'sku');
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,611110003));
 SELECT * INTO r FROM public.vendor_sample_product_references WHERE sample_id=p_request_id;
 IF FOUND THEN
  IF r.captured_by<>actor OR r.request_payload IS DISTINCT FROM request_value THEN RAISE EXCEPTION 'Permintaan sudah digunakan dengan data berbeda' USING ERRCODE='40001';END IF;
  SELECT * INTO s FROM public.vendor_samples WHERE id=r.sample_id;RETURN s;
 END IF;
 candidate:=(p_sample->>'candidate_id')::uuid;
 PERFORM 1 FROM public.vendor_candidates WHERE id=candidate AND archived_at IS NULL FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Kandidat tidak tersedia/diarsipkan' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT FROM public.vendor_samples WHERE id=p_request_id) THEN RAISE EXCEPTION 'ID sampel sudah digunakan' USING ERRCODE='40001';END IF;
 IF p_reference->>'image_path' IS DISTINCT FROM (candidate::text||'/'||p_request_id::text||'/'||(p_reference->>'image_sha256')||(CASE p_reference->>'image_mime' WHEN 'image/webp' THEN '.webp' WHEN 'image/png' THEN '.png' WHEN 'image/jpeg' THEN '.jpg' ELSE '.invalid' END)) THEN
  RAISE EXCEPTION 'Path foto acuan tidak valid';
 END IF;
 IF NOT EXISTS(SELECT FROM storage.objects WHERE bucket_id='vendor-product-references' AND name=p_reference->>'image_path'
 AND (metadata->>'size')::bigint=(p_reference->>'image_size')::bigint AND metadata->>'mimetype'=p_reference->>'image_mime') THEN
  RAISE EXCEPTION 'Salinan foto acuan belum tersedia';
 END IF;
 INSERT INTO public.vendor_samples(id,candidate_id,sample_type,product_code,brief,material_source,quantity,unit,cost,internal_pic_id,assigned_at,target_date,received_at,notes,revision_note,related_sample_id,status,created_by,updated_by)
 VALUES(p_request_id,candidate,p_sample->>'sample_type',coalesce(p_reference->>'model_code',p_reference->>'sku'),p_sample->>'brief',p_sample->>'material_source',(p_sample->>'quantity')::numeric,p_sample->>'unit',(p_sample->>'cost')::numeric,(p_sample->>'internal_pic_id')::uuid,(p_sample->>'assigned_at')::timestamptz,(p_sample->>'target_date')::date,(p_sample->>'received_at')::timestamptz,p_sample->>'notes',p_sample->>'revision_note',(p_sample->>'related_sample_id')::uuid,'BRIEF_DIBUAT',actor,actor) RETURNING * INTO s;
 INSERT INTO public.vendor_sample_product_references(sample_id,product_id,product_code,product_name,material,product_url,source_image_url,image_path,image_sha256,image_mime,image_size,request_payload,captured_by)
 VALUES(s.id,p_reference->>'id',coalesce(p_reference->>'model_code',p_reference->>'sku'),p_reference->>'name',p_reference->>'material',p_reference->>'product_url',p_reference->>'image_url',p_reference->>'image_path',p_reference->>'image_sha256',p_reference->>'image_mime',(p_reference->>'image_size')::integer,request_value,actor) RETURNING * INTO r;
 INSERT INTO public.vendor_activity_logs(candidate_id,entity_table,entity_id,action,new_values,actor_id)
 VALUES(candidate,'vendor_sample_product_references',s.id,'sample_product_reference_saved',jsonb_build_object('sample_code',s.sample_code,'source',r.source,'product_code',r.product_code,'image_sha256',r.image_sha256,'captured_at',r.captured_at),actor);
 RETURN s;
END $$;
COMMIT;
