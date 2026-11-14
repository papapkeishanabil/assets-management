# Investigasi SKU Ofissio dan Ginee — 13 November 2026

## Kesimpulan VPS: kode model dipisahkan dari SKU induk teknis

SSH berhasil ke host yang dikonfirmasi pengguna, **187.53.142.187**,
`srv1989643`. WordPress Ofissio berada di
`/var/www/ofissio-woocommerce/public`; aplikasi aktif menunjuk
`/var/www/ofissio.com/releases/20261113-campaign-cta-contrast-6719089d`.
Seluruh query memakai `START TRANSACTION READ ONLY`; tidak ada perubahan data,
layanan, credential export atau deployment. Bukti ringkas source dan data:
[`VPS_ROOT_CAUSE_20261113.json`](product-code-evidence/VPS_ROOT_CAUSE_20261113.json).

**Diagnosis awal bahwa SKU OFS pasti salah perlu dikoreksi.** Source aktif
`woocommerce-product-admin.service.ts:471` mempunyai aturan:

```ts
sku: payload.productKind === "variable" ? current?.sku || `OFS-${randomUUID()}` : payload.sku,
```

Produk variable tanpa SKU existing mendapat identifier induk OFS+UUID; SKU
existing dipertahankan. Kode manusia disimpan terpisah pada metadata
`ofissio_model_code`. Helper `admin-product-display-code.ts` menyatakan model
adalah kode untuk pengguna dan OFS hanya mengidentifikasi record katalog; UI
memprioritaskan modelCode. Repo lokal Ofissio yang sebelumnya diperiksa belum
memuat aturan ini, sehingga kesimpulan berdasarkan source lokal tidak lengkap.

Database produk 728 mengonfirmasi:

| Fungsi | Nilai |
|---|---|
| `_sku` induk teknis | `OFS-5003a91c-e364-4474-b66c-1ae8b9816f04` |
| `ofissio_model_code` | `KK-013` |
| `ofissio_default_variant_sku` | `KK-013LPD-3XL` |
| SKU varian pendek M / panjang M | `KK-013LPD-M` / `KK-013LPJ-M` |
| Qty WooCommerce varian pendek M / panjang M | 15 / 7 |

12 variasi publish memiliki `_manage_stock=yes` dan kuantitas terisi. Enam
variasi lama `KK-013-{size}` berstatus **private**, manage_stock=no dan qty NULL;
tidak dihapus/diaktifkan dalam audit. Parent teknis OFS juga dipakai produk
lain (1603, 1688, 1707, 1776) yang mempunyai modelCode tersendiri. Nama pemeran
dan kejadian historis pertama yang mengubah SKU produk 728 belum dibuktikan;
generator aktif beserta konsep pemisahan kode sudah terbukti.

**Akar masalah tampilan HARMAS:** API katalog aktif
`catalog-product-search.service.ts` mengekspor `sku: product.sku` tetapi tidak
mengekspor modelCode. Integrasi HARMAS memakai SKU itu sebagai kode tampil dan
snapshot, sehingga identifier teknis terlihat. Perbaikan yang sesuai adalah
kontrak katalog mengekspor modelCode terpisah dan HARMAS menampilkan/menyimpan
kode model sesuai rancangan snapshot, dengan source SKU tetap untuk identitas
lookup. Alias satu produk yang disiapkan lokal hanya solusi sementara.

**Dampak Ginee:** jangan menyederhanakan/mengganti SKU varian LPD/LPJ. Kuantitas di
atas berasal dari WooCommerce, bukan pembacaan Ginee. Checker Ginee tetap memakai
SKU stok aktual atau mapping eksplisit. Belum melakukan query stok/mapping Ginee
dan tidak mengklaim sinkronisasi end-to-end sudah terbukti. Source stok aktif
juga lebih baru: mempunyai fallback pencarian exact variation yang tidak ada di
repo lokal awal; jangan menyimpulkan bug live hanya dari versi lokal tersebut.

Izin lama mengganti satu parent SKU belum digunakan. Rencana itu ditandai perlu
ditinjau berdasarkan temuan baru, **jangan dieksekusi otomatis hanya karena SSH
sudah tersedia**. Tidak ada kebutuhan mengubah SKU parent untuk memperbaiki
teks acuan HARMAS. Belum ada izin deployment perubahan integrasi baru.

---

Catatan di bawah adalah riwayat pemeriksaan sebelum akses VPS berhasil.

Status: investigasi baca saja, akses SSH VPS sedang disiapkan. Belum ada koreksi
SKU, stok, mapping atau deployment. Izin user untuk koreksi satu SKU produk 728
tetap tercatat, tetapi belum digunakan sampai identitas stok diperiksa.

## Akses SSH yang diberikan

User memberikan `ssh root@31.97.50.105`. Percobaan port default 22 memakai
BatchMode dan pemeriksaan host key ketat mengalami timeout sebelum autentikasi;
tidak ada perintah remote yang dieksekusi. Probe TCP 22 timeout, TCP 443 terhubung.
Ini belum membuktikan server mati atau penyebab firewall tertentu. Menunggu
konfirmasi port/perintah SSH dari panel VPS atau kemampuan login via web console;
tidak meminta password/private key di chat. Izin koreksi belum consumed.

Resolver sistem juga sempat mengembalikan `187.53.142.187` untuk
`woo.ofissio.com`; lookup DNS langsung berikutnya gagal ECONNREFUSED. Ini hanya
observasi resolver sesi, bukan bukti server user salah atau ketiadaan reverse
proxy. Pastikan lokasi WordPress sebelum membaca data. Bukti:
[`SSH_CONNECTIVITY_20261113.json`](product-code-evidence/SSH_CONNECTIVITY_20261113.json).

## Cek ulang publik terbaru

Koneksi publik berhasil kembali. Bukti lengkap:
[`PUBLIC_SKU_RECHECK_20261113.json`](product-code-evidence/PUBLIC_SKU_RECHECK_20261113.json).
Parent 728 dan katalog masih mengembalikan SKU panjang yang sama. Produk bertipe
variable dengan **12 variasi**; semua endpoint variasi berhasil dibaca dan memakai
SKU berikut, bukan UUID:

- Lengan Pendek, Putih: `KK-013LPD-S/M/L/XL/XXL/3XL` (enam SKU terpisah).
- Lengan Panjang, Putih: `KK-013LPJ-S/M/L/XL/XXL/3XL` (enam SKU terpisah).

Pencarian katalog `KK` melaporkan resultCount 15 tetapi hanya mengembalikan 12
produk. Dari **12 hasil yang diterima**, satu SKU berformat OFS+UUID (wc-728);
produk lain antara lain KK-004, KK-014 dan KK-015 memakai kode normal. Tidak
menggeneralisasi temuan ini ke seluruh katalog maupun tiga hasil yang tidak
dikembalikan API.

Format `KK-013-M` pada penjelasan sebelumnya hanya contoh standar, **bukan SKU
aktual varian produk 728**. Cocokkan SKU Ginee persis dengan LPD/LPJ di atas;
tidak boleh menghapus kode lengan atau mengganti SKU variasi untuk mengikuti
contoh. SKU asli Ginee dan nilai mentah `_sku` WordPress belum diperiksa.

Temuan kode tambahan untuk ditelusuri setelah akses tersedia:
`getWooStockBySku()` menyimpulkan parent dengan menghapus suffix ukuran sehingga
`KK-013LPD-M` dicari melalui parent `KK-013LPD`, sedangkan produk 728 sekarang
memakai parent OFS+UUID. Jalur pembuatan kebutuhan order juga menyusun SKU dari
parent + ukuran. Ini menunjukkan asumsi kode yang perlu diuji terhadap varian
berkode lengan, tetapi belum membuktikan jalur mana yang dipakai deployment
produksi atau penyebab awal perubahan parent SKU. Tidak mengubah kode/stok pada
cek ulang ini; koreksi parent saja belum membuktikan seluruh alur stok benar.

## Bukti yang tersedia

1. Probe publik sebelumnya menunjukkan katalog Ofissio `wc-728` dan WooCommerce
   Store API produk `728` mengembalikan SKU
   `OFS-5003a91c-e364-4474-b66c-1ae8b9816f04` untuk Kemeja Kerja KK-013.
   **Respons API belum membuktikan nilai mentah `_sku` di database WordPress**:
   plugin dapat memengaruhi nilai hasil API. Perlu membandingkan kedua lapisan.
2. Repo `E:\OFISSIO COMMERCE\ofissiocommerce`:
   - `src/features/products/product.mapper.ts` meneruskan `raw.sku`.
   - `src/features/products/woocommerce/woocommerce-product-admin.service.ts`
     meneruskan `product.sku` ke admin dan `payload.sku` pada update.
   - `src/features/product-import/product-import.mapper.ts` memakai
     `targetSku`; variasi menggunakan SKU sumber jika tersedia.
   - Normalisasi impor hanya trim/spasi/uppercase. Tidak membentuk UUID SKU.
   - Pencarian literal `OFS-` pada source, script, plugin yang tersimpan di repo
     dan `git log --all -S 'OFS-'` pada direktori tersebut tidak menemukan
     pembentuk kode ini. Tidak menyimpulkan bahwa plugin atau source VPS sama
     dengan repo lokal, maupun siapa/kapan pertama kali mengubah SKU.
3. Kode Ginee `ginee.service.ts` menggunakan mapping `stockSku -> gineeSku` jika
   tersedia; jika tidak, mengirim Stock SKU langsung. Provider mengirim
   `masterSkuList: [stockSku]`; mapper membatasi hasil ke SKU yang cocok setelah
   trim/uppercase. SKU teknis yang tidak cocok dapat menghasilkan hasil kosong.
4. Kode monitoring stok utama membaca WooCommerce, bukan endpoint Ginee checker.
   Dokumen menyebut alur upstream Ginee → WooCommerce → Ofissio. Aktif/tidaknya
   konektor upstream di VPS belum diperiksa. Mengubah mapping checker Ginee
   tidak otomatis memperbaiki stok WooCommerce yang dibaca halaman operasional.
5. Standar repo membedakan parent SKU `KK-013` dari Stock SKU per ukuran/warna
   (contoh `KK-013-M`). Contoh tersebut bukan bukti SKU Ginee aktual. Harus
   dicocokkan dengan ekspor/data Ginee, bukan ditebak dari nama produk.

## Keterbatasan akses

- Tidak ada kredensial WooCommerce pada environment sesi maupun file env standar
  repo Ofissio. Tidak mengambil credential legacy/server lain.
- Pengecekan publik tambahan gagal DNS di terminal; web tool juga gagal membuka
  endpoint. Cakupan produk lain belum dapat dipastikan dari pemeriksaan live ini.
- SSH Windows tersedia. Konfigurasi SSH standar yang diperiksa hanya mempunyai
  entri GitHub, bukan VPS Ofissio. Tidak membaca private key/password.
- User memilih **terminal SSH VPS**, kemudian memberikan root@31.97.50.105.
  Percobaan port 22 timeout; menunggu konfirmasi port/koneksi panel sebagaimana
  catatan akses di atas. Password/private key tetap di terminal.

## Pemeriksaan VPS berikutnya

1. Pastikan host dan lokasi WordPress/Ofissio yang benar; inventaris versi source,
   plugin aktif serta nama container relevan. Jangan mengubah/restart layanan.
2. Baca `_sku` mentah produk 728 dan semua variasinya dari database WordPress
   dengan sesi/transaksi read-only; bandingkan dengan hasil API.
3. Jika data mentah benar tetapi API berbeda, telusuri filter getter/REST SKU.
   Jika data mentah sudah berbeda, telusuri jejak impor/migrasi, plugin pembentuk
   SKU, log perubahan dan backup sebelum perubahan. `post_modified` saja tidak
   membuktikan siapa atau operasi apa yang mengubah SKU.
4. Periksa catatan impor `target_product_id=728`, SKU sumber/target dan batch,
   tanpa memodifikasi catatan tersebut. Bandingkan source CSV jika tersedia.
5. Baca Stock SKU aktual Ginee dan mapping yang ada. Cocokkan product/variation
   ID, warna, ukuran, SKU mentah, SKU API, SKU Ginee dan kuantitas yang dibaca.
   Tidak menulis snapshot melalui tombol check-stock selama audit read-only.
6. Baru tetapkan penyebab dan rencana perbaikan sumber beserta backup/cek konflik.
   Izin produk 728 tidak mencakup perubahan massal SKU variasi/produk lain,
   stok, mapping Ginee, plugin atau deployment frontend.

Alias tampilan HARMAS yang disiapkan sebelumnya hanya membantu keterbacaan.
**Alias tersebut tidak memperbaiki identitas stok Ginee** dan belum dideploy.
