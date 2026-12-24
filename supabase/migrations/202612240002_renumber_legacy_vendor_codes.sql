-- ============================================================
-- Migration: renumber kode vendor lama -> skema otomatis per jenis
-- Menyeragamkan 10 vendor existing dengan skema VENDOR_TYPE_CODE_PREFIXES
-- (migration 202612240001_generate_vendor_code.sql).
--
-- Aman: kolom vendor_code hanya ada di tabel vendors (tidak ada salinan
-- di tabel lain); seluruh relasi aplikasi memakai vendor_id (uuid).
-- Additive + idempotent (WHERE kode lama).
--
-- Rollback: jalankan blok "ROLLBACK" di bawah (kode lama dipulihkan).
-- ============================================================
UPDATE vendors SET vendor_code = 'MKJ-001' WHERE vendor_code = 'VND-SEW1';  -- Agus Kartiwa (Maklun Jahit)
UPDATE vendors SET vendor_code = 'MKJ-002' WHERE vendor_code = 'VND-SEW2';  -- Ai Hayati
UPDATE vendors SET vendor_code = 'MKJ-003' WHERE vendor_code = 'VND-SEW3';  -- Dudu Iskandar
UPDATE vendors SET vendor_code = 'MKJ-004' WHERE vendor_code = 'VND-SEW4';  -- Elis Ruslianti
UPDATE vendors SET vendor_code = 'MKJ-005' WHERE vendor_code = 'VND-SEW5';  -- Furqon
UPDATE vendors SET vendor_code = 'MKJ-006' WHERE vendor_code = 'VND-SEW6';  -- Ujang Dani
UPDATE vendors SET vendor_code = 'MKJ-007' WHERE vendor_code = 'VND-SEW7';  -- Yongki
UPDATE vendors SET vendor_code = 'MKJ-008' WHERE vendor_code = 'VND-SEW8';  -- Manggahang
UPDATE vendors SET vendor_code = 'TKK-001' WHERE vendor_code = 'ESC-COMP';  -- Escape Computer (Teknisi Komputer)
UPDATE vendors SET vendor_code = 'TKM-001' WHERE vendor_code = 'TKN-BORDIR'; -- Fajar Budiman (Teknisi Mesin)
UPDATE vendors SET vendor_code = 'SPM-001' WHERE vendor_code = 'SUP-001';   -- CV Kian Prima Mesin (Supplier Mesin, diketik manual sebelum fitur otomatis)

-- ============ ROLLBACK (jika perlu) ============
-- UPDATE vendors SET vendor_code = 'VND-SEW1' WHERE vendor_code = 'MKJ-001';
-- UPDATE vendors SET vendor_code = 'VND-SEW2' WHERE vendor_code = 'MKJ-002';
-- UPDATE vendors SET vendor_code = 'VND-SEW3' WHERE vendor_code = 'MKJ-003';
-- UPDATE vendors SET vendor_code = 'VND-SEW4' WHERE vendor_code = 'MKJ-004';
-- UPDATE vendors SET vendor_code = 'VND-SEW5' WHERE vendor_code = 'MKJ-005';
-- UPDATE vendors SET vendor_code = 'VND-SEW6' WHERE vendor_code = 'MKJ-006';
-- UPDATE vendors SET vendor_code = 'VND-SEW7' WHERE vendor_code = 'MKJ-007';
-- UPDATE vendors SET vendor_code = 'VND-SEW8' WHERE vendor_code = 'MKJ-008';
-- UPDATE vendors SET vendor_code = 'ESC-COMP'   WHERE vendor_code = 'TKK-001';
-- UPDATE vendors SET vendor_code = 'TKN-BORDIR' WHERE vendor_code = 'TKM-001';
-- UPDATE vendors SET vendor_code = 'SUP-001'    WHERE vendor_code = 'SPM-001';
