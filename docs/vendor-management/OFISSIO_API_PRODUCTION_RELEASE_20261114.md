# Rilis API modelCode Ofissio — 14 November 2026

**API Ofissio sudah LIVE; HARMAS belum di-migration/deploy.** Pengguna menyetujui
“Setuju cache terbatas + rilis API Ofissio” untuk dua cache Webpack yang sudah
dirinci, patch field modelCode, dan restart `ofissio.service`.
Persetujuan ini tidak mencakup migration, Edge Function, frontend atau push Git
HARMAS. Record eksekusi sudah **consumed**, jangan reset atau menjalankan ulang
executor rilis ini.

Rilis selesai **14 November 2026 pukul 09.00 WIB** (02:00:59 UTC).
Host `187.53.142.187`, service `ofissio.service` aktif.
Release aktif:
`/var/www/ofissio.com/releases/20261114-catalog-model-code-0aa43d6c`.

## Perubahan dan baseline yang dipertahankan

Saat preflight, release aktif sudah berganti dari versi yang disnapshot lokal
ke `20261114-embroidery-review-layout-494c48c4`. Dua file API dan package-lock
masih cocok dengan checksum yang telah diuji. Kandidat dibuat dari **release
terbaru itu**, sehingga perubahan layout/review bordir yang sudah aktif tetap
dipertahankan. Backup/rollback mengarah ke release terbaru tersebut, bukan
release 13 November yang lebih lama.

Seluruh source/config/asset hasil salinan dibandingkan; hanya dua file source
berikut yang berbeda, sesuai patch yang disetujui:

- `src/features/catalog-taxonomy/catalog-product-search.service.ts`
- `src/features/catalog-taxonomy/catalog-taxonomy.types.ts`

API katalog menambahkan `modelCode` opsional. `sku`, ID, nama, gambar, bahan dan
harga tetap; source dan algoritme stok tidak diubah. Contoh respons publik:

```json
{
  "id": "wc-728",
  "name": "Kemeja Kerja KK-013",
  "sku": "OFS-5003a91c-e364-4474-b66c-1ae8b9816f04",
  "modelCode": "KK-013"
}
```

Environment runtime digunakan hanya di VPS melalui file env existing; nilainya
tidak diekspor, dicetak atau disimpan ke repo. Dependency disalin terpisah dari
release terbaru, tidak mengubah instalasi aktif. Build Linux kandidat, TypeScript
dan prebuild panduan admin berhasil. Kandidat diuji pada port loopback terpisah
sebelum symlink `current` dipindah dan service di-restart. Proses kandidat
sementara sudah dihentikan; unit executor selesai sukses.

## Pembersihan yang benar-benar dilakukan

Hanya dua direktori berikut yang dihapus setelah pemeriksaan path/symlink/
aktivitas build; tidak menghapus seluruh release:

1. `/var/www/ofissio.com/releases/20261108-ofistant-sleeves-95af5fff/.next/cache/webpack`
2. `/var/www/ofissio.com/releases/20261108-ofistant-sleeves-b8f9b8c8/.next/cache/webpack`

Cache compiler sekitar 1,5 GB dibersihkan. Source, `.next/server`, fetch-cache,
media, database, env dan artifact rollback tetap tersedia. Ruang bebas lolos
gerbang minimal 4 GiB sebelum isolated build. Setelah penyalinan dependency dan
build baru, ruang kosong akhir sekitar **4,12 GB desimal (3,84 GiB)**. Kapasitas
disk tetap ketat; perawatan retensi release lain adalah scope terpisah, tidak
disetujui/dilakukan pada rilis ini.

## Verifikasi produksi

**6/6 kelompok pemeriksaan PASS**:

1. API publik KK-013 mengirim modelCode=KK-013 dan SKU teknis tetap OFS.
2. Produk legacy KS-003 tetap ditemukan dengan business SKU.
3. Dua produk model SN tetap memiliki product ID dan SKU teknis berbeda.
4. Homepage dan detail KK-013 tetap HTTP 200.
5. SKU varian pendek/panjang M tetap KK-013LPD-M / KK-013LPJ-M.
6. Fingerprint database WordPress untuk SKU/kode model/stok/identitas varian
   produk 728 sama persis sebelum dan sesudah rilis:
   `60277b44a8554291e391fdcc2a4601e74e01b033ffeec6e511e9b994e07f5784`.

Database hanya dibaca melalui transaksi READ ONLY; tidak ada SQL DDL/DML,
perubahan SKU/stok/mapping Ginee, atau perubahan HARMAS. Ginee live tidak
di-query; fingerprint stok adalah data WooCommerce. Tidak membuat akun atau
fixture produksi. Kegagalan fixture kampanye pada uji lokal sebelum rilis tetap
dicatat sebagai baseline, bukan disembunyikan sebagai tes yang lulus.

[Bukti hasil API, status service dan fingerprint](product-model-evidence/OFISSIO_PRODUCTION_RESULT.json),
[izin eksekusi yang sudah terpakai](product-model-evidence/OFISSIO_DEPLOYMENT_AUTHORIZATION.json).

Executor/hash: `scripts/deploy-approved-ofissio-model.py`, SHA-256
`38ec344004715822c97a2c59213b53c5b8aacc78e36e89a07ef84c2ace2b1f99`.
State/log privat pada VPS:
`/var/www/ofissio.com/maintenance/harmas-model-code-20261114/`.
Log environment tidak disalin ke lokal.

## Rollback dan langkah HARMAS berikutnya

Release rollback tetap utuh:
`/var/www/ofissio.com/releases/20261114-embroidery-review-layout-494c48c4`.
Rollback tidak diperlukan pada rilis ini. Bila diperlukan kelak, periksa dulu
release aktif agar tidak menimpa deployment lain yang lebih baru.

Dependency upstream HARMAS sekarang sudah siap. Tahap berikutnya adalah
preflight/backup PostgreSQL + Storage HARMAS terbaru dan verifikasi restore,
kemudian minta persetujuan khusus migration `202611130001_vendor_ofissio_model_code.sql`.
Jangan memakai executor/izin migration rubrik lama: baseline rubrik sudah aktif.
Jangan mengambil service key legacy atau env Ofissio untuk akses HARMAS.

Sesudah SQL HARMAS terverifikasi, deployment Edge Function dan frontend artifact
commit `014e19a7` memerlukan persetujuan terpisah. **Tampilan HARMAS produksi masih
versi sebelumnya**; rilis API ini sendiri belum mengganti tampilan sampel di HARMAS.
