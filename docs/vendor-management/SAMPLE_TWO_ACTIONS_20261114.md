# Penyederhanaan sampel menjadi dua kegiatan

**Pembaruan 14 November 2026 14.26 WIB: sudah dirilis dan diverifikasi di produksi.**
Migration 8/8, backend 6/6, staging 21/21 dan frontend produksi 22/22 PASS.
UAT akun Super Admin/Sourcing masih pending. Lihat
[laporan rilis produksi](SAMPLE_TWO_ACTION_PRODUCTION_RELEASE_20261114.md).
Catatan implementasi lokal di bawah dipertahankan sebagai riwayat sebelum rilis.

Status 14 November 2026: implementasi dan pengujian **lokal selesai**, belum
migration, pembaruan Edge Function, atau deployment frontend ke produksi.
Pengingat email/WhatsApp **ditunda** atas permintaan user "skip dulu"; HARMAS belum
memiliki layanan pengirim maupun domain sendiri. Tidak ada pengiriman diaktifkan.

## Cara kerja untuk Herman

1. **Buat Penugasan Sampel.** Pilih vendor dan produk/manual atau katalog Ofissio,
   isi brief, jumlah, target, dan PIC. Target awal hari ini dalam WIB dan dapat
   diubah. Satu simpan langsung mencatat penugasan.
2. **Catat Hasil / QC.** Sesudah barang benar-benar diterima dan diperiksa, catat
   waktu penerimaan, konfirmasi pemeriksaan, skor, keputusan, dan bukti. Penerimaan,
   QC, dan status hasil disimpan bersama. Tidak perlu memperbarui status pengerjaan
   satu per satu.

Jika hasilnya Revisi, sistem menampilkan **Catat Hasil Revisi**. Setelah perbaikan
diterima, isi satu pemeriksaan ulang dengan waktu penerimaan dan catatan revisi.
Riwayat setiap putaran tetap ada. Selesai tidak selalu berarti Lulus; hasil QC
tetap tidak otomatis menyetujui atau mengaktifkan vendor. Keputusan/aktivasi
manajemen menggunakan alur existing yang terpisah.

Data lama pada status Ditugaskan, Dikerjakan, Sampel Diterima, atau Sedang QC
ditampilkan sebagai **Menunggu hasil / QC**. Status asli masih tersedia dalam
riwayat, tanpa backfill. Draft lama mendapat tindakan Lengkapi Penugasan. Edit
metadata, koreksi hasil QC, dan pembatalan beralasan tetap tersedia sesuai izin.

## File implementasi

| File | Perubahan |
| --- | --- |
| `src/components/vendor/SampleFormModal.jsx` | Form penugasan sekali simpan; tanggal/target/PIC wajib, target hari ini dapat diubah; default PIC existing tetap digunakan. |
| `src/components/vendor/SampleQCModal.jsx` | Penerimaan + QC, konfirmasi pemeriksaan, pemeriksaan ulang, nonce request, presisi waktu penerimaan existing dipertahankan. |
| `src/components/vendor/SampleNextAction.jsx` | Satu tindakan hasil; memerlukan izin tulis sampel dan QC, menghormati read-only/arsip. |
| `src/components/vendor/SampleDetailModal.jsx` | Label status kerja ringkas tanpa menghapus riwayat internal. |
| `src/components/vendor/SampleStatusModal.jsx` | Penugasan draft lama melalui RPC atomik; pembatalan tetap memakai guard existing. |
| `src/components/vendor/VendorSamplesPanel.jsx` | Daftar/filter status berjalan gabungan, panduan dua kegiatan. |
| `src/lib/vendor-sample-actions.js` | Pemetaan tindakan dan label kerja ringkas untuk semua status lama. |
| `src/lib/vendor-sampling.js` | RPC penugasan/hasil baru; filter server sebelum pagination; koreksi QC memakai RPC existing. |
| `src/lib/vendor-product-catalog.js` | Pembuatan katalog memakai action assign_sample, identitas produk/SKU asli tetap. |
| `supabase/functions/vendor-ofissio-catalog/handler.js` | Routing assign_sample ke wrapper atomik; create_sample lama tetap didukung; validasi penugasan sebelum upload. |

SQL lengkap siap ditinjau:

- [Migration](../../supabase/migrations/202611140001_vendor_sample_two_actions.sql).
- [Rollback terpisah](../../supabase/rollbacks/202611140001_vendor_sample_two_actions_rollback.sql).

Migration menambah tabel `vendor_sample_workflow_requests`, helper akses/immutable,
dan tiga RPC `vendor_assign_sample`, `vendor_complete_sample`, serta
`vendor_create_assigned_ofissio_sample`. Tabel request menolak tulis langsung dari
client dan menolak update/delete bukti; SELECT terbatas pada aktor sendiri dengan
izin modul. RPC penugasan/hasil untuk sourcing, HRD, dan Super Admin yang berwenang;
Direksi tetap pada fungsi keputusan manajemen dan tidak menjadi inputter sampel.
Hasil gabungan memerlukan kedua izin sampel dan QC. Wrapper katalog hanya dapat
dipanggil service_role setelah pemeriksaan aktor oleh backend dan RPC existing.

Migration idempotent telah dijalankan dua kali di clone. Gate menolak objek dengan
nama sama yang bukan milik migration ini. Tidak ada backfill atau DML bisnis saat
instalasi. Fungsi, policy RLS, owner, dan ACL existing tidak diganti. Policy tabel
baru memakai helper SECURITY DEFINER, tanpa membaca tabelnya sendiri.

## Integritas dan audit

Request UUID dan payload/aktor yang identik dapat diulang tanpa menambah sampel
atau QC. Pemakaian UUID yang sama dengan data berbeda ditolak; data sampel yang
telah berubah ditolak melalui expected_updated_at. Simpan hasil mengunci baris
sampel, memvalidasi waktu penerimaan aktual dan memanggil validasi rubrik/QC
existing dalam transaksi yang sama. Bila QC gagal, penerimaan/status/audit parsial
ikut dibatalkan. Waktu penerimaan yang sudah tercatat tidak ditulis ulang lewat
QC baru; presisi timestamp asli tetap dikirim, termasuk subdetik.

Audit mencatat penugasan, penerimaan/pemeriksaan, dan hasil dengan aktor yang
sesuai. Tidak dibuat kejadian "mulai bekerja" yang belum dikonfirmasi. Skor,
rubrik Jahit/bahan HARMAS, bukti privat, koreksi beralasan, dan seluruh putaran QC
menggunakan mekanisme existing. SKU mentah dan kode model Ofissio tetap terpisah;
stok/Ginee tidak disentuh.

Rollback SQL hanya menghapus objek baru jika tabel request masih kosong. Setelah
dipakai, rollback ditolak agar bukti tidak terhapus; pilihan pertama pemulihan
adalah rollback frontend/Edge, sementara objek database additive dipertahankan.
Penugasan Ofissio tetap memakai bukti request/reference immutable existing, bukan
menggandakannya ke tabel request manual.

## Pengujian dan bukti

| Pengujian | Hasil | Bukti |
| --- | --- | --- |
| Restore clone, migration dua kali, role/RLS/guard, penugasan/hasil atomik, audit, idempotensi, revisi, rollback | 25/25 PASS | [DATABASE_RESULTS.json](two-action-sample-evidence/DATABASE_RESULTS.json) |
| Form nyata dengan API fixture: default target/PIC, katalog, satu hasil, konfirmasi wajib, timestamp presisi, duplicate submit, stale data, revisi, draft lama, izin, filter, mobile | 13/13 PASS | [BROWSER_RESULTS.json](two-action-sample-evidence/BROWSER_RESULTS.json) |
| Handler katalog: 8 regresi model/security + 3 skenario action penugasan baru | 11/11 PASS | [HANDLER_RESULTS.json](two-action-sample-evidence/HANDLER_RESULTS.json) |
| Vite build termasuk PWA | PASS | [IMPLEMENTATION_REVIEW.json](two-action-sample-evidence/IMPLEMENTATION_REVIEW.json) |

Total **49 skenario**, bukan termasuk salinan LEGACY_HANDLER_RESULTS.json yang
merupakan subset delapan skenario handler. Screenshot memakai data sintetis:
[detail](two-action-sample-evidence/TWO_ACTION_DETAIL.png),
[hasil/penerimaan](two-action-sample-evidence/COMBINED_RECEIPT_QC.png),
[mobile gelap](two-action-sample-evidence/TWO_ACTION_MOBILE_DARK.png),
[daftar](two-action-sample-evidence/TWO_ACTION_LIST.png).

DB diuji pada container baru berjejaring **none**, tanpa published ports, dengan
backup terverifikasi yang dipasang read-only. Fingerprint data **138 tabel
public/auth/storage**, fungsi serta security existing sama sesudah instalasi dan
sesudah rollback fixture; sequence dikembalikan. Angka 138 adalah tabel pada
schema yang dibandingkan, bukan total 152 tabel dump seluruh schema.
Browser memakai envDir kosong, Supabase loopback sintetis, dan menolak request
eksternal. Handler memakai service/client palsu tanpa kredensial atau jaringan.
Tidak ada akses produksi, akun uji produksi, atau pengiriman pesan nyata.

Skrip reproduksi dari root repo:

```text
node scripts/test-vendor-two-action-samples-db.mjs
node scripts/test-vendor-two-action-samples.mjs
node scripts/test-vendor-two-action-ofissio-handler.mjs
npm.cmd run build
```

DB memerlukan Docker dan backup privat yang path-nya ditetapkan di skrip; isi
backup tidak masuk Git. Fixture: `scripts/fixtures/vendor-two-action-samples.sql`,
`vendor-two-action-db-checks.mjs`, `vendor-two-action-browser.html`, dan
`vendor-two-action-browser.jsx`. Semua penulisan fixture hanya ke clone/loopback.
Build masih memberi peringatan ukuran chunk utama existing; build tetap lulus.

## Batas dan persiapan rilis

Pengingat eksternal belum aktif dan tidak termasuk jumlah pengujian di atas.
Rancangan deduplikasi, scheduler, dan penanganan timeout disimpan di
[rancangan reminder](TWO_ACTION_OVERDUE_REMINDER_DESIGN.md), ditunda sampai user
meminta melanjutkan. Peringatan target dalam layar baru terlihat saat aplikasi
dibuka; tidak menjamin staf akan menerima pengingat di luar aplikasi.

Build lokal memvalidasi working tree; jangan memakainya sebagai artifact rilis
karena ada perubahan peta dan file lain di luar fitur. Build rilis harus berasal
dari commit fitur yang terisolasi dan diverifikasi ulang. Perubahan lain tersebut
tidak dimasukkan commit fitur. Tidak ada kredensial atau file environment baru.

Urutan rilis yang menunggu persetujuan terpisah:

1. Preflight produksi read-only serta backup database/Storage terbaru dan uji restore.
2. Persetujuan migration `202611140001`; eksekusi hanya setelah gate baseline/RLS
   lulus, lalu verifikasi objek baru dan data/security existing.
3. Persetujuan deployment Edge + frontend baru. Edge menerima action lama dan
   baru; pasang setelah migration, verifikasi sebelum promosi frontend.
4. Staging artifact terisolasi dan uji login Super Admin/Sourcing; promosi artifact
   yang sama setelah semua pemeriksaan lulus. Jangan membuat data uji produksi
   atau mengirim pesan tanpa izin yang sesuai.
5. UAT penugasan manual/Ofissio, hasil Lulus/Revisi/Tidak Lulus, revisi ulang,
   draft/status lama, izin tanpa QC, arsip/read-only, serta regresi Vendor Aktif,
   peta dan modul existing. Pastikan kelayakan/aktivasi tidak meloncat dari QC.

Izin rilis model Ofissio terdahulu telah selesai dan tidak mencakup fitur ini.
Tidak menjalankan migration produksi, deploy, push Git, atau mengaktifkan layanan
email/WhatsApp pada tahap implementasi lokal ini.
