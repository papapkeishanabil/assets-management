# Koreksi SKU KK-013 — 13 November 2026

**Pembaruan setelah SSH berhasil:** source aktif Ofissio memang memisahkan
SKU induk teknis OFS dari modelCode. Database produk 728 sudah mempunyai
`ofissio_model_code=KK-013`; API katalog belum mengekspor field tersebut.
Diagnosis awal dan rencana mengganti SKU sumber di bawah perlu ditinjau ulang;
izin satu SKU belum dieksekusi. Perbaikan tampilan dengan alias masih bersifat
sementara, bukan kontrak integrasi permanen. Baca
[hasil investigasi VPS](OFISSIO_SKU_GINEE_INVESTIGATION_20261113.md) sebelum rilis
atau perubahan data. Tidak ada perubahan SKU/stok/deployment dalam audit ini.

Status: perbaikan HARMAS selesai lokal; belum deployment/push. User kemudian
menyetujui **“Setuju koreksi SKU produksi Ofissio”**, khusus produk 728 dan payload
SKU yang tercantum pada rencana. Koreksi belum dieksekusi: tidak ada kredensial
WooCommerce di environment sesi maupun file konfigurasi standar repo Ofissio.
Pertanyaan cara menyediakan akses sudah dikirim (terminal tersembunyi atau
administrator mengubah melalui UI lalu diverifikasi). Izin koreksi tetap berlaku;
tidak perlu meminta persetujuan SKU ulang. Tidak ada migration HARMAS.

## Temuan dan perubahan

Pemilik produk mengonfirmasi SKU yang benar adalah **KK-013**. Pemeriksaan GET
publik menunjukkan WooCommerce produk `728` dan katalog Ofissio `wc-728`, nama
`Kemeja Kerja KK-013`, slug `kemeja-kerja-kk-013`, sama-sama mengirim SKU
`OFS-5003a91c-e364-4474-b66c-1ae8b9816f04`. Mapper Ofissio mengambil `raw.sku`,
edge HARMAS meneruskannya, dan RPC menyimpan SKU ke sampel/acuan. Kode panjang
bukan dibuat komponen UI HARMAS. Proses historis yang pertama kali membuat SKU
panjang belum diketahui; tidak mengklaim penyebab impor/UUID otomatis terbukti.

HARMAS kini mempunyai **satu alias tampilan eksplisit** dari SKU lama yang
dikonfirmasi ke `KK-013`, dalam `src/lib/vendor-product-code.js`. Tidak mengambil
kode dari nama dengan regex, sehingga kode normal, varian dan produk lain tidak
ditebak. Alias dipakai pada picker/produk terpilih, form, detail acuan, ringkasan
sampel dan daftar. Pencarian KK-013 juga menyertakan SKU tersimpan lama; filter
arsip, pagination dan RLS tetap digunakan.

Ini penanganan tampilan untuk data sumber yang salah, bukan koreksi WooCommerce.
Request katalog tetap mengirim SKU sumber yang sebenarnya agar pemeriksaan
identitas dan snapshot server tetap konsisten. Edit sampel lama mempertahankan
kode terkunci; tidak ada perubahan foto, QC, riwayat atau snapshot tersimpan.
Sampel terkait baru yang diisi manual memakai kode yang sudah dikoreksi.
Setelah SKU sumber diperbaiki, sampel Ofissio baru otomatis mengirim/menyimpan
KK-013 melalui alur server yang sama. Alias tetap diperlukan untuk acuan historis.

## Berkas

- `src/lib/vendor-product-code.js`: alias eksplisit dan pencarian kode lama.
- `src/lib/vendor-sampling.js`: filter pencarian mengikutkan alias.
- `src/components/vendor/OfissioProductPicker.jsx`
- `src/components/vendor/SampleProductReference.jsx`
- `src/components/vendor/SampleDetailModal.jsx`
- `src/components/vendor/SampleFormModal.jsx`
- `src/components/vendor/VendorSamplesPanel.jsx`
- `scripts/test-vendor-product-code.mjs` dan dua fixture browser senama.
- `scripts/probe-vendor-product-code.mjs`: GET publik tanpa kredensial.
- `product-code-evidence/`: hasil uji, screenshot sintetis dan rencana koreksi sumber.

## Pengujian

`node scripts/test-vendor-product-code.mjs`: **8/8 PASS**, meliputi alias khusus
tanpa menebak kode lain, detail lama tanpa tulis database, mobile tanpa overflow,
picker/form yang menampilkan KK-013 tetapi mengirim SKU sumber asli, sumber yang
telah dikoreksi, edit catatan tanpa menulis ulang kode terkunci, pencarian sampel
lama dengan filter arsip, dan tidak ada exception browser/request eksternal lolos.
API seluruhnya fixture loopback; font eksternal dicegat lokal. Screenshot memakai
foto fixture uji KS-003, bukan bukti foto produk KK-013 produksi.

Percobaan pertama lulus tujuh skenario fungsional tetapi assertion jaringan gagal
karena font aplikasi mencoba Google Fonts (sudah diblokir). Runner diperbaiki agar
font dilayani fixture kosong dan percobaan final lulus seluruh skenario.

`npm.cmd run build`: **PASS**, termasuk PWA. Peringatan ukuran bundle besar yang
ada sebelumnya tetap muncul. Build lokal turut memuat perubahan peta yang sudah
ada di working tree; jangan memakai artifact working tree ini untuk rilis. Bila
deployment disetujui, bangun sumber koreksi SKU terisolasi dari perubahan lain.

## Koreksi permanen dan rilis

Rencana tepat dan rollback ada di
[`OFISSIO_SOURCE_CORRECTION_PLAN.json`](product-code-evidence/OFISSIO_SOURCE_CORRECTION_PLAN.json):
hanya `PUT /wp-json/wc/v3/products/728` dengan `{"sku":"KK-013"}`. Sebelum eksekusi,
gunakan izin perubahan data produksi Ofissio yang sudah diberikan, backup objek/variasi terbaru, pastikan
tidak ada konflik SKU, dan periksa ulang baseline produk. Setelahnya bandingkan
field lain, variasi, respons publik dan katalog. Tidak mengubah order/quotation
lama ataupun snapshot HARMAS. Form katalog yang sudah terbuka sebelum koreksi
sumber mungkin harus memuat ulang pilihan produk karena SKU berubah.

Deployment frontend memerlukan persetujuan terpisah. Tidak ada database produksi
yang ditulis, migration/push/deploy dilakukan, kredensial dibaca, atau repo Ofissio
yang diubah pada pekerjaan ini. Pemeriksaan live hanya GET publik tanpa akun.
Rollback frontend: rilis ulang versi sebelum koreksi; tidak memerlukan SQL.
