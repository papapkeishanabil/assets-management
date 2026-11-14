# Panduan tindakan sampel untuk staf Resource

**14 November 2026 — implementasi lokal teruji; belum deploy.**

User menunjukkan sampel Sedang QC dengan nol putaran QC dan mengeluhkan bahwa
Herman maupun user tidak memahami kapan memperbarui status. Screenshot yang
diberikan memperlihatkan tombol Perbarui Status dan Catat Hasil QC dengan bobot
visual serupa, tetapi tidak menjelaskan tindakan yang harus dilakukan.

Implementasi mengikuti pilihan lokal tanpa ekspor kode sebelumnya. Tidak memakai
layanan desain eksternal atau mengubah produksi. Ini review terbatas screenshot
user dan komponen lokal dengan fixture, bukan audit akun produksi secara penuh.

## Perilaku baru

| Status tersimpan | Instruksi/tindakan utama | Hasil setelah konfirmasi |
|---|---|---|
| Brief Dibuat | Tugaskan ke Vendor | Ditugaskan; tanggal, target dan PIC diisi |
| Ditugaskan | Vendor Mulai Mengerjakan | Dikerjakan; fakta dikonfirmasi staf |
| Dikerjakan | Sampel Sudah Diterima | Sampel Diterima; waktu penerimaan aktual |
| Sampel Diterima | Mulai Pemeriksaan QC | Sedang QC; khusus izin input QC |
| Sedang QC | Catat Hasil QC | Form QC existing; server menentukan Selesai/Perlu Revisi |
| Perlu Revisi | Vendor Mulai Revisi | Dikerjakan; target baru dan catatan wajib |
| Selesai | Penjelasan hasil/keputusan berikutnya | Tidak menyiratkan Lulus/disetujui/aktif |
| Dibatalkan | Penjelasan penutupan dan riwayat | Tidak ada tindakan progres lanjutan |

Satu kartu Langkah berikutnya ditempatkan sebelum acuan produk pada detail agar
tidak tertutup foto/brief panjang. PIC dan target terlewat tampil dengan teks.
Daftar sampel juga mempunyai kolom Langkah berikutnya / PIC, sehingga tugas dapat
dikenali sebelum detail dibuka. Tidak menambah angka agregat dari satu halaman
yang dapat disalahartikan sebagai seluruh pekerjaan.

Form konfirmasi tidak lagi meminta pengguna memilih status. Hanya field relevan
yang tampil: waktu penugasan/target/PIC untuk penugasan, waktu penerimaan untuk
barang diterima, dan target/catatan ketika revisi dimulai. Field lain tidak dikirim
ulang sehingga tanggal/PIC/catatan lama tidak tertimpa saat konfirmasi sederhana.
Pembatalan terpisah dari aksi utama, wajib alasan, dan tidak menghapus riwayat.

## Langkah yang ditinjau

1. **Masuk dari daftar — diperbaiki:** tugas/PIC/target kini terlihat di setiap row.
   Bukti `sample-action-evidence/SAMPLE_LIST_NEXT_ACTION.png`.
2. **Buka detail — diperbaiki:** pada Sedang QC, satu CTA Catat Hasil QC menonjol,
   disertai informasi belum ada QC. Bukti `QC_NEXT_ACTION_LIGHT.png` dan
   `QC_NEXT_ACTION_MOBILE_DARK.png`; identitas pada gambar seluruhnya fixture.
3. **Konfirmasi kejadian — diuji:** barang diterima meminta waktu nyata, tanpa
   dropdown/field penugasan yang tidak relevan. Bukti `RECEIPT_CONFIRMATION.png`.
4. **Mulai/input QC — diuji pada fixture:** form QC existing dapat dibuka; membuka
   form tidak melakukan update. Nama/model Ofissio dan acuan tetap utuh.
5. **Revisi/pembatalan/penutupan — diuji:** alasan wajib, target revisi dapat diisi,
   status final tidak dapat dipilih melalui form progres, data stale ditolak.

Review visual memperbaiki kontras label overdue pada tema terang memakai
badge-yellow existing dan foreground tombol baru yang terbaca pada kedua tema.
Teks dan ikon mendampingi warna. Screenshot bukan bukti kepatuhan aksesibilitas
menyeluruh; alur akun produksi dan penggunaan assistive technology belum diaudit.

## File dan pengujian

- `src/lib/vendor-sample-actions.js`: instruksi tiap tahap dan hitung target lewat
  berdasarkan pergantian hari WIB; tidak mengubah data.
- `src/components/vendor/SampleNextAction.jsx`: kartu panduan dan CTA sesuai izin.
- `src/components/vendor/SampleDetailModal.jsx`: integrasi CTA dan pembatalan.
- `src/components/vendor/SampleStatusModal.jsx`: konfirmasi tindakan yang terbatas.
- `src/components/vendor/VendorSamplesPanel.jsx`: langkah/PIC terlihat di daftar.
- `scripts/test-vendor-sample-actions.mjs` dan dua fixture browser: pengujian lokal.

**17/17 skenario** termasuk batas hari WIB, konfirmasi, payload minimum, waktu
penerimaan, alasan revisi/pembatalan, submit ganda, stale update, izin QC/read-only,
status terminal, dark/mobile, daftar dan isolasi jaringan. **10/10 regresi Ofissio**
memastikan model, SKU asli, acuan historis, pemilihan, edit terkunci dan pencarian
tetap benar. Harness regresi hanya disalin ke `.vercel` dengan lokasi bukti berbeda;
source/histori bukti rilis Ofissio tidak ditimpa. **npm run build/PWA PASS** dengan
peringatan ukuran chunk utama existing.

Bukti mesin: [LOCAL_RESULTS.json](sample-action-evidence/LOCAL_RESULTS.json),
[regresi Ofissio](sample-action-evidence/ofissio-regression/LOCAL_RESULTS.json),
[review/pin sumber](sample-action-evidence/IMPLEMENTATION_REVIEW.json).
Fixture memakai envDir kosong, URL/key sintetis loopback, seluruh trafik API
diintersep dan host eksternal diblokir. Tidak ada akun dummy, query/write produksi,
SQL/migration baru, push atau deploy. Audit trail tetap melalui trigger dan guard
database existing; optimistic `updated_at` tetap dipakai.

## Batas otomatisasi dan pekerjaan berikutnya

Hasil QC sudah menentukan status sampel melalui backend existing. Kejadian fisik
(vendor mulai kerja/barang tiba) harus dikonfirmasi manusia; lewatnya tanggal
tidak membuktikan kejadian itu terjadi. Badge deadline bersifat tampilan ketika
data dilihat, bukan notifikasi atau scheduler baru.

Pertanyaan async masih menunggu: pengingat di aplikasi saat login atau juga
WhatsApp/email di luar aplikasi? Task inbox saat login dan pengingat terjadwal
belum dibuat. Pilihan ini menentukan pekerjaan selanjutnya untuk risiko lupa;
jangan menyatakan seluruh masalah awareness sudah teratasi oleh kartu detail.

Belum ada izin deploy perubahan ini. Build working tree juga memuat perubahan
peta lain di luar scope, sehingga rilis kelak harus dari source commit terisolasi.
Izin rilis Ofissio/source 014e19a7 yang sudah digunakan tidak boleh dipakai ulang.
