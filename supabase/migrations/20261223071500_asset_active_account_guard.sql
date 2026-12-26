-- D402 additional candidate. Production execution requires explicit approval.
-- Checkpoint: 700/710 already applied. No replay, master import, role grant or bucket flip.
BEGIN;
DO $precondition$
BEGIN
 IF NOT EXISTS(SELECT FROM supabase_migrations.schema_migrations WHERE version='20261223070000')
 OR NOT EXISTS(SELECT FROM supabase_migrations.schema_migrations WHERE version='20261223071000')
 OR EXISTS(SELECT FROM supabase_migrations.schema_migrations WHERE version IN('20261223071500','20261223072000'))
 OR (SELECT count(*)FROM supabase_migrations.schema_migrations)<>14
 OR (SELECT max(version)FROM supabase_migrations.schema_migrations)<>'20261223071000'
 THEN RAISE EXCEPTION 'D402 ACTIVE: expected post-700/710 and pre-cutover migration checkpoint';END IF;
 IF (SELECT count(*)FROM pg_tables WHERE schemaname='public')<>102 THEN RAISE EXCEPTION 'D402 ACTIVE: table baseline changed';END IF;
 IF (SELECT md5(jsonb_agg(to_jsonb(p)ORDER BY p.schemaname,p.tablename,p.policyname)::text)FROM pg_policies p WHERE p.schemaname IN('public','storage'))NOT IN('5f77641ae0489cf30969e74cf8549321','d0dc1fbec28c88e17d6697c28d57f552')
 THEN RAISE EXCEPTION 'D402 ACTIVE: policy baseline changed';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='asset_internal_active'AND md5(pg_get_functiondef(p.oid))='45843c958913d902acba7e1925678119')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: asset_internal_active';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='asset_has_module'AND md5(pg_get_functiondef(p.oid))='ade83b6ba6375480d33233828ac885f8')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: asset_has_module';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='get_user_role'AND md5(pg_get_functiondef(p.oid))='b75bc9d5a27f318ad635a3230518410c')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: get_user_role';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='is_app_role'AND md5(pg_get_functiondef(p.oid))='8b7994146a722c502c550b329267af1c')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: is_app_role';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='is_salary_manager'AND md5(pg_get_functiondef(p.oid))='d74b83bfa3b7ef071aee86bbc2514cbc')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: is_salary_manager';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='vendor_sample_workflow_access'AND md5(pg_get_functiondef(p.oid))='94c4e9db63bf5e74639234b6a338f5c5')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: vendor_sample_workflow_access';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='profiles_guard_admin_fields'AND md5(pg_get_functiondef(p.oid))='86236935735d77612a7015de61303ef6')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: profiles_guard_admin_fields';END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'AND p.proname='resolve_asset_qr'AND md5(pg_get_functiondef(p.oid))='b8318f2bc8309f3a610bd27561f41a48')THEN RAISE EXCEPTION 'D402 ACTIVE: function precondition changed: resolve_asset_qr';END IF;
END;
$precondition$;

-- Preserve signatures and grants; only narrow canonical helpers to valid ACTIVE roles.
CREATE OR REPLACE FUNCTION public.asset_internal_active() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM public.user_profiles u JOIN public.roles r ON r.id=u.role_id
 WHERE u.auth_user_id=auth.uid()AND u.account_status='ACTIVE'AND r.is_active IS TRUE);
$$;
CREATE OR REPLACE FUNCTION public.asset_has_module(p_module text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT public.asset_internal_active() AND EXISTS(
  SELECT FROM public.user_profiles u JOIN public.roles r ON r.id=u.role_id
  WHERE u.auth_user_id=auth.uid()AND u.account_status='ACTIVE'AND r.is_active IS TRUE
  AND(r.role_name='super_admin'OR EXISTS(SELECT FROM public.role_permissions p WHERE p.role_id=u.role_id AND p.module_key=p_module AND p.can_access IS TRUE)));
$$;
CREATE OR REPLACE FUNCTION public.get_user_role() RETURNS character varying
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT r.role_name FROM public.user_profiles u JOIN public.roles r ON r.id=u.role_id
 WHERE u.auth_user_id=auth.uid()AND u.account_status='ACTIVE'AND r.is_active IS TRUE LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.is_app_role(p_roles text[]) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM public.user_profiles u JOIN public.roles r ON r.id=u.role_id
 WHERE u.auth_user_id=auth.uid()AND u.account_status='ACTIVE'AND r.is_active IS TRUE AND r.role_name=ANY(p_roles));
$$;
-- The unrelated legacy is_user_active() helper is retained unchanged; no permission widening.
-- Preserve native salary roles and vendor workflow permissions; add valid-role condition only.
CREATE OR REPLACE FUNCTION public.is_salary_manager() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM public.user_profiles u JOIN public.roles r ON r.id=u.role_id
 WHERE u.auth_user_id=auth.uid()AND u.account_status='ACTIVE'AND r.is_active IS TRUE
 AND r.role_name IN('super_admin','hrd'));
$$;
CREATE OR REPLACE FUNCTION public.vendor_sample_workflow_access(p_module text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p_module IN('vendor_samples','vendor_qc')AND EXISTS(
 SELECT FROM public.user_profiles u JOIN public.roles r ON r.id=u.role_id
 WHERE u.auth_user_id=auth.uid()AND u.account_status='ACTIVE'AND r.is_active IS TRUE
 AND r.role_name IN('sourcing','hrd','super_admin')
 AND(r.role_name='super_admin'OR EXISTS(SELECT FROM public.role_permissions p
 WHERE p.role_id=u.role_id AND p.module_key=p_module AND p.can_access)));
$$;
CREATE OR REPLACE FUNCTION public.asset_guard_account_active() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT public.asset_internal_active();
$$;
CREATE OR REPLACE FUNCTION public.asset_guard_has_modules(p_modules text[] DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT public.asset_guard_account_active() AND(
  public.is_app_role(ARRAY['super_admin']) OR EXISTS(
   SELECT FROM public.user_profiles u JOIN public.role_permissions p ON p.role_id=u.role_id
   WHERE u.auth_user_id=auth.uid()AND p.can_access IS TRUE AND(
    (p_modules IS NULL AND p.module_key NOT IN('profile','settings')) OR p.module_key=ANY(p_modules))));
$$;
CREATE OR REPLACE FUNCTION public.asset_guard_table_access(p_table text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT CASE p_table
 WHEN 'asset_activity_logs' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_categories' THEN public.asset_guard_has_modules(ARRAY['categories','locations','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_conditions' THEN public.asset_guard_has_modules(ARRAY['categories','locations','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_documents' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_locations' THEN public.asset_guard_has_modules(ARRAY['categories','locations','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_photos' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_responsible_assignments' THEN public.asset_guard_has_modules(ARRAY['asset_responsibles','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard','contracts']::text[])
 WHEN 'asset_responsibles' THEN public.asset_guard_has_modules(ARRAY['asset_responsibles','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard','contracts']::text[])
 WHEN 'asset_service_photos' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_service_records' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'asset_statuses' THEN public.asset_guard_has_modules(ARRAY['categories','locations','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'assets' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'audit_logs' THEN public.asset_guard_has_modules(ARRAY['users','roles','assets','vendor_management','contracts']::text[])
 WHEN 'component_definitions' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'component_specification_definitions' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'contract_reminders' THEN public.asset_guard_has_modules(ARRAY['contracts','contract_types']::text[])
 WHEN 'contract_types' THEN public.asset_guard_has_modules(ARRAY['contracts','contract_types']::text[])
 WHEN 'contracts' THEN public.asset_guard_has_modules(ARRAY['contracts','contract_types']::text[])
 WHEN 'damage_reports' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'departments' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'divisions' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'employee_contract_compensation' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','contracts']::text[])
 WHEN 'employee_position_options' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'employee_salary_history' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','contracts']::text[])
 WHEN 'employee_work_sections' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'employees' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'holidays' THEN public.asset_guard_has_modules(ARRAY['departments','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard','ppm','contracts']::text[])
 WHEN 'maintenance_executions' THEN public.asset_guard_has_modules(ARRAY['maintenance_types','maintenance_schedules','maintenance_executions','maintenance_drafts','inspections','assets','dashboard']::text[])
 WHEN 'maintenance_records' THEN public.asset_guard_has_modules(ARRAY['maintenance_types','maintenance_schedules','maintenance_executions','maintenance_drafts','inspections','assets','dashboard']::text[])
 WHEN 'maintenance_schedules' THEN public.asset_guard_has_modules(ARRAY['maintenance_types','maintenance_schedules','maintenance_executions','maintenance_drafts','inspections','assets','dashboard']::text[])
 WHEN 'maintenance_spare_parts' THEN public.asset_guard_has_modules(ARRAY['maintenance_types','maintenance_schedules','maintenance_executions','maintenance_drafts','inspections','assets','dashboard']::text[])
 WHEN 'maintenance_types' THEN public.asset_guard_has_modules(ARRAY['maintenance_types','maintenance_schedules','maintenance_executions','maintenance_drafts','inspections','assets','dashboard']::text[])
 WHEN 'management_action_item_members' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_action_items' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_activity_logs' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_assignment_confirmations' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_assignment_duties' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_assignment_revisions' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_issues' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_meeting_agenda' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_meeting_decisions' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_meeting_issues' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_meeting_participants' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_meetings' THEN public.asset_guard_has_modules(NULL)
 WHEN 'management_team_assignments' THEN public.asset_guard_has_modules(NULL)
 WHEN 'notification_settings' THEN public.asset_guard_has_modules(ARRAY['notifications','settings','system_notification_test']::text[])
 WHEN 'notifications' THEN public.asset_guard_has_modules(ARRAY['notifications','settings','system_notification_test']::text[])
 WHEN 'odometer_logs' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'ppm_annotation_notes' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_annotations' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_company_technical_standard_rules' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_company_technical_standard_specs' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_company_technical_standards' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_component_instance_locations' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_component_specifications' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_customer_model_version_components' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_customer_model_version_segment_specs' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_customer_model_version_segments' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_customer_model_version_specs' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_customer_model_versions' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_customer_models' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_item_components' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_meeting_pos' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_meetings' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_po_items' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_spec_change_proposals' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_spec_template_components' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_spec_template_specs' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'ppm_spec_templates' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'product_type_default_components' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'product_types' THEN public.asset_guard_has_modules(ARRAY['ppm']::text[])
 WHEN 'push_subscriptions' THEN public.asset_guard_has_modules(ARRAY['notifications','settings','system_notification_test']::text[])
 WHEN 'sub_department_positions' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'sub_departments' THEN public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_activations' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_activity_logs' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_candidate_specialties' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_candidates' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_categories' THEN public.asset_guard_has_modules(ARRAY['vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'vendor_contacts' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_decisions' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_followups' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_location_photos' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_locations' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_qc_parameter_guides' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_qc_parameters' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_qc_run_revisions' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_qualification_requests' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_sample_change_history' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_sample_product_references' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_sample_qc_runs' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_sample_workflow_requests' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_samples' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_specialties' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendor_status_history' THEN public.asset_guard_has_modules(ARRAY['vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[])
 WHEN 'vendors' THEN public.asset_guard_has_modules(ARRAY['vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'work_order_checklists' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'work_orders' THEN public.asset_guard_has_modules(ARRAY['assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard']::text[])
 WHEN 'working_days' THEN public.asset_guard_has_modules(ARRAY['departments','assets','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','dashboard','ppm','contracts']::text[])
 ELSE false END;
$$;
REVOKE ALL ON FUNCTION public.asset_guard_account_active(),public.asset_guard_has_modules(text[]),public.asset_guard_table_access(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.asset_guard_account_active(),public.asset_guard_has_modules(text[]),public.asset_guard_table_access(text) TO anon,authenticated,service_role;

-- Restrictive policies intersect every existing permissive policy. They never grant CRUD.
-- Existing module-specific role/ownership checks remain in place.
DO $tables$
DECLARE item record;
BEGIN
 FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public'AND tablename NOT IN('user_profiles','roles','role_permissions')ORDER BY tablename LOOP
  EXECUTE format('CREATE POLICY "Asset active account gate" ON public.%I AS RESTRICTIVE FOR ALL TO PUBLIC USING(public.asset_guard_table_access(%L))WITH CHECK(public.asset_guard_table_access(%L))',item.tablename,item.tablename,item.tablename);
 END LOOP;
END;
$tables$;

-- Self profile/status and default-role lookup are the sole non-ACTIVE bootstrap exceptions.
CREATE POLICY "Asset account select gate" ON public.user_profiles AS RESTRICTIVE FOR SELECT TO PUBLIC
 USING((auth.uid()IS NOT NULL AND auth_user_id=auth.uid())OR public.asset_guard_has_modules(NULL)
  OR(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin'])));
CREATE POLICY "Asset account insert gate" ON public.user_profiles AS RESTRICTIVE FOR INSERT TO PUBLIC
 WITH CHECK((auth.uid()IS NOT NULL AND auth_user_id=auth.uid()AND coalesce(account_status,'PENDING')='PENDING')
  OR(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin'])));
CREATE POLICY "Asset account update gate" ON public.user_profiles AS RESTRICTIVE FOR UPDATE TO PUBLIC
 USING(public.asset_guard_account_active()AND(auth_user_id=auth.uid()OR public.is_app_role(ARRAY['hrd','super_admin'])))
 WITH CHECK(public.asset_guard_account_active()AND(auth_user_id=auth.uid()OR public.is_app_role(ARRAY['hrd','super_admin'])));
CREATE POLICY "Asset account delete gate" ON public.user_profiles AS RESTRICTIVE FOR DELETE TO PUBLIC
 USING(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']));

CREATE POLICY "Asset account select gate" ON public.roles AS RESTRICTIVE FOR SELECT TO PUBLIC
 USING(public.asset_guard_has_modules(NULL)OR(auth.uid()IS NOT NULL AND(role_name='pelaksana'
  OR id IN(SELECT role_id FROM public.user_profiles WHERE auth_user_id=auth.uid()))));
CREATE POLICY "Asset account insert gate" ON public.roles AS RESTRICTIVE FOR INSERT TO PUBLIC
 WITH CHECK(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']));
CREATE POLICY "Asset account update gate" ON public.roles AS RESTRICTIVE FOR UPDATE TO PUBLIC
 USING(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']))
 WITH CHECK(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']));
CREATE POLICY "Asset account delete gate" ON public.roles AS RESTRICTIVE FOR DELETE TO PUBLIC
 USING(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']));

CREATE POLICY "Asset account select gate" ON public.role_permissions AS RESTRICTIVE FOR SELECT TO PUBLIC
 USING(public.asset_guard_account_active()AND(public.is_app_role(ARRAY['hrd','super_admin'])
  OR role_id IN(SELECT role_id FROM public.user_profiles WHERE auth_user_id=auth.uid())));
CREATE POLICY "Asset account insert gate" ON public.role_permissions AS RESTRICTIVE FOR INSERT TO PUBLIC
 WITH CHECK(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']));
CREATE POLICY "Asset account update gate" ON public.role_permissions AS RESTRICTIVE FOR UPDATE TO PUBLIC
 USING(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']))
 WITH CHECK(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']));
CREATE POLICY "Asset account delete gate" ON public.role_permissions AS RESTRICTIVE FOR DELETE TO PUBLIC
 USING(public.asset_guard_account_active()AND public.is_app_role(ARRAY['hrd','super_admin']));

-- All ten Storage buckets receive status/module gating; existing bucket/ownership policies remain.
CREATE POLICY "Asset active account gate" ON storage.objects AS RESTRICTIVE FOR ALL TO PUBLIC
 USING(public.asset_guard_has_modules(NULL))WITH CHECK(public.asset_guard_has_modules(NULL));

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
 WHERE public.asset_guard_has_modules(ARRAY['employees','employee_personal_information','departments','asset_responsibles','assets','contracts','ppm','inspections','maintenance_schedules','maintenance_executions','maintenance_drafts','vendors','vendor_management','vendor_followups','vendor_samples','vendor_qc','vendor_map','vendor_approval']::text[]) OR auth.role()='service_role';

-- Internal QR resolver requires its existing asset module; public QR whitelist RPC unchanged.
CREATE OR REPLACE FUNCTION public.resolve_asset_qr(p_token uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT a.id FROM public.assets a WHERE a.qr_token=p_token
 AND public.asset_guard_has_modules(ARRAY['assets']) LIMIT 1;
$$;
COMMIT;
