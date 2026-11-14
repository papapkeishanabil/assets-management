# Sampel & QC dua langkah sudah aktif di produksi

**14 November 2026, 14.26 WIB — migration, backend dan frontend LIVE VERIFIED.**

Alamat utama: https://harmas-asset-management.vercel.app .
Source fitur `f5a5aaa7dcc08e6ccf2f7475eacf870bfed15609`.
Deployment `dpl_4uNbe7R3B6qRDNDFLRt2PG8E4wY8`, entry
`/assets/index-D4xgKdJc.js`, backend `two-action-a3722ba4`.

## Perilaku yang dirilis

1. **Buat Penugasan Sampel**: pilih vendor dan produk/manual atau katalog Ofissio,
   isi brief, jumlah, target dan PIC. Target awal hari ini dalam WIB dan dapat diubah.
2. **Catat Hasil / QC**: konfirmasi barang diterima/diperiksa, isi waktu penerimaan
   aktual, skor, keputusan dan bukti. Penerimaan, hasil dan status disimpan bersama.

Jika hasil meminta revisi, gunakan **Catat Hasil Revisi** sesudah barang diperiksa
ulang. Tidak perlu mengubah status pengerjaan satu per satu. Riwayat internal,
status lama, koreksi hasil beralasan dan pembatalan tetap dipertahankan. Hasil QC
tidak otomatis menyetujui atau mengaktifkan vendor.

## Persetujuan dan pelaksanaan

User secara eksplisit menjawab **“Setuju migration dan deploy ke produksi HARMAS”**
pada pertanyaan yang menyebut migration `202611140001` dan deployment
backend/frontend dua langkah. Ini persetujuan baru, bukan izin rilis model lama.
Inferensi “ok lanjutkan” sebelumnya ditolak auto-review; catatannya diarsipkan dan
tidak dipakai sebagai dasar eksekusi.

Input password migration pertama ditolak sebelum SQL dikirim; izin belum digunakan
dan `migration_attempted=false`. Setelah input ulang, fresh preflight dan pemeriksaan
backup lulus. Executor mengonsumsi izin sebelum SQL; COMMIT terkonfirmasi dan delapan
postcheck lulus. Jangan reset izin atau menjalankan ulang migration produksi.
Password dibersihkan setelah terminal selesai.

Migration menambah tabel bukti workflow immutable dan lima fungsi, tanpa backfill
atau perubahan data bisnis. Baseline 30 tabel, fungsi existing, owner, ACL, RLS,
policy, guard dan model Ofissio dipertahankan. Bukti request masih kosong saat rilis.

User memperbarui fungsi EXISTING `vendor-ofissio-catalog` melalui Dashboard Supabase.
Marker runtime baru, CORS, cache-control dan penolakan POST anonim diverifikasi.
Frontend diunggah prebuilt dengan `--prod --skip-domain`, diuji berautentikasi,
kemudian dipromosikan melalui konektor Vercel. Domain utama menunjuk deployment yang
sama dan status alias completed. Tidak rebuild atau mengunggah working tree.

## Bukti pemeriksaan

| Pemeriksaan | Hasil |
| --- | --- |
| Fitur sebelum rilis | 25 DB + 13 browser + 11 handler PASS |
| Helper release pada database clone tanpa jaringan | 16/16 PASS |
| Aturan eksekusi migration | 18/18 PASS |
| Bundle backend aktual tanpa jaringan | 3/3 PASS |
| Artifact frontend terisolasi | 25/25 PASS; build/PWA PASS |
| Postcheck migration produksi | 8/8 PASS |
| Backend produksi baru | 6/6 PASS |
| Staging frontend berautentikasi | 21/21 PASS |
| Domain utama sesudah promosi | 22/22 PASS |
| Browser produksi anonim desktop/mobile | 2/2 PASS |

Pemeriksaan browser membuktikan React berhasil dimuat, rute Sampel mengarahkan ke
login dengan returnTo benar, formulir login terlihat, tidak ada overflow horizontal
atau page error. Tidak memasukkan kredensial, membuat sesi, atau mengirim request
tulis. **UAT akun Super Admin/Sourcing masih pending**; hash/rute/login guard bukan
pengujian alur operasional menggunakan akun nyata.

Query agregat log Vercel pada deployment baru, environment production, level
error/fatal, jendela 15 menit tidak mengembalikan kelompok error. Ini observasi awal
runtime Vercel, bukan bukti seluruh fungsi bisnis atau backend Supabase bebas error.
Konfigurasi drains tidak diperiksa pada rilis ini.

Source Edge remote tidak diunduh untuk pembandingan byte-for-byte. Handler/bundle
lokal teruji; marker versi dan batas akses runtime terverifikasi.

- [Migration](two-action-sample-evidence/PRODUCTION_MIGRATION_CHECKS.json)
- [Backend](two-action-sample-evidence/EDGE_DEPLOYMENT_CHECKS.json)
- [Staging](two-action-sample-evidence/STAGING_CHECKS.json)
- [Frontend produksi](two-action-sample-evidence/PRODUCTION_FRONTEND_CHECKS.json)
- [Browser produksi](two-action-sample-evidence/PRODUCTION_BROWSER_SMOKE.json)
- [Ringkasan rilis](two-action-sample-evidence/PRODUCTION_RELEASE.json)

## Backup dan pemulihan

Backup privat `D:/Backups/harmas-pre-two-action-20261114-071541-2ed8b61c`:
151 tabel/1.953 baris, 98 blob termasuk tiga privat, dump/restore dan seluruh checksum
terverifikasi. Tidak ada data live berubah selama proses verifikasi backup.
Clone tanpa jaringan telah dihentikan. Ini backup logical aplikasi dan blob,
bukan seluruh konfigurasi platform Supabase.

Frontend sebelumnya `dpl_ETPBAvRxuM3FE5q3dLpGE5L1WfvG` dipertahankan untuk rollback.
Backend lama masih mendukung aksi sebelumnya; bundle model lama disimpan privat.
Jika bukti workflow sudah terisi, rollback SQL menolak menghapusnya. Utamakan
pemulihan frontend/backend sambil mempertahankan objek database additive dan audit.
Tidak ada rollback dijalankan dalam finalisasi rilis.

## Pengecekan pengguna

Refresh aplikasi dengan Ctrl+F5 dan login menggunakan akun Super Admin/Sourcing.
Buka Sampel & QC, periksa label/tindakan baru dan sampel lama. Jika ada pekerjaan
nyata, cek penugasan manual atau Ofissio, pencatatan hasil Lulus/Revisi/Tidak Lulus,
pemeriksaan ulang, serta bukti dan riwayat. Jangan membuat data fiktif di produksi.
Periksa pula bahwa keputusan/aktivasi vendor tetap melalui alur manajemen.

Pengingat WhatsApp/email tetap ditunda. Perubahan peta Hybrid/AuthContext dan
`.superdesign` tidak disertakan. Tidak ada akun/fixture produksi, push Git, atau
perubahan SKU/stok/Ginee/WordPress pada rilis ini.
