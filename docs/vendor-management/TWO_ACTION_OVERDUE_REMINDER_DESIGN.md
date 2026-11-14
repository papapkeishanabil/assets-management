# Pengingat sampel: hanya hasil yang melewati target

Rancangan lanjutan untuk pilihan user: pengingat di luar aplikasi juga.
**DITUNDA atas jawaban user "skip dulu" pada 14 November 2026.** HARMAS belum
memiliki layanan pengirim email/WhatsApp maupun domain sendiri. Pertanyaan jenis
email pengirim dilewati; tidak ada pertanyaan konfigurasi yang masih menunggu.
Belum diaktifkan, belum ada pengiriman, dan penyedia email/WhatsApp belum dipilih.
Kode existing yang ditemukan hanya web push; jangan memakai kredensial Ofissio
atau SMTP Auth Supabase tanpa konfigurasi/izin pengiriman yang sesuai.

## Kejadian yang layak diingatkan

- Penugasan berjalan, belum ada hasil QC untuk siklus saat ini, dan target selesai
  sudah lewat menurut Asia/Jakarta. Tidak mengirim pada setiap status internal.
- Revisi memakai batas revisi dari QC terbaru, bukan target penugasan awal.
- Selesai atau dibatalkan: hentikan pekerjaan pengiriman yang belum dikirim.
- Target kosong/tidak valid atau PIC tidak aktif: tampilkan kebutuhan koreksi
  pada monitoring admin, jangan mengirim ke penerima lain secara otomatis.

Form penugasan baru default target hari ini dan dapat diubah. Target masih tipe
tanggal, sehingga overdue dimulai setelah hari target berakhir di WIB. Pemindaian
terjadwal berikutnya boleh mengirim setelah kondisi itu benar; jadwal aktual
harus ditetapkan saat kanal diaktifkan. Tidak membutuhkan Herman membuka Dashboard.

## Outbox dan pencegahan duplikasi

Migration berikutnya menambah tabel vendor_* khusus outbox, bukan memakai tabel
idempotensi simpan sampel sebagai bukti pengiriman. Kunci unik satu kejadian:
`(sample_id, event_kind, effective_due_date, cycle_basis)`; basis siklus pertama
adalah penugasan, basis revisi adalah ID QC yang meminta revisi. Hari pemindaian
tidak menjadi bagian kunci: pemindaian ulang tidak menciptakan pesan harian baru.

Worker hanya dapat dijalankan backend terautorisasi. Claim dengan row lock dan
lease, kemudian periksa ulang keadaan sampel, batas waktu, dan PIC sebelum kirim.
Perubahan deadline membatalkan kejadian lama yang belum dikirim; kejadian baru
baru dibuat ketika batas barunya benar-benar lewat. Koreksi QC dan pembatalan
harus dievaluasi ulang sebelum pengiriman agar pesan lama tidak salah sasaran.

Kirim ke PIC sampel yang aktif dengan alamat/nomor yang telah dikonfirmasi, bukan
ke seluruh role atau otomatis ke Direksi. Pesan cukup memuat kode sampel, vendor,
target, dan tautan aplikasi yang tetap memerlukan login. Jangan mengirim signed
URL foto, dokumen privat, detail skor, API key, atau token sesi dalam pesan.

Penyedia yang mendukung idempotency key menggunakan kunci kejadian yang sama.
Unique key database hanya menjamin satu pekerjaan logis; SMTP biasa tidak dapat
menjamin pengiriman fisik exactly-once. Timeout sesudah send yang ambigu harus
menjadi UNKNOWN dan ditinjau/di-reconcile melalui provider, bukan blind resend.
Jangan menjanjikan bebas duplikat pada provider tanpa kontrak idempotensi.

## Konfigurasi yang masih diperlukan

Lanjutkan pemilihan kanal hanya jika user meminta melanjutkan pengingat eksternal.
Saat itu pastikan jenis email atau WhatsApp yang tersedia, verifikasi pengirim,
serta kebutuhan domain berdasarkan ketentuan penyedia yang berlaku. Resend baru
usulan awal dan belum dipilih/diaktifkan; jangan menganggap pengirim siap pakai
tanpa domain. Simpan secret hanya di environment backend yang dipilih; jangan
kirim secret ke chat/commit atau bundle frontend. Biaya, penerima, jadwal dan
retry policy ditentukan setelah kanal diketahui. Tidak membuat akun layanan,
outbox/cron produksi, mengaktifkan job, atau mengirim pesan nyata pada tahap ini.

Uji sebelum aktivasi kelak: scan dua kali, dua worker bersamaan, deadline berubah,
hasil masuk sesudah claim, pembatalan, PIC berganti/nonaktif, provider gagal,
timeout ambigu dan retry dengan idempotency key yang sama. Pengiriman produksi
dan deployment scheduler memerlukan persetujuan setelah konfigurasi direview.
