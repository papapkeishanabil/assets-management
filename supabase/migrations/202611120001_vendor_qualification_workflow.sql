-- Automatic pre-decision qualification + explicit, audited submission.
-- Additive: no existing functions/policies are replaced and no existing rows backfilled.
BEGIN;
DO $$ DECLARE name text; BEGIN
 IF to_regprocedure('public.vendor_phase5_state(uuid)') IS NULL THEN RAISE EXCEPTION 'Fase 5 wajib terpasang'; END IF;
 IF to_regclass('public.vendor_qualification_requests') IS NOT NULL AND obj_description(to_regclass('public.vendor_qualification_requests'),'pg_class') IS DISTINCT FROM 'HARMAS qualification workflow 202611120001' THEN RAISE EXCEPTION 'Objek pengajuan tidak dikenal'; END IF;
 IF EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename='vendor_qualification_requests' AND policyname<>'Vendor qualification requests read') THEN RAISE EXCEPTION 'Policy pengajuan tidak dikenal'; END IF;
 FOR name IN SELECT unnest(ARRAY['vendor_qualification_access(boolean)','vendor_qualification_request_guard()','vendor_qualification_candidate_guard()','vendor_qualification_state(uuid)','vendor_qualification_sync(uuid)','vendor_qualification_event()','vendor_qualification_status(uuid)','vendor_refresh_qualification(uuid)','vendor_submit_qualification(uuid,timestamp with time zone,text,uuid)','vendor_qualification_queue(uuid,uuid)']) LOOP
  IF to_regprocedure('public.'||name) IS NOT NULL AND obj_description(to_regprocedure('public.'||name),'pg_proc') IS DISTINCT FROM 'HARMAS qualification workflow 202611120001' THEN RAISE EXCEPTION 'Fungsi pengajuan tidak dikenal: %',name; END IF;
 END LOOP;
 IF EXISTS(SELECT FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgname LIKE 'trg_vendor_qualification_%' AND obj_description(t.oid,'pg_trigger') IS DISTINCT FROM 'HARMAS qualification workflow 202611120001') THEN RAISE EXCEPTION 'Trigger pengajuan tidak dikenal'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.vendor_qualification_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL UNIQUE,
 candidate_id uuid NOT NULL REFERENCES public.vendor_candidates(id) ON DELETE RESTRICT,
 submitted_by uuid NOT NULL REFERENCES public.user_profiles(id),submitted_at timestamptz NOT NULL,
 basis_token text NOT NULL CHECK(basis_token ~ '^[a-f0-9]{64}$'),basis_snapshot jsonb NOT NULL,
 invalidated_at timestamptz,invalidated_by uuid REFERENCES public.user_profiles(id),invalidation_reason text,
 CHECK((invalidated_at IS NULL AND invalidated_by IS NULL AND invalidation_reason IS NULL) OR (invalidated_at IS NOT NULL AND length(invalidation_reason)>=10))
);
COMMENT ON TABLE public.vendor_qualification_requests IS 'HARMAS qualification workflow 202611120001';
CREATE UNIQUE INDEX IF NOT EXISTS idx_vendor_qualification_request_active ON public.vendor_qualification_requests(candidate_id) WHERE invalidated_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_vendor_qualification_request_history ON public.vendor_qualification_requests(candidate_id,submitted_at DESC,id);
ALTER TABLE public.vendor_qualification_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_qualification_requests FROM PUBLIC,anon,authenticated;
REVOKE SELECT(basis_snapshot) ON public.vendor_qualification_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,request_id,candidate_id,submitted_by,submitted_at,basis_token,invalidated_at,invalidated_by,invalidation_reason) ON public.vendor_qualification_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.vendor_qualification_access(p_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT public.is_app_role(CASE WHEN p_write THEN ARRAY['sourcing','hrd','super_admin'] ELSE ARRAY['sourcing','hrd','super_admin','direksi'] END)
 AND (public.is_app_role(ARRAY['super_admin']) OR EXISTS(SELECT FROM public.user_profiles p JOIN public.role_permissions r ON r.role_id=p.role_id WHERE p.auth_user_id=auth.uid() AND p.account_status='ACTIVE' AND r.can_access AND (r.module_key='vendor_management' OR (NOT p_write AND r.module_key='vendor_approval'))));
$$;
REVOKE ALL ON FUNCTION public.vendor_qualification_access(boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.vendor_qualification_access(boolean) TO authenticated;
DROP POLICY IF EXISTS "Vendor qualification requests read" ON public.vendor_qualification_requests;
CREATE POLICY "Vendor qualification requests read" ON public.vendor_qualification_requests FOR SELECT TO authenticated USING(public.vendor_qualification_access(false));

CREATE OR REPLACE FUNCTION public.vendor_qualification_request_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF TG_OP='DELETE' OR NOT coalesce(current_user IN ('postgres','supabase_admin') OR auth.role()='service_role',false) THEN RAISE EXCEPTION 'Pengajuan permanen; gunakan tindakan pengajuan tervalidasi' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND (OLD.invalidated_at IS NOT NULL OR NEW.invalidated_at IS NULL OR (to_jsonb(NEW)-ARRAY['invalidated_at','invalidated_by','invalidation_reason']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['invalidated_at','invalidated_by','invalidation_reason'])) THEN RAISE EXCEPTION 'Identitas dan bukti pengajuan tidak dapat diubah' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.vendor_qualification_candidate_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE trusted boolean:=coalesce(current_user IN ('postgres','supabase_admin') OR auth.role()='service_role',false);
BEGIN
 IF NOT trusted AND ((TG_OP='INSERT' AND NEW.qualification_status<>'PROSPECT') OR (TG_OP='UPDATE' AND NEW.qualification_status IS DISTINCT FROM OLD.qualification_status)) THEN RAISE EXCEPTION 'Kelayakan mengikuti evaluasi; gunakan Ajukan Persetujuan atau Catat Keputusan' USING ERRCODE='42501'; END IF;
 IF NEW.qualification_status='PROSPECT' AND NEW.archived_at IS NULL AND NEW.vendor_id IS NULL AND NEW.operational_status='NOT_ACTIVE' AND NEW.process_stage IN ('PROFILE_VERIFICATION','SITE_VERIFICATION','SAMPLE_ASSIGNED','SAMPLE_IN_PROGRESS','SAMPLE_RECEIVED','QC_REVIEW','SAMPLE_REVISION','AWAITING_APPROVAL') THEN NEW.qualification_status:='UNDER_EVALUATION'; END IF;
 RETURN NEW;
END $$;

-- Internal, no client EXECUTE. Return only checklist/next action, not the private basis snapshot.
CREATE OR REPLACE FUNCTION public.vendor_qualification_state(p_candidate_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE c public.vendor_candidates%ROWTYPE;s jsonb;r public.vendor_qualification_requests%ROWTYPE;ready boolean;pending boolean;working boolean;status text;action text;
BEGIN
 SELECT * INTO c FROM public.vendor_candidates WHERE id=p_candidate_id; IF NOT FOUND THEN RAISE EXCEPTION 'Kandidat tidak ditemukan' USING ERRCODE='P0002'; END IF;
 s:=public.vendor_phase5_state(c.id);
 SELECT * INTO r FROM public.vendor_qualification_requests WHERE candidate_id=c.id ORDER BY submitted_at DESC,id DESC LIMIT 1;
 ready:=jsonb_array_length(s->'missing_checks')=0;
 pending:=r.id IS NOT NULL AND r.invalidated_at IS NULL AND r.basis_token=s->>'basis_token' AND ready;
 working:=c.qualification_status IN ('UNDER_EVALUATION','PENDING_APPROVAL') OR c.process_stage IN ('PROFILE_VERIFICATION','SITE_VERIFICATION','SAMPLE_ASSIGNED','SAMPLE_IN_PROGRESS','SAMPLE_RECEIVED','QC_REVIEW','SAMPLE_REVISION','AWAITING_APPROVAL') OR c.capacity_qty IS NOT NULL OR c.lead_time_days IS NOT NULL OR c.indicative_price IS NOT NULL OR nullif(btrim(c.moq),'') IS NOT NULL OR nullif(btrim(c.payment_term),'') IS NOT NULL OR c.legal_status IN ('PROSES_VERIFIKASI','LENGKAP','TIDAK_LENGKAP') OR EXISTS(SELECT FROM public.vendor_samples WHERE candidate_id=c.id) OR EXISTS(SELECT FROM public.vendor_locations WHERE candidate_id=c.id);
 status:=CASE WHEN c.qualification_status IN ('APPROVED','RESERVE','REJECTED','FROZEN') OR c.vendor_id IS NOT NULL OR c.operational_status<>'NOT_ACTIVE' OR c.archived_at IS NOT NULL THEN c.qualification_status WHEN pending THEN 'PENDING_APPROVAL' WHEN working THEN 'UNDER_EVALUATION' ELSE 'PROSPECT' END;
 action:=CASE WHEN c.archived_at IS NOT NULL THEN 'ARCHIVED' WHEN status IN ('APPROVED','RESERVE','REJECTED','FROZEN') OR c.vendor_id IS NOT NULL OR c.operational_status<>'NOT_ACTIVE' THEN 'FINAL' WHEN pending THEN 'WAIT_DECISION' WHEN ready THEN 'SUBMIT' ELSE 'COMPLETE_EVIDENCE' END;
 RETURN (s-'basis')||jsonb_build_object('qualification_status',status,'stored_qualification_status',c.qualification_status,'process_stage',c.process_stage,'next_action',action,'ready_to_submit',action='SUBMIT','submission',CASE WHEN r.id IS NULL THEN NULL ELSE jsonb_build_object('id',r.id,'submitted_by',r.submitted_by,'submitted_at',r.submitted_at,'invalidated_at',r.invalidated_at,'invalidation_reason',r.invalidation_reason) END);
END $$;
CREATE OR REPLACE FUNCTION public.vendor_qualification_sync(p_candidate_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE c public.vendor_candidates%ROWTYPE;s jsonb;r public.vendor_qualification_requests%ROWTYPE;actor uuid:=public.my_profile_id();
BEGIN
 SELECT * INTO c FROM public.vendor_candidates WHERE id=p_candidate_id FOR UPDATE;
 IF NOT FOUND OR c.archived_at IS NOT NULL OR c.vendor_id IS NOT NULL OR c.operational_status<>'NOT_ACTIVE' OR c.qualification_status IN ('APPROVED','RESERVE','REJECTED','FROZEN') THEN RETURN; END IF;
 s:=public.vendor_qualification_state(c.id);
 SELECT * INTO r FROM public.vendor_qualification_requests WHERE candidate_id=c.id AND invalidated_at IS NULL;
 IF FOUND AND (r.basis_token IS DISTINCT FROM s->>'basis_token' OR jsonb_array_length(s->'missing_checks')>0) THEN
  UPDATE public.vendor_qualification_requests SET invalidated_at=clock_timestamp(),invalidated_by=actor,invalidation_reason='Bukti penilaian berubah; lengkapi dan ajukan ulang.' WHERE id=r.id;
  INSERT INTO public.vendor_activity_logs(candidate_id,entity_table,entity_id,action,old_values,new_values,actor_id) VALUES(c.id,'vendor_qualification_requests',r.id,'approval_submission_invalidated',jsonb_build_object('submitted_at',r.submitted_at),jsonb_build_object('reason','Bukti penilaian berubah; lengkapi dan ajukan ulang.'),actor);
  s:=public.vendor_qualification_state(c.id);
 END IF;
 IF c.qualification_status IS DISTINCT FROM s->>'qualification_status' THEN UPDATE public.vendor_candidates SET qualification_status=s->>'qualification_status',updated_by=coalesce(actor,updated_by) WHERE id=c.id; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.vendor_qualification_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE candidate uuid;previous_candidate uuid;row_data jsonb:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
BEGIN
 IF TG_TABLE_NAME='vendor_candidates' THEN candidate:=(row_data->>'id')::uuid;
 ELSIF TG_TABLE_NAME='vendor_location_photos' THEN SELECT candidate_id INTO candidate FROM public.vendor_locations WHERE id=(row_data->>'location_id')::uuid;
 ELSE candidate:=(row_data->>'candidate_id')::uuid; END IF;
 IF TG_OP='UPDATE' THEN
  IF TG_TABLE_NAME='vendor_candidates' THEN previous_candidate:=OLD.id;
  ELSIF TG_TABLE_NAME='vendor_location_photos' THEN SELECT candidate_id INTO previous_candidate FROM public.vendor_locations WHERE id=OLD.location_id;
  ELSE previous_candidate:=OLD.candidate_id; END IF;
 END IF;
 FOR candidate IN SELECT DISTINCT value FROM unnest(ARRAY[candidate,previous_candidate]) value WHERE value IS NOT NULL ORDER BY value LOOP PERFORM public.vendor_qualification_sync(candidate); END LOOP;
 RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.vendor_qualification_status(p_candidate_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT public.vendor_qualification_access(false) THEN RAISE EXCEPTION 'Akses alur kelayakan ditolak' USING ERRCODE='42501'; END IF;
 RETURN public.vendor_qualification_state(p_candidate_id);
END $$;
-- Normal application action: reconciles a legacy candidate when a writer opens/refreshes detail.
-- Migration itself never backfills. Storage deletion is also detected during this explicit refresh.
CREATE OR REPLACE FUNCTION public.vendor_refresh_qualification(p_candidate_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT public.vendor_qualification_access(true) THEN RAISE EXCEPTION 'Akses pembaruan alur ditolak' USING ERRCODE='42501'; END IF;
 PERFORM public.vendor_qualification_sync(p_candidate_id); RETURN public.vendor_qualification_state(p_candidate_id);
END $$;
CREATE OR REPLACE FUNCTION public.vendor_submit_qualification(p_candidate_id uuid,p_expected_updated_at timestamptz,p_basis_token text,p_request_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE c public.vendor_candidates%ROWTYPE;s jsonb;r public.vendor_qualification_requests%ROWTYPE;actor uuid:=public.my_profile_id();
BEGIN
 IF NOT public.vendor_qualification_access(true) OR actor IS NULL THEN RAISE EXCEPTION 'Pengajuan hanya petugas berwenang' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'ID permintaan wajib'; END IF;
 -- Same lock ordering as decision/activation, before the candidate row lock.
 LOCK TABLE public.vendors IN SHARE MODE;
 LOCK TABLE public.vendor_contacts,public.vendor_locations,public.vendor_location_photos,public.vendor_samples,public.vendor_sample_qc_runs IN SHARE MODE;
 SELECT * INTO c FROM public.vendor_candidates WHERE id=p_candidate_id FOR UPDATE;
 IF NOT FOUND OR c.archived_at IS NOT NULL OR c.vendor_id IS NOT NULL OR c.operational_status<>'NOT_ACTIVE' OR c.qualification_status IN ('APPROVED','RESERVE','REJECTED','FROZEN') THEN RAISE EXCEPTION 'Kandidat tidak tersedia untuk pengajuan'; END IF;
 SELECT * INTO r FROM public.vendor_qualification_requests WHERE request_id=p_request_id;
 IF FOUND THEN IF r.candidate_id<>c.id OR r.submitted_by<>actor OR r.basis_token IS DISTINCT FROM p_basis_token THEN RAISE EXCEPTION 'ID permintaan dipakai untuk pengajuan berbeda'; END IF; RETURN r.id; END IF;
 s:=public.vendor_phase5_state(c.id);
 IF c.updated_at IS DISTINCT FROM p_expected_updated_at OR s->>'basis_token' IS DISTINCT FROM p_basis_token THEN RAISE EXCEPTION 'Bukti sudah berubah; muat ulang sebelum mengajukan' USING ERRCODE='40001'; END IF;
 IF jsonb_array_length(s->'missing_checks')>0 THEN RAISE EXCEPTION 'Lengkapi seluruh checklist sebelum mengajukan persetujuan'; END IF;
 PERFORM public.vendor_qualification_sync(c.id);
 SELECT * INTO r FROM public.vendor_qualification_requests WHERE candidate_id=c.id AND invalidated_at IS NULL;
 IF FOUND THEN RETURN r.id; END IF;
 INSERT INTO public.vendor_qualification_requests(request_id,candidate_id,submitted_by,submitted_at,basis_token,basis_snapshot) VALUES(p_request_id,c.id,actor,clock_timestamp(),s->>'basis_token',s->'basis') RETURNING * INTO r;
 INSERT INTO public.vendor_activity_logs(candidate_id,entity_table,entity_id,action,new_values,actor_id) VALUES(c.id,'vendor_qualification_requests',r.id,'approval_submitted',jsonb_build_object('submitted_at',r.submitted_at,'basis_token',r.basis_token),actor);
 PERFORM public.vendor_qualification_sync(c.id); RETURN r.id;
END $$;
CREATE OR REPLACE FUNCTION public.vendor_qualification_queue(p_category_id uuid DEFAULT NULL,p_pic_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.vendor_qualification_access(false) THEN RAISE EXCEPTION 'Akses monitoring kelayakan ditolak' USING ERRCODE='42501'; END IF;
 WITH states AS MATERIALIZED(SELECT c.id,c.candidate_code,c.business_name,public.vendor_qualification_state(c.id) state FROM public.vendor_candidates c WHERE c.archived_at IS NULL AND c.vendor_id IS NULL AND c.operational_status='NOT_ACTIVE' AND c.qualification_status NOT IN ('APPROVED','RESERVE','REJECTED','FROZEN') AND (p_category_id IS NULL OR c.category_id=p_category_id) AND (p_pic_id IS NULL OR c.internal_pic_id=p_pic_id)), priority AS(SELECT * FROM states ORDER BY CASE state->>'next_action' WHEN 'SUBMIT' THEN 0 WHEN 'COMPLETE_EVIDENCE' THEN 1 ELSE 2 END,business_name,id LIMIT 5)
 SELECT jsonb_build_object('ready',(SELECT count(*) FROM states WHERE state->>'next_action'='SUBMIT'),'pending',(SELECT count(*) FROM states WHERE state->>'next_action'='WAIT_DECISION'),'incomplete',(SELECT count(*) FROM states WHERE state->>'next_action'='COMPLETE_EVIDENCE'),'priority',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'candidate_code',candidate_code,'business_name',business_name,'next_action',state->>'next_action','missing_checks',(SELECT coalesce(jsonb_agg(x),'[]') FROM jsonb_array_elements(state->'checks') x WHERE NOT (x->>'passed')::boolean))),'[]') FROM priority)) INTO result;
 RETURN result;
END $$;

DO $$ DECLARE name text; BEGIN
 FOR name IN SELECT unnest(ARRAY['vendor_qualification_access(boolean)','vendor_qualification_request_guard()','vendor_qualification_candidate_guard()','vendor_qualification_state(uuid)','vendor_qualification_sync(uuid)','vendor_qualification_event()','vendor_qualification_status(uuid)','vendor_refresh_qualification(uuid)','vendor_submit_qualification(uuid,timestamp with time zone,text,uuid)','vendor_qualification_queue(uuid,uuid)']) LOOP
  EXECUTE format('COMMENT ON FUNCTION public.%s IS %L',name,'HARMAS qualification workflow 202611120001');
  IF name<>'vendor_qualification_access(boolean)' THEN EXECUTE 'REVOKE ALL ON FUNCTION public.'||name||' FROM PUBLIC,anon,authenticated'; END IF;
 END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.vendor_qualification_status(uuid),public.vendor_refresh_qualification(uuid),public.vendor_submit_qualification(uuid,timestamptz,text,uuid),public.vendor_qualification_queue(uuid,uuid) TO authenticated;
DROP TRIGGER IF EXISTS trg_vendor_qualification_request_guard ON public.vendor_qualification_requests;
CREATE TRIGGER trg_vendor_qualification_request_guard BEFORE INSERT OR UPDATE OR DELETE ON public.vendor_qualification_requests FOR EACH ROW EXECUTE FUNCTION public.vendor_qualification_request_guard();
DROP TRIGGER IF EXISTS trg_vendor_qualification_candidate_guard ON public.vendor_candidates;
CREATE TRIGGER trg_vendor_qualification_candidate_guard BEFORE INSERT OR UPDATE ON public.vendor_candidates FOR EACH ROW EXECUTE FUNCTION public.vendor_qualification_candidate_guard();
DROP TRIGGER IF EXISTS trg_vendor_qualification_candidate_insert ON public.vendor_candidates;
CREATE TRIGGER trg_vendor_qualification_candidate_insert AFTER INSERT ON public.vendor_candidates FOR EACH ROW EXECUTE FUNCTION public.vendor_qualification_event();
DROP TRIGGER IF EXISTS trg_vendor_qualification_candidate_change ON public.vendor_candidates;
CREATE TRIGGER trg_vendor_qualification_candidate_change AFTER UPDATE ON public.vendor_candidates FOR EACH ROW WHEN ((to_jsonb(OLD)-ARRAY['qualification_status','updated_by','updated_at']) IS DISTINCT FROM (to_jsonb(NEW)-ARRAY['qualification_status','updated_by','updated_at'])) EXECUTE FUNCTION public.vendor_qualification_event();
DO $$ DECLARE name text; BEGIN
 FOREACH name IN ARRAY ARRAY['vendor_contacts','vendor_locations','vendor_location_photos','vendor_samples','vendor_sample_qc_runs'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS trg_vendor_qualification_evidence ON public.%I',name);
  EXECUTE format('CREATE TRIGGER trg_vendor_qualification_evidence AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.vendor_qualification_event()',name);
 END LOOP;
 FOR name IN SELECT t.oid::text FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgname LIKE 'trg_vendor_qualification_%' LOOP EXECUTE format('COMMENT ON TRIGGER %I ON %s IS %L',(SELECT tgname FROM pg_trigger WHERE oid=name::oid),(SELECT tgrelid::regclass FROM pg_trigger WHERE oid=name::oid),'HARMAS qualification workflow 202611120001'); END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
