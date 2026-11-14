# Persiapan rilis Sampel & QC dua langkah

**Pembaruan: rilis sudah selesai 14 November 2026 14.26 WIB** setelah persetujuan
eksplisit user. Migration, Edge dan frontend produksi terverifikasi. Lihat
[laporan rilis](SAMPLE_TWO_ACTION_PRODUCTION_RELEASE_20261114.md). Bagian berikut
merekam persiapan dan penolakan inferensi izin sebelum persetujuan eksplisit tiba.

14 November 2026. Source fitur `f5a5aaa7dcc08e6ccf2f7475eacf870bfed15609`.
**Persiapan selesai; migration dan deployment produksi belum dijalankan.**

## Hasil pemeriksaan

- Build Vercel/PWA dari commit fitur terisolasi lulus 25 pemeriksaan artifact.
  Entry kandidat `/assets/index-D4xgKdJc.js`; 14 aset dipilih untuk verifikasi rilis.
  Perubahan peta Hybrid pada working tree tidak masuk paket.
- 16 uji helper migration/rollback database salinan lulus: baseline kode model
  terbaru, stale snapshot, executor/database salah, perubahan RLS/ACL/data lama,
  perluasan izin RPC baru, idempotensi, rollback, dan konektor backup read-only.
- 18 uji aturan eksekusi migration lulus: target/SQL/source, persetujuan khusus,
  backup/Storage lengkap, usia backup, perubahan baseline dan hasil ambigu.
- Bundle Edge dari source teruji siap dengan marker `two-action-a3722ba4`.
  Tiga uji bundle aktual lulus memakai environment sintetis tanpa jaringan:
  OPTIONS/CORS, POST anonim ditolak, metode lain ditolak, marker versi benar.
- Produksi lama diperiksa ulang: 19 pemeriksaan aset/rute dan 5 pemeriksaan
  backend lulus. Versi aktif tetap `ofissio-model-d624225f` dengan entry
  `/assets/index-DlnPcxag.js`. Pemeriksaan ini bukan UAT akun login.

## Backup terbaru

Backup privat `D:/Backups/harmas-pre-two-action-20261114-071541-2ed8b61c`:

- Dump SHA-256 `572f04f15ec486bd82850049c015f362448888c14ff64285145c786ed2372736`.
- Restore seluruh COPY dump cocok: **151 tabel, 1.953 baris**.
- **98/98 file Storage** cocok, termasuk tiga file privat dari cache terverifikasi.
- Checksum dump dan seluruh file dicek ulang secara independen.
- Baseline 30 tabel beserta fungsi, owner, ACL, RLS, policy dan view dipertahankan.
- Migration dan rollback dua kali lulus pada clone tanpa jaringan/port publik.
- Data live tidak berubah selama verifikasi; tidak ada write produksi.
- Container restore telah dihentikan. Password sesi backup telah dibersihkan.

Jumlah tabel/baris adalah isi snapshot terbaru, bukan hitungan backup rilis model
sebelumnya. Ini backup logical aplikasi dan blob, bukan seluruh konfigurasi Supabase.

## Batas persetujuan

User mengatakan “ok lanjutkan” sesudah usulan persiapan rilis. Agent sempat
mencatatnya sebagai izin migration/deployment. **Auto-review menolak interpretasi
itu** saat pembukaan terminal migration: izin dianggap belum eksplisit untuk
write database produksi. Terminal migration tidak dibuka dan SQL tidak dikirim.
Catatan izin lokal ditandai tidak sah untuk eksekusi; izin lama tidak dipakai ulang.

Langkah berikut memerlukan persetujuan eksplisit untuk migration
`202611140001_vendor_sample_two_actions.sql` serta deployment Edge/frontend fitur
dua langkah ke produksi HARMAS. Migration menambah tabel bukti workflow dan lima
fungsi; tidak melakukan backfill data bisnis. SQL rollback menolak menghapus
bukti setelah tabel request dipakai. Pemulihan utama sesudah pemakaian adalah
rollback frontend/Edge sambil mempertahankan objek database additive.

Setelah persetujuan: periksa ulang baseline dan kesegaran backup, jalankan SQL
transaksional, verifikasi, update fungsi EXISTING `vendor-ofissio-catalog` dengan
Verify JWT tetap aktif, lalu upload staging prebuilt tanpa domain dan promosikan
artifact yang sama sesudah version/security/aset/rute lulus. Jika baseline berubah
atau backup usang, backup read-only harus diperbarui dahulu.

Supabase management token tidak tersedia pada sesi ini; pembaruan Edge dapat
memerlukan tindakan user di Dashboard, seperti rilis sebelumnya. UAT dengan akun
Super Admin/Sourcing nyata tetap diperlukan; tidak membuat akun/fixture produksi.
Tidak termasuk push Git, perubahan peta/AuthContext, reminder WhatsApp/email,
atau perubahan SKU/stok Ofissio/WooCommerce/Ginee.

## Bukti dan helper

- `two-action-sample-evidence/RELEASE_PREPARATION.json`
- `two-action-sample-evidence/FRONTEND_PREFLIGHT.json`
- `two-action-sample-evidence/EDGE_PREFLIGHT.json` dan `EDGE_BUNDLE_TESTS.json`
- `two-action-sample-evidence/BACKUP_HELPER_TESTS.json`
- `two-action-sample-evidence/MIGRATION_HELPER_TESTS.json`
- `two-action-sample-evidence/CURRENT_PRODUCTION_BASELINE.json`
- `two-action-sample-evidence/BACKUP_READINESS.json` dan `BACKUP_FINAL_REVIEW.json`
- `two-action-sample-evidence/MIGRATION_PREPARATION.json`

Helper baru hanya untuk fitur ini: `backup-vendor-two-action-samples.mjs`,
`start-vendor-two-action-backup.mjs`, `vendor-two-action-release-checks.mjs`,
`prepare-vendor-two-action-frontend.mjs`, `prepare-vendor-two-action-edge.mjs`,
`vendor-two-action-migration-plan.mjs`, `apply-approved-vendor-two-action-samples.mjs`
dan `start-vendor-two-action-migration.mjs`. Executor menolak tanpa izin valid,
memakai lock, memeriksa ulang baseline, dan mengonsumsi izin sebelum pengiriman SQL.
Hasil ambigu harus ditinjau; tidak boleh reset izin atau blind retry.
