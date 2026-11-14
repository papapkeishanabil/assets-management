BEGIN;
SET LOCAL jit=off;
CREATE TEMP TABLE actors AS SELECT DISTINCT ON (r.role_name) r.role_name name,p.id,p.auth_user_id auth_id FROM public.user_profiles p JOIN public.roles r ON r.id=p.role_id WHERE p.account_status='ACTIVE' ORDER BY r.role_name,p.id;
GRANT SELECT ON actors TO authenticated,service_role;
INSERT INTO public.role_permissions(role_id,module_key,can_access)
SELECT r.id,m.key,true FROM public.roles r CROSS JOIN (VALUES('vendor_samples'),('vendor_qc')) m(key) WHERE r.role_name IN ('sourcing','hrd')
ON CONFLICT(role_id,module_key) DO UPDATE SET can_access=true;
CREATE TEMP TABLE fixtures(name text PRIMARY KEY,id uuid,candidate_id uuid,payload jsonb,result jsonb,result_request uuid,version timestamptz);
GRANT SELECT,INSERT,UPDATE ON fixtures TO authenticated,service_role;
CREATE FUNCTION pg_temp.expect_state(statement text,expected text) RETURNS void LANGUAGE plpgsql AS $test$
BEGIN
 BEGIN EXECUTE statement;
 EXCEPTION WHEN OTHERS THEN IF SQLSTATE<>expected THEN RAISE EXCEPTION 'Expected %, got %: %',expected,SQLSTATE,SQLERRM; END IF; RETURN; END;
 RAISE EXCEPTION 'Expected rejection: %',statement;
END $test$;
CREATE FUNCTION pg_temp.make_assignment(label text) RETURNS uuid LANGUAGE plpgsql AS $test$
DECLARE sid uuid:=gen_random_uuid(); c uuid; payload jsonb;
BEGIN
 SELECT candidate_id INTO c FROM fixtures WHERE name='candidate';
 payload:=jsonb_build_object('candidate_id',c,'sample_type','JAHIT_PRODUK','product_code','KS-003','brief','Two-action isolated fixture','material_source','HARMAS','quantity',1,'unit','pcs','assigned_at',now()-interval '1 hour','target_date',(now() AT TIME ZONE 'Asia/Jakarta')::date,'internal_pic_id',(SELECT id FROM actors WHERE name='sourcing'));
 PERFORM public.vendor_assign_sample(sid,payload);
 INSERT INTO fixtures(name,id,candidate_id,payload) VALUES(label,sid,c,payload);RETURN sid;
END $test$;
CREATE FUNCTION pg_temp.prepare_result(label text,decision text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $test$
DECLARE s public.vendor_samples%ROWTYPE; rubric jsonb; scores jsonb; inspected timestamptz; received timestamptz; v_result_payload jsonb;
BEGIN
 SELECT * INTO s FROM public.vendor_samples WHERE id=(SELECT id FROM fixtures WHERE name=label);
 SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) INTO rubric FROM public.vendor_candidates c WHERE c.id=s.candidate_id;
 SELECT jsonb_object_agg(v->>'id',5) INTO scores FROM jsonb_array_elements(rubric) v;
 inspected:=now()-CASE WHEN decision='REVISI' THEN interval '30 minutes' ELSE interval '5 minutes' END;
 received:=inspected-interval '5 minutes';
 v_result_payload:=jsonb_build_object('received_at',received,'inspected_at',inspected,'inspector_name','Fixture inspector','parameter_scores',scores,'expected_rubric',rubric,'pass_mark',4,'decision',decision,'photos','[]'::jsonb);
 IF decision='REVISI' THEN v_result_payload:=v_result_payload||jsonb_build_object('findings','Jahitan perlu diperbaiki','required_fixes','Rapikan bagian sambungan','revision_due',(now() AT TIME ZONE 'Asia/Jakarta')::date); END IF;
 IF s.status='PERLU_REVISI' THEN v_result_payload:=v_result_payload||jsonb_build_object('reinspection_note','Vendor menyerahkan perbaikan sesuai temuan'); END IF;
 UPDATE fixtures SET result=v_result_payload,result_request=gen_random_uuid(),version=s.updated_at WHERE name=label;
END $test$;

CREATE FUNCTION pg_temp.make_ofissio_assignment() RETURNS uuid LANGUAGE plpgsql AS $test$
DECLARE sid uuid:=gen_random_uuid(); c uuid; p jsonb; r jsonb;
BEGIN
 SELECT candidate_id INTO c FROM fixtures WHERE name='candidate';
 p:=jsonb_build_object('candidate_id',c,'sample_type','JAHIT_PRODUK','brief','Ofissio two-action fixture','material_source','HARMAS','quantity',1,'unit','pcs','assigned_at',now()-interval '1 hour','target_date',(now() AT TIME ZONE 'Asia/Jakarta')::date,'internal_pic_id',(SELECT id FROM actors WHERE name='sourcing'));
 r:=jsonb_build_object('id','wc-999','sku','OFS-00000000-0000-4000-8000-000000000000','model_code','KK-013','name','Ofissio fixture','material','Cotton','product_url','https://ofissio.com/product/fixture','image_url','https://woo.ofissio.com/wp-content/uploads/2026/11/fixture.webp','image_path',c::text||'/'||sid::text||'/'||repeat('a',64)||'.webp','image_sha256',repeat('a',64),'image_mime','image/webp','image_size',32);
 INSERT INTO storage.objects(bucket_id,name,metadata)VALUES('vendor-product-references',r->>'image_path','{"size":32,"mimetype":"image/webp"}');
 PERFORM public.vendor_create_assigned_ofissio_sample((SELECT auth_id FROM actors WHERE name='sourcing'),p,r,sid);
 INSERT INTO fixtures(name,id,candidate_id,payload)VALUES('ofissio',sid,c,jsonb_build_object('sample',p,'reference',r));RETURN sid;
END $test$;
SELECT set_config('request.jwt.claim.sub',(SELECT auth_id::text FROM actors WHERE name='sourcing'),true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SET LOCAL ROLE authenticated;
WITH c AS (INSERT INTO public.vendor_candidates(business_name,category_id) SELECT 'Two-action isolated vendor',id FROM public.vendor_categories WHERE lower(name)='jahit' LIMIT 1 RETURNING id)
INSERT INTO fixtures(name,id,candidate_id) SELECT 'candidate',gen_random_uuid(),id FROM c;
