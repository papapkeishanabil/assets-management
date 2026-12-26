-- Final cutover only AFTER replacement frontend, Master API and QR gateway passed smoke checks.
-- No object move/delete or master import. Native salary/vendor policies remain unchanged.
BEGIN;
-- Mandatory SELECT gate closes the old permissive Read employees policy as well.
DROP POLICY IF EXISTS "Asset employee personal read gate" ON public.employees;
CREATE POLICY "Asset employee personal read gate" ON public.employees AS RESTRICTIVE
FOR SELECT TO authenticated USING(public.asset_can_employee_personal());
DROP POLICY IF EXISTS "Read employees" ON public.employees;
CREATE POLICY "Read employees" ON public.employees FOR SELECT TO authenticated
USING(public.asset_can_employee_personal());
-- Existing broad policies cannot bypass these restrictive gates. Vendor policies unchanged.
DROP POLICY IF EXISTS "Asset private read gate" ON storage.objects;
CREATE POLICY "Asset private read gate" ON storage.objects AS RESTRICTIVE FOR SELECT TO PUBLIC
USING(bucket_id NOT IN('assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents')
 OR public.asset_storage_read(bucket_id,name));
DROP POLICY IF EXISTS "Asset private insert gate" ON storage.objects;
CREATE POLICY "Asset private insert gate" ON storage.objects AS RESTRICTIVE FOR INSERT TO PUBLIC
WITH CHECK(bucket_id NOT IN('assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents')
 OR public.asset_storage_write(bucket_id,name,coalesce(owner_id,owner::text),false));
DROP POLICY IF EXISTS "Asset private delete gate" ON storage.objects;
CREATE POLICY "Asset private delete gate" ON storage.objects AS RESTRICTIVE FOR DELETE TO PUBLIC
USING(bucket_id NOT IN('assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents')
 OR public.asset_storage_write(bucket_id,name,coalesce(owner_id,owner::text),true));
DROP POLICY IF EXISTS "Asset private update gate" ON storage.objects;
CREATE POLICY "Asset private update gate" ON storage.objects AS RESTRICTIVE FOR UPDATE TO PUBLIC
USING(bucket_id NOT IN('assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents')
 OR public.asset_storage_write(bucket_id,name,coalesce(owner_id,owner::text),true))
WITH CHECK(bucket_id NOT IN('assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents')
 OR public.asset_storage_write(bucket_id,name,coalesce(owner_id,owner::text),true));
DROP POLICY IF EXISTS "Asset private authorized read" ON storage.objects;
CREATE POLICY "Asset private authorized read" ON storage.objects FOR SELECT TO authenticated
USING(bucket_id IN('assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents')
 AND public.asset_storage_read(bucket_id,name));
UPDATE storage.buckets SET public=false WHERE id IN('assets','employee-photos','inspection-photos','maintenance-photos','ppm-documents');
COMMIT;
