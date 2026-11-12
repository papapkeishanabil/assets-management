# Rilis frontend kelayakan otomatis dan PIC — 12 November 2026

Frontend commit `156d67bb18f356e7633e3755f0b409dcf3a49ced` sudah aktif di
<https://harmas-asset-management.vercel.app>. Deployment READY:
`dpl_ECvEzYZK4Bf59fPqi6WuQbMANRpy`.

Pengguna memberi izin terpisah: “Setuju deploy frontend kelayakan + PIC”.
Artifact prebuilt terisolasi yang sudah diuji diunggah dengan `--prod --skip-domain`,
lalu dipromosikan setelah pemeriksaan staging. Tidak ada rebuild atau push Git.
Domain sebelumnya menunjuk `dpl_HvtHKbewBYqJvZFyUxJCNwjfBbrU` / `64b9442f`;
commit tersebut merupakan ancestor artifact baru, sehingga Ofissio dan peta satelit
tetap tercakup. Perubahan peta pada working tree yang belum di-commit tidak dirilis.

## Perubahan yang tersedia

- Kelayakan awal mengikuti bukti evaluasi; dropdown perubahan manual dihapus.
- Checklist menunjukkan kekurangan dan tombol **Ajukan Persetujuan** setelah lengkap.
- Monitoring memisahkan perlu bukti, siap diajukan, dan menunggu keputusan.
- PIC otomatis menggunakan akun Sourcing aktif dan PIC kandidat; nama tidak di-hardcode.
- Keputusan akhir dan aktivasi tetap tindakan terpisah dengan hak akses yang berlaku.

## Bukti pemeriksaan

| Pemeriksaan | Staging | Produksi |
|---|---|---|
| SHA256 asset sesuai artifact lokal | 17/17 | 17/17 |
| SPA fallback dan guard login | 8/8 | 8/8 |
| Konfigurasi Auth publik | PASS | PASS |
| Service worker menunjuk bundle baru | PASS | PASS |
| Error browser / request tulis probe | 0 / 0 | 0 / 0 |

Staging memakai GET melalui Vercel CLI terautentikasi; browser menjalankan byte
respons yang telah dicocokkan hash pada origin staging. Perlindungan deployment
tidak diubah. Browser produksi memakai jaringan langsung dengan sesi anonim dan
memblokir semua request tulis. Pemeriksaan ini tidak membuktikan UAT bisnis setelah login.
Hash service worker telah cocok; perpindahan cache pada semua perangkat pengguna
belum diuji. Jika tampilan lama tertahan, muat ulang aplikasi dengan Ctrl+F5.

[Izin frontend](qualification-workflow-evidence/FRONTEND_APPROVAL.json),
[staging](qualification-workflow-evidence/STAGING_CHECKS.json),
[produksi](qualification-workflow-evidence/PRODUCTION_FRONTEND_CHECKS.json).

Migration `202611120001` sudah diselesaikan sebelumnya dengan tujuh pemeriksaan
produksi lulus dan 28 baseline existing tetap sama. Deployment ini tidak menjalankan
SQL, backfill, aktivasi vendor, membuat akun atau mengubah konfigurasi cloud.
[Bukti migration](qualification-workflow-evidence/PRODUCTION_MIGRATION_CHECKS.json).

## UAT pengguna

1. Login sebagai Sourcing; buka kandidat dan periksa checklist serta status otomatis.
   Membuka/refresh detail sebagai petugas bisa menyelaraskan status lama dan audit.
2. Saat benar-benar menambah kandidat, sampel atau follow-up, pastikan PIC default
   sesuai akun Sourcing aktif; perubahan PIC manual tetap dapat dilakukan.
3. Lengkapi bukti nyata, ajukan sekali, pastikan masuk antrean persetujuan.
4. Login Direksi/Super Admin; periksa dasar pengajuan dan keputusan. Aktivasi hanya
   dilakukan bila memang disetujui secara operasional dan syaratnya terpenuhi.
5. Pastikan pilihan/foto Ofissio, peta satelit, Vendor Aktif, dan modul aset tetap berjalan.

Jangan memakai data dummy permanen atau membuat akun produksi untuk UAT tanpa izin.
Rollback frontend saja ke versi lama akan menampilkan kembali dropdown yang ditolak
backend. Utamakan perbaikan frontend; rollback database memerlukan review dan izin
terpisah, serta menolak penghapusan bukti pengajuan yang telah terisi.
