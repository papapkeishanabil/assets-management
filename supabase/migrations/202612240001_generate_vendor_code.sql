-- ============================================================
-- Migration: generate_vendor_code — kode vendor otomatis per tipe
-- Dipakai form Tambah Vendor (VendorsPage) agar kode seragam:
--   <PREFIX-TIPE>-<NNN>, mis. MKJ-009 (Maklun Jahit), SPM-001 (Supplier Mesin).
-- Prefix didefinisikan di src/lib/constants.js (VENDOR_TYPE_CODE_PREFIXES).
-- Pola sama dengan generate_asset_code (MAX+1 per prefix).
-- Kode vendor lama (VND-SEW*, ESC-COMP, TKN-BORDIR) tidak diubah.
-- Additive + idempotent. Rollback: DROP FUNCTION generate_vendor_code(text);
-- ============================================================
CREATE OR REPLACE FUNCTION generate_vendor_code(type_prefix TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  seq_num INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(vendor_code FROM '(\d+)$') AS INTEGER)), 0) + 1
    INTO seq_num
  FROM vendors
  WHERE vendor_code LIKE type_prefix || '-%';
  RETURN type_prefix || '-' || LPAD(seq_num::TEXT, 3, '0');
END;
$$;

-- Hanya role aplikasi yang boleh memanggil (selaras hardening exec_sql).
GRANT EXECUTE ON FUNCTION generate_vendor_code(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION generate_vendor_code(text) FROM anon;

NOTIFY pgrst, 'reload schema';
