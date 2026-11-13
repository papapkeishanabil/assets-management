# Rubrik QC jasa jahit dengan bahan HARMAS

**Rilis sudah aktif 13 November:** migration dan frontend `acd87933` terverifikasi
di produksi. Catatan persiapan di bawah adalah riwayat implementasi.
[Hasil rilis](SEWING_QC_PRODUCTION_RELEASE_20261113.md).

Backup 13 November sudah terverifikasi: 151 tabel/1.889 baris dan 97 file Storage
(dua privat). Preflight READ ONLY, uji restore/COPY dan rehearsal migration/rollback
offline lulus; 29 baseline dan security existing tetap utuh. Clone dihentikan dan
password dibersihkan. Percobaan autentikasi pertama gagal sebelum backup; percobaan
ulang berhasil. Helper migration satu izin telah disiapkan dan dua guard startup
lulus, tetapi belum diberi izin atau dijalankan. [Bukti](sewing-qc-evidence/BACKUP_READINESS.json).

Pembaruan 13 November: pengguna menyetujui deployment dengan “deploy”. Artifact
commit `acd87933` sudah di staging production tanpa domain, deployment
`dpl_Dgx9E54QU5kwdppRtH44zxvdbb4e`. Main belum dipromosikan; migration tetap memerlukan
izin terpisah sesudah backup terbaru. Izin frontend ini tidak perlu diminta ulang.
Delapan gerbang rilis offline lulus; helper backup read-only baru menunggu password
pada terminal tersembunyi. [Status dan pin sumber](sewing-qc-evidence/RELEASE_PREPARATION.json).

Status 12 November 2026: **selesai lokal, belum migration produksi atau deployment**.
Pengguna menjelaskan bahwa bahan disediakan HARMAS dan meminta rubrik diperbaiki.

## Perilaku baru

Untuk kategori Jahit dengan `material_source=HARMAS`, pemeriksaan baru memakai:

| Parameter | Dasar pemeriksaan |
|---|---|
| Kesesuaian Model & Detail | Model, kerah, manset, kantong, aksesori dan logo sesuai brief/techpack |
| Ketepatan Ukuran | Ukuran hasil jadi sesuai tabel serta toleransi HARMAS |
| Kualitas Jahitan | Tusuk, kampuh, jahitan loncat dan kekuatan sambungan |
| Penanganan Bahan HARMAS | Kerusakan/noda akibat pengerjaan dan bagian tertukar warna/lot |
| Finishing | Benang sisa, kebersihan, setrika dan bentuk akhir |
| Ketepatan Pola & Potongan | Kesesuaian pola, arah serat dan simetri |

Setiap parameter menampilkan petunjuk. Gramasi, pemilihan kain dan warna awal
bukan penilaian pembelian bahan oleh vendor jahit. Cacat bawaan bahan dicatat
terpisah pada Temuan / ketidaksesuaian. Skor tetap 1–5; bobot mengikuti parameter
dasar, dan batas lulus tetap ditentukan pemeriksa sesuai SOP, tanpa default baru.
Kategori lain dan sampel dengan bahan VENDOR/GABUNGAN tetap memakai rubrik umum.

## Penyimpanan dan keamanan

[Migration](../../supabase/migrations/202611120002_vendor_sewing_qc_rubric.sql)
menambah `vendor_qc_parameter_guides` dengan enam seed dan helper snapshot privat.
Master `vendor_qc_parameters` existing tidak diganti, dinonaktifkan atau ditulis.
ID parameter tetap sama; nama serta petunjuk yang berlaku disalin server ke
`parameter_snapshot` putaran baru. Tidak ada backfill hasil lama.

Satu fungsi existing, `vendor_record_sample_qc`, disesuaikan untuk memilih snapshot
dan membandingkan `expected_rubric` yang ditampilkan formulir dengan rubrik server.
Rubrik basi atau frontend lama yang belum menampilkan panduan ditolak untuk QC
kontekstual. Pembandingan juga mencegah perubahan arti/bobot saat formulir terbuka.
Snapshot tetap dibuat server; isi snapshot dari klien tidak dipercaya sebagai hasil.
Body baseline diperiksa dengan MD5 sebelum perubahan; fungsi yang sudah berbeda
ditolak untuk review, bukan ditimpa. Pemilik, ACL, search_path, locking, validasi
skor, koreksi beralasan, audit dan guard persetujuan/aktivasi dipertahankan.

Sourcing/HRD/Super Admin/Direksi aktif dapat membaca panduan melalui helper
`is_app_role`; hanya HRD/Super Admin dapat mengelola. Tidak ada policy yang membaca
tabelnya sendiri. Aplikasi tidak mendapat DELETE/TRUNCATE atau EXECUTE helper privat.
Form master menyediakan edit nama/petunjuk khusus tanpa mengganti parameter dasarnya.
Koreksi dan detail QC lama menggunakan snapshot tersimpan meskipun master berubah.

[Rollback manual](../../supabase/rollbacks/202611120002_vendor_sewing_qc_rubric_rollback.sql)
berada di luar folder migration otomatis. Rollback mengembalikan RPC yang direview
dan menghapus hanya tabel/helper baru, tanpa CASCADE. Ia menolak bila panduan sudah
digunakan pada QC atau administrator telah menyesuaikan seed, agar bukti/config
tidak hilang. Rollback kosong dua kali telah diuji.

## Verifikasi

| Pengujian | Hasil dan bukti |
|---|---|
| Docker sintetis: migration/idempotensi, RLS tujuh konteks role, QC baru/lama, koreksi/audit, rubrik basi, guard final | [34/34 PASS](sewing-qc-evidence/DATABASE_RESULTS.json) |
| Komponen asli pada browser loopback: nama/petunjuk, payload, validasi skor, kategori/bahan lain, koreksi, detail tersimpan, edit admin, mobile | [10/10 PASS](sewing-qc-evidence/BROWSER_RESULTS.json) |
| Clone backup offline `network=none`, tanpa port, executor `supabase_admin` | [108 tabel/hash tetap, migration dan rollback dua kali PASS](sewing-qc-evidence/CLONE_REHEARSAL.json) |
| `npm run build` dan PWA | PASS; warning chunk besar existing tetap ada |

Pengujian browser memakai data/API sintetis yang dicegat; bukan UAT login produksi.
Tidak ada koneksi produksi atau kredensial produksi pada harness.
[Desktop](sewing-qc-evidence/QC_JAHIT_DESKTOP.png) dan
[mobile](sewing-qc-evidence/QC_JAHIT_MOBILE.png).

Percobaan awal menemukan COMMIT sebaris di migration lama sehingga setup lokal
sempat tersimpan; tujuh akun fixture, izin yang baru dibuat, empat instalasi uji
dan stub employees kosong sudah dibersihkan selektif. Harness kemudian menghapus
batas transaksi migration lama dengan benar. Benturan alias PL/pgSQL pada validasi
rubrik juga ditemukan dan diperbaiki sebelum uji final. Uji final berada dalam satu
transaksi ROLLBACK dan 17 checksum tabel sebelum/sesudah identik. Clone backup
tetap utuh; pemeriksaan fungsi mengizinkan hanya perubahan rubrik yang direview,
sedangkan seluruh ACL/pemilik/config/policy/trigger existing sama.

## File implementasi

- `src/lib/vendor-qc-rubric.js`: pemilihan panduan sesuai kategori/bahan dan snapshot lama.
- `src/lib/vendor-sampling.js`: baca panduan dan penyimpanan edit administrator.
- `src/components/vendor/SampleQCModal.jsx`: nama, petunjuk, penjelasan bahan HARMAS,
  serta snapshot harapan untuk validasi server.
- `src/components/vendor/SampleDetailModal.jsx`: petunjuk tersimpan per putaran.
- `src/components/vendor/QCParametersModal.jsx`: kelola panduan kategori/bahan.
- Dua SQL migration/rollback di atas.
- `scripts/test-vendor-sewing-qc.mjs`, `scripts/test-vendor-sewing-qc-browser.mjs`,
  `scripts/test-vendor-sewing-qc-clone.mjs` serta dua fixture browser.
- Handoff, prosedur kelayakan dan bukti di `sewing-qc-evidence/`.

## Rencana rilis dan batasan

1. Review read-only objek produksi, master parameter, kategori Jahit, RLS/ACL dan
   body RPC aktual. Clone yang diuji berasal dari backup lama; bukan pengganti
   pemeriksaan live dan backup terbaru.
2. Backup produksi terbaru serta verifikasi restore, lalu minta izin khusus migration
   `202611120002`. Jangan menjalankan ulang migration kelayakan yang sudah selesai.
3. Setelah migration dan verifikasi disetujui/selesai, minta izin deployment frontend
   terpisah. Siapkan artifact dari commit terisolasi; perubahan peta lain pada working
   tree dan build lokal saat ini tidak termasuk scope rilis ini.
4. Migration harus mendahului frontend. Pada jeda tersebut UI lama akan ditolak
   saat menyimpan QC kontekstual. Frontend baru juga memerlukan RPC baru untuk
   field `expected_rubric`; jadwalkan jeda singkat input QC dan muat ulang setelah rilis.
5. UAT Sourcing: sampel Jahit/HARMAS menampilkan enam aspek, simpan hasil nyata,
   buka kembali dan cek snapshot; kategori/bahan lain tetap umum. UAT SA/HRD:
   edit panduan hanya memengaruhi putaran baru, koreksi lama mempertahankan snapshot.

Tidak ada migration/deploy/push baru atau perubahan database produksi pada pekerjaan ini.
Tidak mengeksekusi rollback lama. Rollback frontend ke versi sebelum fitur ini tetap
menolak QC kontekstual; rencanakan perbaikan frontend atau review pemulihan berizin.
