# HARMAS — kode model acuan Ofissio

Status: **selesai dan teruji lokal; belum migration/deploy/push produksi**.
Persiapan 14 November sudah menghasilkan commit `014e19a7`, full build/typecheck
upstream dan artifact HARMAS terisolasi. Ada satu kegagalan uji upstream yang
terbukti juga ada tanpa patch, serta kendala disk VPS. Baca
[kesiapan rilis terbaru](OFISSIO_MODEL_RELEASE_READINESS_20261114.md) sebelum
melanjutkan. Detail persiapan di bawah adalah checkpoint implementasi 13 November.
Pekerjaan ini melanjutkan temuan pemisahan modelCode/SKU pada VPS. Tidak ada SKU,
stok, mapping Ginee, data bisnis HARMAS atau layanan produksi yang diubah.
Izin lama mengganti satu SKU WooCommerce tidak digunakan dan tidak menjadi izin
untuk migration atau deployment perubahan integrasi ini.

## Perilaku akhir

- Picker dan form memakai `model_code` dari katalog untuk menampilkan kode model,
  misalnya KK-013. Product ID dan source SKU OFS tetap dipakai untuk lookup.
- Edge membaca `modelCode` dari API Ofissio, memvalidasinya sesuai kontrak Ofissio
  (maksimal 80 karakter, huruf/angka/titik/underscore/tanda minus), lalu meneruskan
  `model_code` tepercaya ke RPC. Browser tidak boleh memasok field ini.
- Sampel baru menyimpan kode model pada `vendor_samples.product_code` dan
  `vendor_sample_product_references.product_code`. Source SKU tetap tersimpan
  pada `request_payload.sku`, sehingga retry dan identitas teknis tidak berubah.
- Dua produk yang memiliki modelCode sama tetap dibedakan dengan product ID dan
  source SKU. Tidak menyusun ulang SKU varian dari kode model/ukuran.
- Acuan lama tidak di-backfill, diubah, dihapus, atau diambil ulang dari katalog.
  Alias KK-013 yang telah diverifikasi masih membantu tampilan snapshot lama.
  SKU teknis yang belum memiliki metadata/alias ditampilkan sebagai “Kode model
  belum tersedia”; tidak mengambil kode dari nama produk dengan regex.
- Produk dengan business SKU biasa tetap kompatibel dengan katalog/backend lama
  yang tidak memiliki modelCode. Produk OFS tanpa modelCode ditolak saat pembuatan
  **sebelum upload atau RPC**, dengan pesan yang jelas. Ini sengaja membuat rilis
  bergantung pada penambahan field modelCode di API Ofissio terlebih dahulu.

## File runtime dan SQL

| File | Perubahan |
|---|---|
| `src/lib/vendor-product-code.js` | Kode model dari API, alias historis, identifikasi SKU teknis dan pencarian lama |
| `src/components/vendor/OfissioProductPicker.jsx` | Menampilkan model pada kartu dan produk terpilih |
| `src/components/vendor/SampleFormModal.jsx` | Menampilkan model sambil mempertahankan nilai asli untuk edit terkunci/lookup |
| `src/components/vendor/SampleProductReference.jsx` | Keterbacaan snapshot lama |
| `src/components/vendor/SampleDetailModal.jsx` | Kode model pada ringkasan sampel |
| `src/components/vendor/VendorSamplesPanel.jsx` | Kode model pada daftar |
| `src/lib/vendor-sampling.js` | Pencarian kode model juga menemukan SKU historis KK-013 |
| `supabase/functions/vendor-ofissio-catalog/handler.js` | Normalisasi model tepercaya dan penolakan metadata kosong untuk SKU teknis |
| [Migration](../../supabase/migrations/202611130001_vendor_ofissio_model_code.sql) | Menambah dukungan field JSON opsional pada RPC yang sudah ada |
| [Rollback](../../supabase/rollbacks/202611130001_vendor_ofissio_model_code_rollback.sql) | Memulihkan body RPC sebelumnya tanpa mengubah sampel yang sudah tersimpan |

SQL tidak menambah/menghapus tabel, kolom, policy, privilege atau data existing.
Hanya `vendor_create_ofissio_sample(uuid,jsonb,jsonb,uuid)` yang diperbarui:
allowlist JSON menambah model_code, validasi kode model, lalu dua nilai INSERT
product_code memakai `coalesce(model_code,sku)`. Request identity, lock, actor,
permission, storage validation dan audit tetap. Metadata owner/ACL/search_path
dipertahankan. Baseline body/hash dan privilege diperiksa sebelum OR REPLACE;
body atau privilege yang tidak dikenal menghentikan migration. Migration dan
rollback idempotent serta berada pada folder terpisah.

## Dependensi API Ofissio

Patch additive dua baris untuk service/type disiapkan dari source release VPS
aktif (bukan repo lokal Ofissio yang tertinggal):

- [Patch](product-code-evidence/OFISSIO_MODEL_CODE_CONTRACT.patch)
- [Pin source](product-code-evidence/UPSTREAM_CONTRACT_PATCH.json)

API `/api/catalog/search` menambah `modelCode?: string` sambil mempertahankan
`sku`, ID, nama, foto dan semua field lama. Tidak mengubah data WooCommerce atau
stok Ginee. **`git apply --check` PASS** terhadap dua file source VPS yang disalin
ke folder lokal ignored. Patch belum diterapkan ke repo/server Ofissio. Build dan
uji aplikasi Ofissio lengkap belum dijalankan untuk patch tersebut; wajib pada
source release yang akan dipakai sebelum meminta persetujuan deploy Ofissio.

## Bukti pengujian

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Database clone offline | **28/28 PASS** | [DATABASE_RESULTS.json](product-model-evidence/DATABASE_RESULTS.json) |
| Handler dengan identitas/storage/API sintetis | **8/8 PASS** | [HANDLER_RESULTS.json](product-model-evidence/HANDLER_RESULTS.json) |
| Browser komponen nyata, API dicegat loopback | **10/10 PASS** | [LOCAL_RESULTS.json](product-model-evidence/LOCAL_RESULTS.json) |
| `npm.cmd run build`, termasuk PWA | **PASS** | [Ringkasan/pin](product-model-evidence/IMPLEMENTATION_REVIEW.json) |
| Patch kontrak upstream | **apply-check PASS**, belum full Ofissio build | [Pin source](product-code-evidence/UPSTREAM_CONTRACT_PATCH.json) |

Clone `harmas-sewing-qc-restore-20261113-443bb572`, database `sewing_qc_restore`,
memiliki `network=none` dan tidak mengekspos port. Migration/rollback dijalankan
dua kali dalam transaksi yang dibatalkan. **137 tabel public/storage/auth**
mempertahankan checksum baris; fungsi lain, RLS, owner, ACL dan trigger tetap.
Sequence dipulihkan. Tidak ada fixture atau migration yang tertinggal di clone.
Container sudah berjalan sebelum pengujian dan dibiarkan dalam keadaan semula.

Skenario meliputi snapshot kode model, source SKU pada request identity, katalog
lama/null, model sama pada dua identitas produk, retry tanpa mengganti snapshot,
enam jenis kode invalid, penolakan RPC langsung untuk lima role, RLS baca lima
role, larangan mengganti kode referensi oleh Sourcing/Super Admin/service role,
tidak ada approval/aktivasi, dan rollback yang mempertahankan snapshot baru.
Handler menguji source model tepercaya, ID/SKU mismatch, retry, metadata kosong,
model palsu dari browser, dan role/account/module guard. Browser memeriksa
produk baru di luar alias, error metadata, form/edit, pencarian, mobile, dan
snapshot lama. Tidak ada browser exception atau request eksternal yang lolos.
Foto screenshot adalah fixture sintetis, bukan perubahan foto produk produksi.

Percobaan SQL awal gagal parsing karena substitusi string generator memperlakukan
`$'` pada regex sebagai token replacement JavaScript. Terjadi hanya di clone,
transaksi dibatalkan; generator diganti callback replacement dan uji final lulus.
Validasi juga diselaraskan dengan schema Ofissio aktif, kemudian DB/handler
diuji ulang. Tidak ada eksekusi SQL tersebut ke produksi.

Build lokal masih memberi peringatan bundle besar yang sudah ada sebelumnya.
Working tree juga berisi perubahan peta/AuthContext dan file lain yang tidak
terkait; tidak diubah pada pekerjaan model ini. Artifact build working tree
**jangan dipakai untuk deploy**. Buat commit/artifact terisolasi untuk rilis.

## Urutan rilis yang disiapkan

1. Final review dan commit lokal terpisah hanya file integrasi yang relevan.
2. Siapkan patch modelCode pada source Ofissio aktif; jalankan full build/check
   dan staging. Minta persetujuan deploy Ofissio, lalu verifikasi API mengirim
   modelCode=KK-013 dengan SKU OFS dan SKU variasi tetap.
3. Preflight HARMAS read-only, backup PostgreSQL/Storage terbaru, verifikasi
   restore dan baseline body/ACL RPC. Minta persetujuan migration
   **202611130001** tersendiri; persetujuan SKU/rilis sebelumnya tidak berlaku.
4. Terapkan/verifikasi migration HARMAS setelah izin. Backend lama tetap
   kompatibel. Minta izin deploy Edge Function dan frontend terisolasi.
5. Deploy handler baru setelah SQL dan modelCode upstream siap. Deploy frontend;
   verifikasi main/PWA menunjuk artifact baru. Tidak push Git tanpa izin.
6. UAT terotorisasi dengan Super Admin/Sourcing: pilih KK-013 dan produk lain,
   buat sampel riil yang diperlukan, periksa model/foto, retry dan akses role,
   buka acuan lama serta halaman QC. Tidak membuat data dummy produksi tanpa
   scope. Ginee/varian SKU tidak berubah; pengujian sinkronisasi Ginee terpisah.

Rollback urut: frontend/backend lama dahulu, lalu rollback RPC setelah review.
Snapshot baru yang berisi model tetap dipertahankan; tidak ada SQL untuk mengubah
SKU WooCommerce, stok, model metadata Ofissio atau riwayat sampel.
