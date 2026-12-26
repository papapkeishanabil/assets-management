BEGIN;
ALTER TABLE public.asset_photos ADD COLUMN IF NOT EXISTS qr_public_approved boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.asset_photo_public_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF (TG_OP='INSERT' AND NEW.qr_public_approved)
 OR (TG_OP='UPDATE' AND (NEW.qr_public_approved IS DISTINCT FROM OLD.qr_public_approved
   OR (OLD.qr_public_approved AND (NEW.photo_url IS DISTINCT FROM OLD.photo_url OR NEW.asset_id IS DISTINCT FROM OLD.asset_id)))) THEN
  IF NOT(coalesce(auth.role()='service_role',false) OR current_user IN('postgres','supabase_admin')
    OR public.is_app_role(ARRAY['hrd','super_admin'])) THEN
   RAISE EXCEPTION 'DITOLAK: persetujuan foto QR publik memerlukan HRD/Super Admin';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS asset_photo_public_guard ON public.asset_photos;
CREATE TRIGGER asset_photo_public_guard BEFORE INSERT OR UPDATE ON public.asset_photos
FOR EACH ROW EXECUTE FUNCTION public.asset_photo_public_guard();
CREATE OR REPLACE FUNCTION public.asset_storage_reference_path(p_url text,p_bucket text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE raw text; decoded text;
BEGIN
 IF p_url !~ '^https://uwlxkwyauxwewoexfgwi[.]supabase[.]co/storage/v1/object/(public|sign|authenticated)/' THEN RETURN NULL; END IF;
 raw:=substring(split_part(p_url,'?',1) from '/storage/v1/object/(?:public|sign|authenticated)/'||p_bucket||'/(.+)$');
 IF raw IS NULL OR raw ~ '%(?![0-9a-fA-F]{2})' THEN RETURN NULL; END IF;
 SELECT convert_from(decode(string_agg(CASE WHEN left(token[1],1)='%' THEN substr(token[1],2,2)
 ELSE encode(convert_to(token[1],'UTF8'),'hex') END,'' ORDER BY ord),'hex'),'UTF8') INTO decoded
 FROM regexp_matches(raw,'(%[0-9a-fA-F]{2}|.)','g') WITH ORDINALITY AS parts(token,ord);
 IF decoded ~ '(^|/)[.][.]?(/|$)' OR position(chr(92) in decoded)>0 THEN RETURN NULL; END IF;
 RETURN decoded;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END;
$$;
CREATE OR REPLACE FUNCTION public.asset_storage_read(p_bucket text,p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT public.asset_internal_active() AND CASE p_bucket
 WHEN 'employee-photos' THEN public.asset_can_employee_personal() OR EXISTS(
  SELECT 1 FROM public.employees e WHERE public.asset_storage_reference_path(e.photo_url,p_bucket)=p_name)
 WHEN 'assets' THEN public.asset_has_module('assets')
 WHEN 'inspection-photos' THEN public.asset_has_module('inspections')
 WHEN 'maintenance-photos' THEN public.asset_has_module('maintenance_executions')
   OR public.asset_has_module('maintenance_drafts') OR public.asset_has_module('maintenance_schedules')
   OR public.asset_has_module('assets') OR public.asset_has_module('vendor_followups')
 WHEN 'ppm-documents' THEN public.asset_has_module('ppm')
 ELSE false END;
$$;
CREATE OR REPLACE FUNCTION public.asset_storage_write(p_bucket text,p_name text,p_owner text,p_delete boolean) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT public.asset_internal_active() AND CASE
 WHEN p_bucket='employee-photos' THEN public.is_salary_manager()
 ELSE public.asset_storage_read(p_bucket,p_name) AND (public.is_app_role(ARRAY['hrd','super_admin']) OR
   CASE WHEN p_delete THEN p_owner=auth.uid()::text
   ELSE split_part(p_name,'/',1)=auth.uid()::text AND p_owner=auth.uid()::text END) END;
$$;
-- Whole-bucket public delivery cannot enforce per-object QR consent; QR gateway signs only approved photos.
-- Privacy flags switch only in the final access-cutover migration.
CREATE OR REPLACE FUNCTION public.get_public_asset_by_qr(p_token uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('asset_code',a.asset_code,'asset_name',a.asset_name,'brand',a.brand,'model',a.model,
 'category_name',c.category_name,'condition_name',cond.condition_name,'status_name',s.status_name,'is_active',a.is_active)
 FROM public.assets a LEFT JOIN public.asset_categories c ON c.id=a.category_id
 LEFT JOIN public.asset_conditions cond ON cond.id=a.condition_id LEFT JOIN public.asset_statuses s ON s.id=a.status_id
 WHERE a.qr_token=p_token LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.asset_qr_photo_ref(p_token uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.photo_url FROM public.asset_photos p JOIN public.assets a ON a.id=p.asset_id
 WHERE a.qr_token=p_token AND p.qr_public_approved IS TRUE AND auth.role()='service_role'
 ORDER BY p.is_primary DESC,p.created_at,p.id LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.asset_qr_photo_ref(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.asset_qr_photo_ref(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.get_public_asset_by_qr(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_asset_by_qr(uuid) TO anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.asset_photo_public_guard() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.asset_storage_read(text,text),public.asset_storage_write(text,text,text,boolean),public.asset_storage_reference_path(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.asset_storage_read(text,text),public.asset_storage_write(text,text,text,boolean),public.asset_storage_reference_path(text,text) TO anon,authenticated,service_role;
COMMIT;
