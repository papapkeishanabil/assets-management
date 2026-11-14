# Backup HARMAS dan review akhir migration kode model

**14 November 2026, 09.46 WIB — backup verified, migration belum disetujui.**

Pembaruan setelah checkpoint backup: user menyetujui migration secara eksplisit,
“Setuju migration kode model Ofissio ke HARMAS produksi”. Helper eksekusi khusus
dan pin sumber siap; 18/18 uji izin/backup lulus. Menunggu input password terminal
migration, belum ada SQL produksi. Izin deploy Edge/frontend/push belum diberikan.

Target: proyek HARMAS `uwlxkwyauxwewoexfgwi`. Login PostgreSQL pertama ditolak;
tidak ada backup/query preflight yang berhasil pada percobaan itu. Percobaan
ulang berhasil melalui password terminal tersembunyi, tanpa service key.

## Hasil backup dan verifikasi

| Pemeriksaan | Hasil |
|---|---|
| Dump PostgreSQL, restore dan perbandingan seluruh baris COPY | 152 tabel, 1.951 baris, PASS |
| Baseline data vendor, master, kelayakan, rubrik dan keamanan | 30 tabel, PASS |
| RLS, policy, pemilik, ACL, body fungsi dan view | Stabil, PASS |
| Hak RPC sumber Ofissio | SECURITY DEFINER, owner postgres, service-only |
| Migration model dan rollback pada clone | Masing-masing dua kali, PASS |
| Penolakan baseline usang sebelum migration | PASS |
| Storage | 98/98 file, 29.300.680 byte, PASS |
| Sumber blob yang dipakai | 95 public GET, 3 cache privat terverifikasi |
| Pemeriksaan ulang dump dan seluruh hash blob | PASS |
| Perubahan data live selama verifikasi | Tidak ada yang terdeteksi |
| Clone verifikasi | Tanpa jaringan/port, sudah dihentikan |
| Penulisan atau migration produksi | 0 / belum dilakukan |

Backup privat: `D:/Backups/harmas-pre-ofissio-model-20261114-024329-f44fa158`.
SHA-256 dump:
`bf0906bd5e99c36d9af70e2bcba8c52e7ff532175d733a790028ac323bf92a92`.
File data/kredensial tidak masuk Git. Dua foto acuan juga berhasil dicocokkan
dengan sumber publik yang tercatat; backup akhir memakai salinan cache privat
yang sudah diverifikasi. Provenance disimpan pada folder backup privat.

Bukti ringkasan: [BACKUP_READINESS.json](product-model-evidence/BACKUP_READINESS.json)
dan [BACKUP_FINAL_REVIEW.json](product-model-evidence/BACKUP_FINAL_REVIEW.json).
Ini backup logical PostgreSQL + blob, bukan pemulihan seluruh konfigurasi platform.

## Review SQL yang akan dimintakan persetujuan

[202611130001_vendor_ofissio_model_code.sql](../../supabase/migrations/202611130001_vendor_ofissio_model_code.sql)
hanya memperbarui body RPC `vendor_create_ofissio_sample(uuid,jsonb,jsonb,uuid)`.
Field JSON `model_code` opsional tervalidasi ditambahkan, lalu kode model dipakai
untuk dua nilai `product_code` saat membuat sampel/acuan baru. Identitas request
tetap memakai product ID dan SKU asli; retry, validasi actor/role/module, Storage,
lock, dan audit dipertahankan. Pemanggilan tanpa model tetap kompatibel.

Tidak ada ALTER tabel, perubahan policy/ACL, backfill, atau penulisan data existing
saat migration. Guard body dan privilege menolak baseline yang tidak dikenal.
Sourcing tidak mendapat hak baru untuk persetujuan atau aktivasi vendor.
SKU/stok WooCommerce dan mapping Ginee tidak diubah. Snapshot sampel lama tetap
dipertahankan; UI baru membantu keterbacaan KK-013 historis melalui alias teruji.

[Rollback](../../supabase/rollbacks/202611130001_vendor_ofissio_model_code_rollback.sql)
berada di luar folder migration dan memulihkan body RPC lama tanpa menghapus
snapshot yang sudah tersimpan. Risiko SQL utama adalah baseline berubah sesudah
backup atau lock saat penggantian fungsi; fresh preflight dan guard transaksi
harus memeriksa lagi sebelum eksekusi.

## Urutan rilis yang masih menunggu izin

1. Persetujuan khusus migration HARMAS `202611130001`.
2. Input password terminal lagi; fresh preflight, validasi backup/pin, eksekusi
   hanya SQL yang disetujui dalam satu transaksi, lalu postcheck produksi.
3. Persetujuan terpisah untuk Edge Function + frontend commit `014e19a7`.
   Artifact frontend terisolasi sudah lulus 21 cek; source fitur tidak berubah.
4. Verifikasi katalog/model, tampilan referensi lama, role Sourcing/Super Admin,
   sampel/QC, kelayakan, persetujuan dan peta. Uji pembuatan sampel produksi
   menggunakan pekerjaan nyata atau persetujuan khusus; jangan membuat dummy.

API Ofissio sudah LIVE. SQL HARMAS saja belum mengaktifkan tampilan baru;
Edge/frontend harus dirilis setelah verifikasi SQL dan izin deployment.
Tidak ada izin Git push pada tahap ini.
