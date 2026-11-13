# Rilis rubrik Jahit bahan HARMAS — 13 November 2026

Frontend commit `acd87933b7b82f7c97772cf2b72afd4f4bf85aa0` sudah aktif di
<https://harmas-asset-management.vercel.app>. Deployment READY:
`dpl_Dgx9E54QU5kwdppRtH44zxvdbb4e`.

Pengguna memberi konfirmasi spesifik “Setuju promosi acd87933 ke produksi HARMAS”.
Promosi MCP memakai build production staging yang sama tanpa rebuild. Dua penolakan
auto-review sebelumnya diselesaikan dengan konfirmasi tersebut; tidak dilakukan
bypass CLI/alias. Tidak ada push Git atau perubahan environment cloud.

## Yang tersedia

QC baru untuk kategori **Jahit** dengan bahan **HARMAS** menampilkan:

- Kesesuaian Model & Detail.
- Ketepatan Ukuran.
- Kualitas Jahitan.
- Penanganan Bahan HARMAS.
- Finishing.
- Ketepatan Pola & Potongan.

Petunjuk menjelaskan aspek pengerjaan dan memisahkan cacat bawaan kain dari
kesalahan vendor jahit. Jenis kain, warna awal dan gramasi adalah spesifikasi
bahan yang disediakan HARMAS. Kategori/bahan lain tetap memakai rubrik umum.
Nama/petunjuk tersimpan per putaran; hasil dan koreksi QC lama mempertahankan
snapshot aslinya. Formulir dengan rubrik basi ditolak saat disimpan.

## Verifikasi

| Area | Hasil |
|---|---|
| Migration `202611120002` | COMMIT terkonfirmasi, 8/8 postcheck PASS |
| Baseline data/security | 29 tabel existing, owner, ACL, RLS/policy dan guard dipertahankan |
| Backup final | Restore 150 tabel/1.922 baris dan 98 file Storage terverifikasi |
| Staging | 17/17 hash, 8/8 SPA/login guard PASS |
| Main sesudah promosi | 17/17 hash, 8/8 SPA/login guard PASS |
| Konfigurasi Auth publik dan PWA terbaru | PASS |
| Error browser / request tulis probe | 0 / 0 |

[Bukti database](sewing-qc-evidence/PRODUCTION_MIGRATION_CHECKS.json),
[bukti frontend](sewing-qc-evidence/PRODUCTION_FRONTEND_CHECKS.json),
[izin promosi](sewing-qc-evidence/EXACT_PROMOTION_APPROVAL.json),
[riwayat migration dan kendala](SEWING_QC_PRODUCTION_MIGRATION_20261113.md).

Browser produksi memakai jaringan langsung dan sesi anonim; seluruh request tulis
diblokir probe. Ini tidak mengklaim UAT bisnis setelah login. Pemeriksaan PWA
mencocokkan service worker dan bundle terbaru; pembaruan cache setiap perangkat
belum diuji. Tampilan lama dapat dimuat ulang dengan Ctrl+F5.

## UAT pengguna

Input HARMAS sudah dapat dilanjutkan. Pada akun Sourcing/Super Admin berizin QC,
buka sampel Jahit dengan bahan HARMAS yang benar-benar siap diperiksa, kemudian
Catat Hasil QC. Pastikan enam nama/petunjuk muncul, isi hasil nyata, simpan, dan buka
kembali. Periksa hasil lama melalui koreksi: rubrik asli harus tetap tampil.
Admin HRD/Super Admin dapat menyesuaikan panduan untuk putaran berikutnya melalui
Kelola Rubrik QC. Pilihan Ofissio, peta satelit dan alur persetujuan tetap tersedia.

Tidak perlu menjalankan ulang migration atau membuat akun/fixture produksi untuk
UAT ini. Persetujuan/aktivasi vendor tetap terpisah dari hasil QC. Rollback frontend
ke versi sebelum rubrik dapat menampilkan UI yang ditolak backend; pemulihan database
memerlukan review/izin tersendiri dan menjaga bukti QC yang telah terpakai.
