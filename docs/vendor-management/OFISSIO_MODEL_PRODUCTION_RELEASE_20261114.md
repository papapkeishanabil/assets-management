# Kode model Ofissio HARMAS sudah aktif

**14 November 2026, 11.54 WIB — migration, Edge Function dan frontend LIVE VERIFIED.**

Alamat utama: https://harmas-asset-management.vercel.app .
Frontend source `014e19a7b99f95027a254bb22af81ad97342b732`, deployment
`dpl_ETPBAvRxuM3FE5q3dLpGE5L1WfvG`, entry `/assets/index-DlnPcxag.js`.
Backend `vendor-ofissio-catalog`, release `ofissio-model-d624225f`.

User menyetujui migration terpisah, kemudian deploy Edge/frontend termasuk
staging dan promosi sesudah verifikasi. Migration `202611130001` sebelumnya
COMMIT dan 4/4 postcheck lulus; 30 tabel baseline/security tetap sama.

Pembaruan Dashboard pertama masih melaporkan penanda release lama. Sesudah panduan
tab Code dan penggantian seluruh index.ts, user menyatakan selesai. Probe tanpa
cache kini mengembalikan penanda bundle yang benar. Baru setelah gate ini lulus,
agent mempromosikan staging produksi yang telah teruji, menggunakan konektor
Vercel request_promote. Tidak rebuild, membuat deployment baru, atau push Git.
Lookup domain utama menunjuk deployment yang sama, dan status alias completed.

## Bukti verifikasi

| Tahap | Hasil |
|---|---|
| Uji fitur lokal sebelum rilis | 28 DB, 8 handler, 10 browser PASS; build/PWA PASS |
| Backup, restore dan blob | 152 tabel/1.951 baris, 98 blob terverifikasi |
| Pemeriksaan migration produksi | 4/4 PASS; 30 tabel baseline/security dipertahankan |
| Backend setelah update Dashboard | 6/6 PASS |
| Staging frontend | 21/21 PASS |
| Domain utama setelah promosi | 22/22 PASS |

Backend: OPTIONS 200, CORS origin dan metode benar, release header sesuai,
POST tanpa login 401 dan ditolak gateway. Ini tidak menggunakan akun/token user.
Source Edge remote tidak diunduh untuk pembandingan byte-for-byte; handler/bundle
lokal teruji, marker release dan batas akses runtime telah diverifikasi.

Frontend: 14 hash aset HTML/JS/CSS/PWA/modul vendor identik dengan artifact teruji;
root dan tujuh rute vendor mengembalikan app shell dengan entry yang benar.
Ini pemeriksaan transport/artifact/routing, bukan UAT akun login.

- [Migration](product-model-evidence/PRODUCTION_MIGRATION_CHECKS.json)
- [Backend](product-model-evidence/EDGE_DEPLOYMENT_CHECKS.json)
- [Staging](product-model-evidence/STAGING_CHECKS.json)
- [Frontend produksi](product-model-evidence/PRODUCTION_FRONTEND_CHECKS.json)
- [Mismatch awal, disimpan sebagai riwayat](product-model-evidence/EDGE_DEPLOYMENT_MISMATCH_20261114.json)

## Perilaku dan batas perubahan

Katalog/form kini memakai kode model manusia seperti `KK-013`. Product ID dan SKU
asli tetap dipakai untuk lookup/identitas request. Sampel baru menyimpan kode model;
snapshot lama dipertahankan, termasuk alias tampilan KK-013 yang sudah diverifikasi.
Tidak ada backfill, perubahan SKU/stok WooCommerce/Ginee, akun atau fixture produksi,
atau CRUD bisnis uji. Perubahan working tree peta di luar scope tidak diikutkan.

Backup tetap privat di `D:/Backups/harmas-pre-ofissio-model-20261114-024329-f44fa158`.
Migration approval sudah consumed; jangan reset atau jalankan SQL lagi. Deploy
approval/status privat menunjukkan rilis selesai; UAT akun user masih pending.

## Pemeriksaan pengguna setelah refresh

1. Refresh aplikasi dengan Ctrl+F5, login memakai akun Super Admin/Sourcing.
2. Buka Sampel & QC → detail sampel KK-013 lama; periksa kode dan foto acuan.
3. Pada form sampel, cari produk KK-013, pilih produk dan periksa kode/foto.
   Simpan hanya bila merupakan penugasan sampel nyata yang memang diperlukan.
4. Pastikan akses vendor, sampel/QC, keputusan dan peta sesuai role yang biasa.

Deployment frontend lama `dpl_Dgx9E54QU5kwdppRtH44zxvdbb4e` tetap tersedia untuk
rollback bila diperlukan. Rollback SQL terpisah memulihkan RPC lama tanpa menghapus
snapshot; tidak ada rollback atau perubahan produksi tambahan pada finalisasi ini.
