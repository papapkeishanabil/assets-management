-- Candidate only: apply after approved release and fresh verified backup/recovery.
BEGIN;
CREATE OR REPLACE FUNCTION public.asset_internal_active() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_profiles up JOIN public.roles r ON r.id=up.role_id
 WHERE up.auth_user_id=auth.uid() AND up.account_status='ACTIVE');
$$;
CREATE OR REPLACE FUNCTION public.asset_has_module(p_module text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_profiles up JOIN public.roles r ON r.id=up.role_id
 WHERE up.auth_user_id=auth.uid() AND up.account_status='ACTIVE'
 AND (r.role_name='super_admin' OR EXISTS(SELECT 1 FROM public.role_permissions rp
 WHERE rp.role_id=up.role_id AND rp.module_key=p_module AND rp.can_access IS TRUE)));
$$;
CREATE OR REPLACE FUNCTION public.asset_can_employee_personal() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT public.is_salary_manager() OR public.asset_has_module('employee_personal_information');
$$;
-- Replace the legacy reader in place: every existing policy using it now follows role_id.
CREATE OR REPLACE FUNCTION public.get_user_role() RETURNS character varying
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT r.role_name FROM public.user_profiles up JOIN public.roles r ON r.id=up.role_id
 WHERE up.auth_user_id=auth.uid() AND up.account_status='ACTIVE' LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.profiles_guard_admin_fields() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE
 v_trusted boolean := coalesce(auth.role()='service_role',false)
   OR current_user IN('postgres','supabase_admin');
 v_admin boolean := coalesce(public.is_app_role(ARRAY['hrd','super_admin']),false);
 v_role text;
 v_default public.roles.id%TYPE;
BEGIN
 IF TG_OP='INSERT' AND NOT(v_trusted OR v_admin) THEN
  IF auth.uid() IS NULL OR NEW.auth_user_id IS DISTINCT FROM auth.uid()
     OR coalesce(NEW.account_status,'PENDING')<>'PENDING'
     OR NEW.approved_at IS NOT NULL OR NEW.approved_by IS NOT NULL THEN
   RAISE EXCEPTION 'DITOLAK: registrasi profil hanya akun sendiri dengan status PENDING';
  END IF;
  SELECT id INTO v_default FROM public.roles WHERE role_name='pelaksana';
  IF v_default IS NULL OR (NEW.role_id IS NOT NULL AND NEW.role_id IS DISTINCT FROM v_default)
     OR (NEW.role IS NOT NULL AND NEW.role<>'pelaksana') THEN
   RAISE EXCEPTION 'DITOLAK: role registrasi harus pelaksana';
  END IF;
  NEW.role_id:=v_default; NEW.account_status:='PENDING';
 ELSIF TG_OP='UPDATE' AND NOT(v_trusted OR v_admin) THEN
  IF auth.uid() IS NULL OR OLD.auth_user_id IS DISTINCT FROM auth.uid()
     OR NEW.id IS DISTINCT FROM OLD.id OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     OR NEW.role_id IS DISTINCT FROM OLD.role_id OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.account_status IS DISTINCT FROM OLD.account_status
     OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
     OR NEW.approved_by IS DISTINCT FROM OLD.approved_by THEN
   RAISE EXCEPTION 'DITOLAK: kolom administratif profil hanya boleh diubah admin';
  END IF;
 END IF;
 IF NEW.role_id IS NOT NULL THEN
  SELECT role_name INTO v_role FROM public.roles WHERE id=NEW.role_id;
  IF v_role IS NULL THEN RAISE EXCEPTION 'DITOLAK: role_id tidak valid'; END IF;
 END IF;
 IF NEW.account_status='ACTIVE' AND v_role IS NULL THEN
  RAISE EXCEPTION 'DITOLAK: akun ACTIVE harus memiliki role_id yang valid';
 END IF;
 -- Compatibility label only. Never infer authorization from caller-supplied legacy text.
 NEW.role:=v_role;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_profiles_guard_admin_fields ON public.user_profiles;
CREATE TRIGGER trg_profiles_guard_admin_fields BEFORE INSERT OR UPDATE ON public.user_profiles
FOR EACH ROW EXECUTE FUNCTION public.profiles_guard_admin_fields();
-- Synchronize labels without changing role_id, status, passwords, users or grants.
UPDATE public.user_profiles up SET role=r.role_name FROM public.roles r
WHERE r.id=up.role_id AND up.role IS DISTINCT FROM r.role_name;
UPDATE public.user_profiles SET role=NULL WHERE role_id IS NULL AND role IS NOT NULL;
-- One canonical employee table; view owner applies a fixed whitelist and ACTIVE predicate.
CREATE OR REPLACE VIEW public.employee_directory WITH(security_barrier=true) AS
 SELECT e.id,e.employee_code,e.full_name,e.division_id,e.department_id,e.sub_department_id,
 e.work_section_id,e.position,e.position_level,
 (e.is_active IS TRUE AND e.employment_status='ACTIVE') AS is_active,
 CASE WHEN e.photo_url ~ '^https://uwlxkwyauxwewoexfgwi[.]supabase[.]co/storage/v1/object/(public|sign|authenticated)/employee-photos/'
 THEN e.photo_url ELSE NULL END AS photo_url,
 d.division_name,dp.department_name,sd.sub_department_name,ws.section_name AS work_section_name
 FROM public.employees e LEFT JOIN public.divisions d ON d.id=e.division_id
 LEFT JOIN public.departments dp ON dp.id=e.department_id LEFT JOIN public.sub_departments sd ON sd.id=e.sub_department_id
 LEFT JOIN public.employee_work_sections ws ON ws.id=e.work_section_id
 WHERE public.asset_internal_active() OR auth.role()='service_role';
CREATE OR REPLACE VIEW public.employee_contract_links WITH(security_barrier=true) AS
 SELECT e.id,e.linked_user_id FROM public.employees e
 WHERE public.is_salary_manager();
REVOKE ALL ON public.employee_directory,public.employee_contract_links FROM PUBLIC,anon;
GRANT SELECT ON public.employee_directory,public.employee_contract_links TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.asset_internal_active(),public.asset_has_module(text),public.asset_can_employee_personal(),public.get_user_role() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.asset_internal_active(),public.asset_has_module(text),public.asset_can_employee_personal(),public.get_user_role() TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.profiles_guard_admin_fields() FROM PUBLIC,anon;
-- No new role grants: the explicit employee_personal_information permission defaults absent/deny.
COMMIT;
