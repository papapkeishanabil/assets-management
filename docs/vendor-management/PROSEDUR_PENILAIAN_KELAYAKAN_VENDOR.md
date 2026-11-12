# Prosedur penilaian kelayakan calon vendor

**Penyempurnaan 12 November 2026: alur kelayakan otomatis sudah aktif di produksi.**
[Bukti rilis](QUALIFICATION_FRONTEND_RELEASE_20261112.md).
Dropdown “Ubah Kelayakan” di detail dan form profil diganti status baca-saja dan
tindakan berikutnya. Filter kelayakan pada daftar tetap tersedia.

| Kejadian operasional | Hasil sistem setelah rilis penyempurnaan |
|---|---|
| Calon vendor dicatat tanpa data evaluasi | Prospek |
| Data kapasitas/harga/MOQ/lead time/termin/legalitas diperiksa dan dicatat, tahap verifikasi dimulai, lokasi ditambahkan, atau brief sampel dibuat | Evaluasi otomatis |
| Seluruh checklist profil/kontak/master, lokasi/GPS/foto/verifikasi dan QC terpenuhi | Menampilkan “Siap diajukan” dan tombol Ajukan Persetujuan; belum menjadi keputusan manajemen |
| Sourcing/HRD/Super Admin menekan Ajukan Persetujuan | Server memeriksa ulang bukti, menyimpan pengajuan dan mengubah ke Menunggu Approval |
| Bukti berubah atau QC perlu revisi sebelum keputusan final | Pengajuan ditandai tidak berlaku; kembali ke Evaluasi dan perlu diajukan ulang |
| Direksi/Super Admin menilai bukti pada tab Keputusan | Keputusan akhir seperti sebelumnya, dengan alasan dan snapshot bukti |

Pengajuan tidak menghasilkan Disetujui atau Aktif secara otomatis. Status akhir
Disetujui/Cadangan/Ditolak/Dibekukan tidak ditimpa otomatisasi. Perubahan bukti
sesudah keputusan final tetap mengikuti pemeriksaan ulang Fase 5 sebelum aktivasi.
Jalur pengajuan staf mensyaratkan seluruh checklist lengkap; pengecualian lokasi/QC
tetap hanya melalui keputusan manajemen beralasan, tanpa melemahkan syarat identitas.

Kandidat lama yang sudah memiliki sampel tidak diubah massal oleh migration.
Ketika petugas berwenang membuka/refresh detail, server menyelaraskan status dari
pekerjaan yang tercatat dan mencatat perubahan di Riwayat. Pembaca Direksi mendapat
hasil turunan tanpa perubahan data. Dashboard Sourcing menampilkan kandidat unik
yang perlu melengkapi bukti, siap diajukan dan menunggu keputusan.

Perubahan pada data vendor/sampel/QC memicu sinkronisasi dalam transaksi yang sama.
File yang dihapus langsung dari Storage terdeteksi saat checklist/monitoring
diperiksa; refresh detail oleh petugas menandai pengajuannya tidak berlaku.
Tidak ada scheduler atau notifikasi baru yang dijanjikan oleh penyempurnaan ini.
Riwayat pengajuan dan audit tidak dapat diedit/dihapus role aplikasi; pengajuan
serentak/retry tidak menggandakan catatan. Rollback otomatis ditolak jika sudah
ada bukti pengajuan, agar riwayat tidak hilang.

Migration baru: `202611120001_vendor_qualification_workflow.sql`; rollback manual
di `supabase/rollbacks/`, bukan folder migration otomatis. Rilis memerlukan
preflight read-only/backup terbaru, persetujuan migration terpisah, lalu
persetujuan deployment frontend. Pengaturan PIC otomatis lokal ikut dipertahankan.
[Bukti uji lokal](qualification-workflow-evidence/RESULTS.json),
[rehearsal clone](qualification-workflow-evidence/CLONE_REHEARSAL.json).

Status per 11 November 2026: pendataan, follow-up, lokasi, GPS/foto,
**Pengujian Sampel/Hasil QC (Fase 4) dan Persetujuan/Aktivasi (Fase 5) sudah
tersedia di produksi** sesuai izin modul/peran. Mengganti tahap proses menjadi
“Menunggu Approval” tidak menghasilkan persetujuan. Lulus QC, keputusan manajemen
dan aktivasi operasional adalah tindakan terpisah.
[Bukti rilis dan checklist UAT](PHASE45_PRODUCTION_RELEASE_20261111.md).

| Langkah | Petugas | Pemeriksaan dan bukti | Ketersediaan |
|---|---|---|---|
| 1. Daftarkan kandidat | Sourcing/Resources | Nama usaha, kategori/spesialisasi, kontak, wilayah, PIC internal | Tersedia di Calon Vendor |
| 2. Verifikasi profil dan kemampuan | Sourcing/Resources | Kontak dapat dihubungi, jenis pekerjaan sesuai, kapasitas, MOQ, lead time, harga indikatif dan syarat pembayaran; catat informasi dan tindak lanjut | Profil dan Follow-Up tersedia |
| 3. Survei fasilitas | Sourcing/Resources; verifikasi oleh HRD/Super Admin | Alamat, GPS fasilitas sebenarnya, foto tampak luar/produksi/mesin yang relevan; cek kecocokan lokasi | Lokasi & Foto dan Peta tersedia; Sourcing tidak menetapkan status terverifikasi |
| 4. Uji sampel dan QC | Sourcing mengoordinasikan; petugas QC memeriksa | Brief/spesifikasi, sampel, hasil pemeriksaan, kekurangan dan revisi; setiap pemeriksaan ulang menjadi putaran baru | Tersedia di Pengujian Sampel/Hasil QC |
| 5. Putuskan kelayakan | Direksi/Super Admin | Tinjau hasil profil, lokasi, sampel/QC dan pertimbangan komersial; keputusan Disetujui/Cadangan/Ditolak/Dibekukan disertai alasan | Tersedia di Persetujuan Vendor |
| 6. Aktifkan untuk operasional | Approver melalui tindakan aktivasi | Persetujuan sah, lokasi utama/GPS/foto dan syarat QC atau pengecualian beralasan; cek duplikasi master dan relasi aset | Tersedia di Persetujuan Vendor |

**Penyesuaian rubrik Jahit — selesai lokal 12 November, belum dirilis.** Setelah
migration/deployment rubrik disetujui, kategori **Jahit** dengan sumber bahan
**HARMAS** memakai Kesesuaian Model & Detail, Ketepatan Ukuran, Kualitas Jahitan,
Penanganan Bahan HARMAS, Finishing, serta Ketepatan Pola & Potongan.
Jenis kain, warna awal dan gramasi adalah spesifikasi bahan HARMAS. Nilai vendor
atas pengerjaan serta penanganan bahan; catat cacat bawaan kain secara terpisah
di temuan. Ukuran mengikuti tabel/toleransi pada brief, bukan angka toleransi
yang ditentukan sepihak aplikasi. Nama serta petunjuk tersimpan per pemeriksaan;
koreksi lama tetap memakai rubrik asli. [Laporan](SEWING_QC_RUBRIC_IMPLEMENTATION_20261112.md).

Rubrik umum QC Fase 4 mencakup kesesuaian spesifikasi, ukuran/gramasi, hasil
pengerjaan, bahan/warna, finishing, dan fungsi/ketahanan, dengan skor 1–5. Parameter
yang relevan, bobot dan batas lulus harus disepakati manajemen sesuai kategori;
aplikasi menghitung nilai berbobot dari rubrik dan memvalidasi batas
lulus yang wajib diisi per pemeriksaan. Belum ada ambang perusahaan yang
ditetapkan otomatis oleh aplikasi. Jika sampel perlu revisi,
vendor memperbaiki dan menjalani pemeriksaan ulang. Lulus QC tetap memerlukan
keputusan manajemen dan tindakan aktivasi terpisah.

Tidak ada role/login QC baru. Dalam Fase 4, Sourcing memasukkan hasil atas
nama pemeriksa QC dengan nama/tanggal pemeriksa, bukti, identitas penginput dan
riwayat koreksi. Sourcing tidak mendapat kewenangan persetujuan akhir.

Panduan layar, alur status sampel dan batas akses (hasil regresi rilis: 75/75):
[Fase 4 — kesiapan lokal](PHASE4_LOCAL_READINESS_20261111.md).

Panduan Persetujuan Vendor dan aktivasi eksplisit, snapshot bukti, pengecualian
beralasan, pemakaian ulang master dan batasan operasional:
[Fase 5 — kesiapan lokal](PHASE5_LOCAL_READINESS_20261111.md). Keputusan koreksi
dibuat sebagai keputusan baru; tidak menghapus keputusan sebelumnya. Perubahan
bukti setelah persetujuan memerlukan penilaian ulang sebelum aktivasi. Dibekukan
tidak otomatis menonaktifkan master vendor existing atau memutus relasi aset.

Staf melengkapi profil, komunikasi dan lokasi, lalu mengoordinasikan sampel dan
mencatat hasil QC melalui fitur yang tersedia. Direksi/Super Admin meninjau
checklist, mencatat keputusan, kemudian melakukan aktivasi eksplisit bila layak.
Uji tulis/aktivasi di produksi memakai data dan cakupan yang disepakati;
indikator tahap proses saja bukan bukti bahwa pemeriksaan QC telah dilakukan.

Profil **vendor aktif terhubung**, seperti Agus Kartiwa pada gambar pengguna,
dibuat untuk menghubungkan master vendor yang sudah aktif ke fasilitas/lokasi.
Label “Disetujui/Aktif” pada profil tersebut tidak membuktikan bahwa alur QC baru
telah dijalankan. Profil ini dipertahankan dan dikelompokkan terpisah dari prospek baru.

Rujukan desain: HANDOFF_CODEX.md §8, AUDIT_DAN_RENCANA_IMPLEMENTASI.md bagian C–G.

## Acuan produk dari Ofissio (tersedia; pencarian dikonfirmasi pengguna 12 November)

User memilih Ofissio sebagai satu sumber katalog, termasuk produk Sasienala yang
tersedia di sana. Pada Tambah Sampel, pilih sumber katalog, cari kode/nama produk
(misalnya KS-003 atau SN), lalu pilih kartu foto. Isi brief pekerjaan/warna/ukuran,
vendor, penyedia bahan dan target seperti biasa. Sistem menyimpan salinan foto
serta informasi acuan permanen untuk dibandingkan dengan hasil QC. Produk custom
klien Harmas tetap dapat diisi manual. Pemilihan produk bukan pemesanan barang atau
persetujuan vendor. Penyimpanan sampel nyata/UAT seluruh role tetap perlu diuji
pengguna. [Status implementasi dan rilis](OFISSIO_RELEASE_READINESS_20261111.md).
