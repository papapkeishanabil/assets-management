-- Manual only. Preserve submission evidence; refuse destructive rollback once used.
BEGIN;
DO $$ BEGIN IF to_regclass('public.vendor_qualification_requests') IS NOT NULL THEN IF EXISTS(SELECT FROM public.vendor_qualification_requests) THEN RAISE EXCEPTION 'Pengajuan sudah berisi; ekspor/preservasi bukti dan rencanakan rollback sebelum menghapus fitur'; END IF; DROP TRIGGER IF EXISTS trg_vendor_qualification_request_guard ON public.vendor_qualification_requests; END IF; END $$;
DROP TRIGGER IF EXISTS trg_vendor_qualification_candidate_guard ON public.vendor_candidates;
DROP TRIGGER IF EXISTS trg_vendor_qualification_candidate_insert ON public.vendor_candidates;
DROP TRIGGER IF EXISTS trg_vendor_qualification_candidate_change ON public.vendor_candidates;
DO $$ DECLARE name text; BEGIN FOREACH name IN ARRAY ARRAY['vendor_contacts','vendor_locations','vendor_location_photos','vendor_samples','vendor_sample_qc_runs'] LOOP EXECUTE format('DROP TRIGGER IF EXISTS trg_vendor_qualification_evidence ON public.%I',name); END LOOP; END $$;
DROP FUNCTION IF EXISTS public.vendor_qualification_queue(uuid,uuid);
DROP FUNCTION IF EXISTS public.vendor_submit_qualification(uuid,timestamptz,text,uuid);
DROP FUNCTION IF EXISTS public.vendor_refresh_qualification(uuid);
DROP FUNCTION IF EXISTS public.vendor_qualification_status(uuid);
DROP FUNCTION IF EXISTS public.vendor_qualification_event();
DROP FUNCTION IF EXISTS public.vendor_qualification_sync(uuid);
DROP FUNCTION IF EXISTS public.vendor_qualification_state(uuid);
DROP TABLE IF EXISTS public.vendor_qualification_requests;
DROP FUNCTION IF EXISTS public.vendor_qualification_request_guard();
DROP FUNCTION IF EXISTS public.vendor_qualification_candidate_guard();
DROP FUNCTION IF EXISTS public.vendor_qualification_access(boolean);
-- Existing candidate status/history remains valid and is deliberately not rewritten.
NOTIFY pgrst,'reload schema';
COMMIT;
