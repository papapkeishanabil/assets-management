# Migration produksi rubrik Jahit — 13 November 2026

Pembaruan: frontend `acd87933` sudah berhasil dipromosikan setelah konfirmasi
spesifik user. [Laporan rilis lengkap](SEWING_QC_PRODUCTION_RELEASE_20261113.md).
Bagian kesiapan/promosi berikut merekam checkpoint sebelum konfirmasi tersebut.

Migration `202611120002_vendor_sewing_qc_rubric.sql` berhasil COMMIT dan diverifikasi
pada 10.23 WIB. Pengguna memberi izin eksplisit “Setuju migration rubrik Jahit ke produksi”.
SHA-256 SQL: `45434d47361ecee6781ffd1717d0e0beec854758f0cde966429083b2c37d1a29`.

Delapan pemeriksaan produksi lulus: RLS panduan, lingkup Jahit/HARMAS, enam seed,
ketepatan policy, pencabutan privilege berbahaya, helper privat, body RPC pencatatan
dan body helper. Perbandingan before/after mempertahankan 29 baseline tabel/data,
owner, ACL, RLS, policy dan guard. Hasil QC lama serta master parameter umum tidak
ditulis/backfill. Tidak ada akun/fixture bisnis atau aktivasi vendor.
[Bukti](sewing-qc-evidence/PRODUCTION_MIGRATION_CHECKS.json).

## Backup final

`D:\Backups\harmas-pre-sewing-qc-20261113-032141-03723c98`

- Dump SHA-256: `e4559f80ab12a211e1b1e7b8983e3c99352058d0bd054348234cfd1a9849cb8c`.
- 150 tabel/1.922 baris diverifikasi lewat restore dan perbandingan COPY.
- 98 file Storage, termasuk tiga privat, lengkap dan terverifikasi checksum.
- Clone offline tidak mengekspos port dan telah dihentikan.
- Full restore platform/global roles tidak diklaim.

## Kendala dan penyelesaian

Data vendor, lokasi dan autentikasi berubah selama beberapa pemeriksaan awal;
backup diperbarui dan pengguna menjeda input. Satu foto acuan baru dipulihkan dari
URL publik Ofissio yang tercatat pada backup, cocok ukuran/SHA-256/ETag MD5,
tanpa mengubah akses bucket atau mengambil service key.

Percobaan terminal melewati batas waktu; pemeriksaan read-only membuktikan rollback
pertama: objek baru absen, RPC asli, tidak ada transaksi/lock dan snapshot sama
persis dengan backup. Retry file terinterupsi dan Docker Desktop kemudian berhenti;
sesi koneksi runtime terhapus. Setelah Docker pulih, helper final memeriksa outcome
secara read-only dan memastikan migration belum terpasang sebelum melanjutkan.
Record izin lama tetap consumed, tidak di-reset.

Wrapper pemeriksaan akhir dioptimasi untuk menghitung snapshot satu kali dan memakai
`SET LOCAL jit=off` pada sesi rilis; file SQL migration dan seluruh guard tetap sama.
[Lima uji clone](sewing-qc-evidence/CACHED_GUARD_TESTS.json) membuktikan data/RLS/policy
yang diubah tetap ditolak. Empat uji startup menolak izin hilang tanpa menyentuh
record izin asli. Transaksi final mengembalikan marker COMMIT dan seluruh postcheck lulus.

## Frontend masih menunggu promosi

Feature commit `acd87933b7b82f7c97772cf2b72afd4f4bf85aa0` sudah di staging:
`dpl_Dgx9E54QU5kwdppRtH44zxvdbb4e`, READY, target production tanpa alias utama.
Staging lulus 17 hash asset dan delapan guard login; Ofissio, kelayakan/PIC dan peta
satelit tercakup. Main masih rilis `156d67bb`.

Pengguna sebelumnya meminta “deploy”, tetapi dua promosi MCP ditolak auto-review.
Review membaca izin untuk frontend lama dan tidak menerima catatan agen sebagai
konfirmasi pengguna untuk target acd87933. Tidak dilakukan bypass CLI/alias.
Konfirmasi eksplisit target commit/deployment/domain diperlukan oleh review sebelum
mencoba kembali. Tidak ada push Git atau perubahan env cloud.

Input QC kontekstual dari frontend lama sementara ditolak backend; versi baru akan
diaktifkan setelah promosi disetujui. Sesudah promosi: cocokkan 17 asset, delapan
SPA/login guard, PWA dan konfigurasi Auth; kemudian UAT pengguna pada pemeriksaan
QC baru dan koreksi lama. Jangan membuat akun atau data dummy produksi tanpa izin.
