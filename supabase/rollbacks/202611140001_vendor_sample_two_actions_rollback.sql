-- Preserve request evidence once used. Frontend rollback does not require dropping these additive objects.
BEGIN;
DO $$ DECLARE sig text; BEGIN
 FOREACH sig IN ARRAY ARRAY['vendor_sample_workflow_access(text)','vendor_sample_workflow_immutable()','vendor_assign_sample(uuid,jsonb,uuid,timestamptz)','vendor_complete_sample(uuid,jsonb,uuid,timestamptz)','vendor_create_assigned_ofissio_sample(uuid,jsonb,jsonb,uuid)'] LOOP
  IF to_regprocedure('public.'||sig) IS NOT NULL AND obj_description(to_regprocedure('public.'||sig),'pg_proc') IS DISTINCT FROM 'HARMAS two-action samples 202611140001' THEN RAISE EXCEPTION 'Fungsi workflow tidak dikenal: %',sig; END IF;
 END LOOP;
 IF to_regclass('public.vendor_sample_workflow_requests') IS NOT NULL THEN
  IF obj_description('public.vendor_sample_workflow_requests'::regclass,'pg_class') IS DISTINCT FROM 'HARMAS two-action samples 202611140001' THEN RAISE EXCEPTION 'Tabel workflow tidak dikenal'; END IF;
  IF EXISTS(SELECT FROM public.vendor_sample_workflow_requests) THEN RAISE EXCEPTION 'Bukti workflow sudah terisi; rollback SQL ditolak agar riwayat tidak terhapus'; END IF;
 END IF;
END $$;
DROP FUNCTION IF EXISTS public.vendor_create_assigned_ofissio_sample(uuid,jsonb,jsonb,uuid);
DROP FUNCTION IF EXISTS public.vendor_complete_sample(uuid,jsonb,uuid,timestamptz);
DROP FUNCTION IF EXISTS public.vendor_assign_sample(uuid,jsonb,uuid,timestamptz);
DROP TABLE IF EXISTS public.vendor_sample_workflow_requests;
DROP FUNCTION IF EXISTS public.vendor_sample_workflow_immutable();
DROP FUNCTION IF EXISTS public.vendor_sample_workflow_access(text);
NOTIFY pgrst, 'reload schema';
COMMIT;
