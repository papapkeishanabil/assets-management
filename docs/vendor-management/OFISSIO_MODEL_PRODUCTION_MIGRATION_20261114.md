# Migration kode model Ofissio HARMAS berhasil

**14 November 2026, 09.53 WIB — produksi COMMITTED dan VERIFIED.**

User menyetujui secara terpisah: “Setuju migration kode model Ofissio ke HARMAS
produksi”. Eksekusi hanya `202611130001_vendor_ofissio_model_code.sql` pada proyek
`uwlxkwyauxwewoexfgwi`. SHA-256 SQL:
`3304344de890a497dee11d8aac0ce20e8d461f75389ebc4af658a842aa5eca27`.

Fresh preflight read-only, body/hak fungsi, kompatibilitas backup, checksum dump
dan blob lolos. Backup terverifikasi masih cocok sehingga tidak perlu diulang.
SQL diterapkan dalam satu transaksi dengan pembanding sebelum/sesudah dan marker
COMMIT; tidak menjalankan CRUD bisnis untuk pengujian.

## Hasil pemeriksaan

| Pemeriksaan produksi | Hasil |
|---|---|
| Body RPC sesuai patch model yang direview | PASS |
| RPC hanya dapat dieksekusi service_role | PASS |
| RLS tabel referensi tetap aktif | PASS |
| Trigger imutabilitas referensi tetap aktif | PASS |
| 30 tabel baseline, owner/ACL/policy/guard/view/fungsi lain | Sama |
| Perbandingan independen terhadap snapshot sebelum migration | PASS |
| Checksum dump backup | Cocok |
| Izin eksekusi | Consumed; tidak boleh diulang otomatis |

[Bukti mesin](product-model-evidence/PRODUCTION_MIGRATION_CHECKS.json).
Backup privat tetap `D:/Backups/harmas-pre-ofissio-model-20261114-024329-f44fa158`
(152 tabel/1.951 baris, 98 blob). Data existing dan snapshot sampel lama tidak
di-backfill. Tidak ada akun/fixture produksi, perubahan SKU/stok/Ginee, push,
deployment Edge Function, atau deployment frontend. Password dibersihkan setelah
proses selesai. Rollback SQL terpisah tetap tersedia tanpa menghapus snapshot.

## Persiapan deployment yang menunggu izin

- Frontend source commit `014e19a7b99f95027a254bb22af81ad97342b732` sudah dibangun
  terisolasi; 21 cek artifact sebelumnya lulus. **17 hash aset statis diperiksa
  ulang dan tetap cocok**. Perubahan peta lain di working tree dikecualikan.
- Bundle Edge baru: `.vercel/ofissio-model-function-bundle.ts`, release header
  `ofissio-model-d624225f`, SHA-256
  `6649bd3a50fabc167bbd6dc6a642f0b7e1755dd8ef23c50090a979934e2ad407`.
  SDK dipin sesuai entry source. Tidak ada kredensial dalam bundle.
- **5/5 pemeriksaan lokal bundle lulus**: OPTIONS/CORS/version, POST tanpa login
  ditolak sebelum IO, metode lain ditolak, model dan SKU terpisah, serta hash
  frontend. [Bukti](product-model-evidence/EDGE_BUNDLE_PREPARATION.json).
- Token management Supabase tidak tersedia. Metode yang dipilih user sebelumnya
  adalah Dashboard: perbarui fungsi existing **vendor-ofissio-catalog** memakai
  bundle baru, pertahankan Verify JWT dan reserved environment. Jangan membuat
  fungsi bernama acak atau memakai bundle lama.

Setelah izin deploy Edge/frontend: verifikasi header versi dan penolakan anonim,
lalu deploy staging artifact frontend yang sama, verifikasi, dan promosikan ke
`harmas-asset-management.vercel.app`. Jangan push Git. Uji autentikasi dengan akun
operasional user; jangan membuat akun privileged untuk mengatasi akses uji.
Pembuatan sampel produksi hanya untuk pekerjaan nyata/cakupan yang disepakati.

SQL baru kompatibel dengan payload lama, tetapi tampilan kode model baru belum
aktif hingga Edge dan frontend diperbarui. Urutan rilis tetap backend dahulu,
kemudian frontend. Katalog/model harus tetap mempertahankan ID dan SKU mentah
untuk lookup; kode model manusia hanya untuk tampilan/snapshot bisnis.
