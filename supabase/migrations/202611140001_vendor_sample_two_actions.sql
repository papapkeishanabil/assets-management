-- Two user actions; additive wrappers only. Existing guards/RLS/QC/model RPC stay intact.
BEGIN;
DO $gate$
DECLARE sig text;
BEGIN
 IF to_regprocedure('public.vendor_qc_rubric_snapshot(uuid,text)') IS NULL OR to_regprocedure('public.vendor_create_ofissio_sample(uuid,jsonb,jsonb,uuid)') IS NULL THEN RAISE EXCEPTION 'Baseline rubrik Jahit dan Ofissio diperlukan'; END IF;
 IF to_regclass('public.vendor_sample_workflow_requests') IS NOT NULL AND obj_description(to_regclass('public.vendor_sample_workflow_requests'),'pg_class') IS DISTINCT FROM 'HARMAS two-action samples 202611140001' THEN RAISE EXCEPTION 'Tabel workflow tidak dikenal'; END IF;
 FOREACH sig IN ARRAY ARRAY['vendor_sample_workflow_access(text)','vendor_sample_workflow_immutable()','vendor_assign_sample(uuid,jsonb,uuid,timestamptz)','vendor_complete_sample(uuid,jsonb,uuid,timestamptz)','vendor_create_assigned_ofissio_sample(uuid,jsonb,jsonb,uuid)'] LOOP
  IF to_regprocedure('public.'||sig) IS NOT NULL AND obj_description(to_regprocedure('public.'||sig),'pg_proc') IS DISTINCT FROM 'HARMAS two-action samples 202611140001' THEN RAISE EXCEPTION 'Fungsi workflow tidak dikenal: %',sig; END IF;
 END LOOP;
 IF EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename='vendor_sample_workflow_requests' AND policyname<>'Vendor workflow own requests') THEN RAISE EXCEPTION 'Policy workflow tidak dikenal'; END IF;
END $gate$;

CREATE TABLE IF NOT EXISTS public.vendor_sample_workflow_requests(
 request_id uuid PRIMARY KEY,action text NOT NULL CHECK(action IN ('ASSIGN','RESULT')),
 sample_id uuid NOT NULL REFERENCES public.vendor_samples(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES public.user_profiles(id),payload jsonb NOT NULL,
 result_id uuid REFERENCES public.vendor_sample_qc_runs(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((action='ASSIGN' AND result_id IS NULL) OR (action='RESULT' AND result_id IS NOT NULL))
);
COMMENT ON TABLE public.vendor_sample_workflow_requests IS 'HARMAS two-action samples 202611140001';
ALTER TABLE public.vendor_sample_workflow_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_sample_workflow_requests FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.vendor_sample_workflow_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.vendor_sample_workflow_access(p_module text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT p_module IN ('vendor_samples','vendor_qc') AND EXISTS(
  SELECT FROM public.user_profiles p JOIN public.roles r ON r.id=p.role_id
  WHERE p.auth_user_id=auth.uid() AND p.account_status='ACTIVE' AND r.role_name IN ('sourcing','hrd','super_admin')
  AND (r.role_name='super_admin' OR EXISTS(SELECT FROM public.role_permissions rp WHERE rp.role_id=p.role_id AND rp.module_key=p_module AND rp.can_access)));
$$;
REVOKE ALL ON FUNCTION public.vendor_sample_workflow_access(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vendor_sample_workflow_access(text) TO authenticated;
COMMENT ON FUNCTION public.vendor_sample_workflow_access(text) IS 'HARMAS two-action samples 202611140001';
DROP POLICY IF EXISTS "Vendor workflow own requests" ON public.vendor_sample_workflow_requests;
CREATE POLICY "Vendor workflow own requests" ON public.vendor_sample_workflow_requests FOR SELECT TO authenticated
 USING(actor_id=public.my_profile_id() AND public.vendor_sample_workflow_access(CASE WHEN action='RESULT' THEN 'vendor_qc' ELSE 'vendor_samples' END));

CREATE OR REPLACE FUNCTION public.vendor_sample_workflow_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF TG_OP<>'INSERT' OR current_user NOT IN ('postgres','supabase_admin') THEN RAISE EXCEPTION 'Bukti permintaan workflow tidak dapat dimanipulasi' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.vendor_sample_workflow_immutable() FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.vendor_sample_workflow_immutable() IS 'HARMAS two-action samples 202611140001';
DROP TRIGGER IF EXISTS trg_vendor_sample_workflow_immutable ON public.vendor_sample_workflow_requests;
CREATE TRIGGER trg_vendor_sample_workflow_immutable BEFORE INSERT OR UPDATE OR DELETE ON public.vendor_sample_workflow_requests FOR EACH ROW EXECUTE FUNCTION public.vendor_sample_workflow_immutable();

CREATE OR REPLACE FUNCTION public.vendor_assign_sample(p_request_id uuid,p_payload jsonb,p_sample_id uuid DEFAULT NULL,p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS public.vendor_samples LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor uuid:=public.my_profile_id(); s public.vendor_samples%ROWTYPE; previous public.vendor_sample_workflow_requests%ROWTYPE; identity jsonb;
BEGIN
 IF NOT public.vendor_sample_workflow_access('vendor_samples') OR actor IS NULL THEN RAISE EXCEPTION 'Akses penugasan sampel ditolak' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR EXISTS(SELECT FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('candidate_id','sample_type','product_code','brief','material_source','quantity','unit','cost','assigned_at','target_date','internal_pic_id','notes','revision_note','related_sample_id')) THEN RAISE EXCEPTION 'Field penugasan tidak valid' USING ERRCODE='22023'; END IF;
 identity:=jsonb_build_object('sample_id',p_sample_id,'expected_updated_at',p_expected_updated_at,'sample',p_payload);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,611140001));
 SELECT * INTO previous FROM public.vendor_sample_workflow_requests WHERE request_id=p_request_id;
 IF FOUND THEN
  IF previous.actor_id<>actor OR previous.action<>'ASSIGN' OR previous.payload IS DISTINCT FROM identity THEN RAISE EXCEPTION 'Permintaan sudah digunakan dengan data berbeda' USING ERRCODE='40001'; END IF;
  SELECT * INTO s FROM public.vendor_samples WHERE id=previous.sample_id; RETURN s;
 END IF;
 IF p_sample_id IS NULL THEN
  INSERT INTO public.vendor_samples(id,candidate_id,sample_type,product_code,brief,material_source,quantity,unit,cost,assigned_at,target_date,internal_pic_id,notes,revision_note,related_sample_id,status,created_by,updated_by)
  VALUES(p_request_id,(p_payload->>'candidate_id')::uuid,p_payload->>'sample_type',p_payload->>'product_code',p_payload->>'brief',p_payload->>'material_source',(p_payload->>'quantity')::numeric,p_payload->>'unit',(p_payload->>'cost')::numeric,(p_payload->>'assigned_at')::timestamptz,(p_payload->>'target_date')::date,(p_payload->>'internal_pic_id')::uuid,p_payload->>'notes',p_payload->>'revision_note',(p_payload->>'related_sample_id')::uuid,'BRIEF_DIBUAT',actor,actor) RETURNING * INTO s;
 ELSE
  IF EXISTS(SELECT FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('assigned_at','target_date','internal_pic_id')) THEN RAISE EXCEPTION 'Penugasan draft hanya menerima tanggal, target dan PIC'; END IF;
  SELECT * INTO s FROM public.vendor_samples WHERE id=p_sample_id FOR UPDATE;
  IF NOT FOUND OR s.status<>'BRIEF_DIBUAT' THEN RAISE EXCEPTION 'Draft tidak tersedia untuk ditugaskan' USING ERRCODE='40001'; END IF;
  IF p_expected_updated_at IS NULL OR s.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Sampel sudah berubah; muat ulang' USING ERRCODE='40001'; END IF;
 END IF;
 UPDATE public.vendor_samples SET assigned_at=(p_payload->>'assigned_at')::timestamptz,target_date=(p_payload->>'target_date')::date,internal_pic_id=(p_payload->>'internal_pic_id')::uuid,status='DITUGASKAN' WHERE id=s.id RETURNING * INTO s;
 IF s.assigned_at>now()+interval '5 minutes' THEN RAISE EXCEPTION 'Waktu penugasan belum terjadi'; END IF;
 INSERT INTO public.vendor_sample_workflow_requests(request_id,action,sample_id,actor_id,payload) VALUES(p_request_id,'ASSIGN',s.id,actor,identity);
 RETURN s;
END $$;
REVOKE ALL ON FUNCTION public.vendor_assign_sample(uuid,jsonb,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vendor_assign_sample(uuid,jsonb,uuid,timestamptz) TO authenticated;
COMMENT ON FUNCTION public.vendor_assign_sample(uuid,jsonb,uuid,timestamptz) IS 'HARMAS two-action samples 202611140001';

CREATE OR REPLACE FUNCTION public.vendor_complete_sample(p_sample_id uuid,p_payload jsonb,p_request_id uuid,p_expected_updated_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor uuid:=public.my_profile_id(); s public.vendor_samples%ROWTYPE; previous public.vendor_sample_workflow_requests%ROWTYPE; identity jsonb; received timestamptz; inspected timestamptz; qid uuid; prior_inspected timestamptz;
BEGIN
 IF NOT public.vendor_sample_workflow_access('vendor_qc') OR NOT public.vendor_sample_workflow_access('vendor_samples') OR actor IS NULL THEN RAISE EXCEPTION 'Akses penugasan dan input QC diperlukan' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_expected_updated_at IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR EXISTS(SELECT FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('received_at','inspector_name','inspector_employee_id','inspected_at','parameter_scores','pass_mark','decision','findings','required_fixes','revision_due','photos','document_path','notes','reinspection_note','expected_rubric')) THEN RAISE EXCEPTION 'Field hasil sampel tidak valid' USING ERRCODE='22023'; END IF;
 identity:=jsonb_build_object('sample_id',p_sample_id,'expected_updated_at',p_expected_updated_at,'result',p_payload);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,611140001));
 SELECT * INTO previous FROM public.vendor_sample_workflow_requests WHERE request_id=p_request_id;
 IF FOUND THEN
  IF previous.actor_id<>actor OR previous.action<>'RESULT' OR previous.payload IS DISTINCT FROM identity THEN RAISE EXCEPTION 'Permintaan sudah digunakan dengan data berbeda' USING ERRCODE='40001'; END IF;
  RETURN previous.result_id;
 END IF;
 SELECT * INTO s FROM public.vendor_samples WHERE id=p_sample_id FOR UPDATE;
 IF NOT FOUND OR s.status NOT IN ('DITUGASKAN','DIKERJAKAN','SAMPEL_DITERIMA','SEDANG_QC','PERLU_REVISI') THEN RAISE EXCEPTION 'Sampel tidak tersedia untuk pencatatan hasil' USING ERRCODE='40001'; END IF;
 IF s.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Sampel sudah berubah; muat ulang' USING ERRCODE='40001'; END IF;
 received:=(p_payload->>'received_at')::timestamptz; inspected:=(p_payload->>'inspected_at')::timestamptz;
 IF received IS NULL OR inspected IS NULL OR received<s.assigned_at OR received>inspected OR received>now()+interval '5 minutes' THEN RAISE EXCEPTION 'Konfirmasi waktu penerimaan aktual sebelum pemeriksaan'; END IF;
 IF s.status='PERLU_REVISI' THEN
  SELECT inspected_at INTO prior_inspected FROM public.vendor_sample_qc_runs WHERE sample_id=s.id ORDER BY run_no DESC LIMIT 1;
  IF received<prior_inspected OR inspected<=prior_inspected OR length(coalesce(btrim(p_payload->>'reinspection_note'),''))<5 THEN RAISE EXCEPTION 'Isi penerimaan ulang dan catatan revisi setelah QC sebelumnya'; END IF;
 ELSIF s.received_at IS NOT NULL AND received IS DISTINCT FROM s.received_at THEN RAISE EXCEPTION 'Waktu penerimaan yang sudah tercatat tidak boleh diganti melalui hasil QC';
 END IF;
 -- Receipt is explicitly confirmed in the result form. No fictitious start-work
 -- event is inserted. The existing audit records this batched transition.
 UPDATE public.vendor_samples SET status='SEDANG_QC',received_at=received,revision_note=CASE WHEN s.status='PERLU_REVISI' THEN p_payload->>'reinspection_note' ELSE revision_note END WHERE id=s.id;
 qid:=public.vendor_record_sample_qc(s.id,p_payload-'received_at',NULL,NULL);
 INSERT INTO public.vendor_sample_workflow_requests(request_id,action,sample_id,actor_id,payload,result_id) VALUES(p_request_id,'RESULT',s.id,actor,identity,qid);
 RETURN qid;
END $$;
REVOKE ALL ON FUNCTION public.vendor_complete_sample(uuid,jsonb,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vendor_complete_sample(uuid,jsonb,uuid,timestamptz) TO authenticated;
COMMENT ON FUNCTION public.vendor_complete_sample(uuid,jsonb,uuid,timestamptz) IS 'HARMAS two-action samples 202611140001';

CREATE OR REPLACE FUNCTION public.vendor_create_assigned_ofissio_sample(p_actor_auth_id uuid,p_sample jsonb,p_reference jsonb,p_request_id uuid)
RETURNS public.vendor_samples LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s public.vendor_samples%ROWTYPE; existed boolean;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Hanya backend terverifikasi' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_sample->>'received_at' IS NOT NULL THEN RAISE EXCEPTION 'Penugasan belum mencatat penerimaan'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,611110003));
 existed:=EXISTS(SELECT FROM public.vendor_sample_product_references WHERE sample_id=p_request_id);
 s:=public.vendor_create_ofissio_sample(p_actor_auth_id,p_sample,p_reference,p_request_id);
 IF NOT existed THEN
  IF s.assigned_at>now()+interval '5 minutes' THEN RAISE EXCEPTION 'Waktu penugasan belum terjadi'; END IF;
  UPDATE public.vendor_samples SET status='DITUGASKAN' WHERE id=s.id RETURNING * INTO s;
 END IF;
 RETURN s;
END $$;
REVOKE ALL ON FUNCTION public.vendor_create_assigned_ofissio_sample(uuid,jsonb,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vendor_create_assigned_ofissio_sample(uuid,jsonb,jsonb,uuid) TO service_role;
COMMENT ON FUNCTION public.vendor_create_assigned_ofissio_sample(uuid,jsonb,jsonb,uuid) IS 'HARMAS two-action samples 202611140001';
NOTIFY pgrst, 'reload schema';
COMMIT;
