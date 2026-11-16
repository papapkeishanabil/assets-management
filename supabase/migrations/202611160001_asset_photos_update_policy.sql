-- ============================================================
-- Migration: policy UPDATE asset_photos
-- Dibutuhkan fitur "Jadikan Foto Utama" pada halaman detail aset.
-- Tanpa policy ini, UPDATE is_primary diblokir RLS secara senyap
-- (0 baris) untuk semua role aplikasi.
--
-- Role yang boleh: selaras dengan policy INSERT/DELETE existing
-- (super_admin+hrd dari schema-phase2; finance dari migration
-- 202609170001_finance_asset_write).
-- Additive + idempotent. Rollback: DROP POLICY "Update photos".
-- ============================================================
DROP POLICY IF EXISTS "Update photos" ON asset_photos;
CREATE POLICY "Update photos" ON asset_photos
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up JOIN roles r ON up.role_id = r.id
            WHERE up.auth_user_id = auth.uid() AND up.account_status = 'ACTIVE'
              AND r.role_name IN ('super_admin', 'hrd', 'finance'))
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM user_profiles up JOIN roles r ON up.role_id = r.id
            WHERE up.auth_user_id = auth.uid() AND up.account_status = 'ACTIVE'
              AND r.role_name IN ('super_admin', 'hrd', 'finance'))
  );

NOTIFY pgrst, 'reload schema';
