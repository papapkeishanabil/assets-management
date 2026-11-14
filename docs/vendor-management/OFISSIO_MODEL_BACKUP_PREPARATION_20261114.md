# Persiapan backup HARMAS untuk kode model Ofissio

14 November 2026. API Ofissio sudah LIVE; migration `202611130001`, Edge Function,
dan frontend HARMAS belum dirilis. Izin rilis Ofissio yang sudah digunakan tidak
mencakup perubahan produksi HARMAS.

## Helper yang digunakan

- `scripts/start-vendor-ofissio-model-backup.mjs`: terminal interaktif, password
  PostgreSQL HARMAS tersembunyi, hanya dalam memori/environment anak dan dibersihkan
  setelah proses selesai. Tidak membaca service key atau file environment legacy.
- `scripts/backup-vendor-ofissio-model.mjs`: preflight SQL dan `pg_dump` produksi
  dengan `default_transaction_read_only=on`. Query dibungkus transaksi READ ONLY.
  Tidak ada jalur menjalankan migration ke produksi atau mengonsumsi izin rilis.
- `scripts/vendor-ofissio-model-release-checks.mjs`: baseline Fase 1–5, integrasi
  Ofissio, kelayakan otomatis, dan rubrik Jahit yang sudah terpasang. Memeriksa
  30 tabel baseline, body RPC, pemilik, ACL, RLS, policy, trigger, dan view.
- `scripts/vendor-ofissio-model-backup-utils.mjs`: pemulihan foto acuan dari URL
  publik yang tercatat; wajib cocok dengan SHA-256, MIME, ukuran, dan ETag Storage.
  Kegagalan akses URL membolehkan fallback cache privat terverifikasi. Tidak
  mengambil file privat melalui URL publik atau kredensial sumber lain.

Backup privat disimpan di `D:/Backups/harmas-pre-ofissio-model-<waktu>-<id>`.
Restore memakai container baru tanpa jaringan/port, scheduler dinonaktifkan.
Seluruh baris COPY dump dibandingkan dengan hasil restore, lalu migration dan
rollback diuji dua kali pada clone saja. File rollback tetap di `supabase/rollbacks`.
Storage dicocokkan dengan inventaris dari dump; cache privat hanya digunakan jika
identitas, metadata, ukuran, dan checksum cocok. Asal foto publik dicatat terpisah.

Dump PostgreSQL adalah snapshot konsisten pada satu waktu. Perubahan data normal
selama proses backup dicatat, bukan dianggap perubahan skema. Perbandingan skema
dan keamanan live tetap ketat. Penilaian terhadap snapshot yang baru harus dilakukan
lagi sebelum migration; backup ini tidak mengizinkan migration otomatis. Backup
logical + blob bukan pemulihan penuh konfigurasi platform Supabase.

## Bukti uji lokal

- `product-model-evidence/BACKUP_HELPER_TESTS.json`: **14/14 PASS**. Restore dump
  sebelumnya, baseline yang sudah dipasangi kelayakan/rubrik pada clone, penolakan
  baseline usang dan executor/database salah, pembatalan perubahan data/RLS/ACL,
  migration idempotent, rollback dua kali, dan pembatasan konektor read-only.
- `product-model-evidence/BACKUP_UTIL_TESTS.json`: **9/9 PASS**, memakai bytes foto
  sintetis tanpa HTTP/DB. Termasuk penolakan perubahan bytes/MIME/ETag, host lain,
  URL dengan query, serta fallback saat URL tidak tersedia.
- `product-model-evidence/BACKUP_PREPARATION.json`: pin SHA-256 helper dan sumber
  baseline. Diperiksa sebelum terminal menerima password dan sebelum koneksi.

Uji tidak tersambung ke produksi. Container uji sementara sudah dihapus; clone
lama dan backup lama dipertahankan. Uji fitur sebelumnya (28 database, 8 handler,
10 browser dan build) tetap berlaku karena source fitur tidak diubah.

## Langkah berikutnya

1. Masukkan password Database PostgreSQL Supabase **HARMAS** pada terminal backup.
2. Tunggu preflight, dump, restore, uji SQL offline, dan backup blob lulus.
3. Tinjau `BACKUP_READINESS.json` dan minta persetujuan migration HARMAS terpisah.
4. Setelah migration disetujui dan diverifikasi, minta izin Edge/frontend.

Belum ada password di sesi ini, backup baru belum dieksekusi, dan tidak ada
migration/deploy/push HARMAS pada tahap persiapan ini.
