# Kesiapan rilis kode model Ofissio — 14 November 2026

**Update: tahap API Ofissio sudah disetujui dan LIVE pada 09.00 WIB.** Dua cache
Webpack dibersihkan sesuai izin; latest base/release, build Linux dan 6 check
produksi tercatat pada [laporan rilis](OFISSIO_API_PRODUCTION_RELEASE_20261114.md).
Migration/deploy HARMAS masih belum disetujui/dijalankan. Bagian persiapan di
bawah dipertahankan sebagai riwayat sebelum eksekusi; jangan menggunakannya
untuk mengulang izin/executor yang sudah consumed.

**Tahap persiapan selesai. Belum ada deployment, migration atau penghapusan cache
produksi.** Commit fitur HARMAS lokal:
`014e19a7b99f95027a254bb22af81ad97342b732`
(`feat(vendor): separate Ofissio model codes from source SKUs`). Tidak push Git.
37 berkas yang relevan dipindai terhadap kredensial sebelum commit; perubahan
peta, AuthContext dan file lain di working tree tidak dimasukkan.

## Verifikasi Ofissio

Source diambil baca saja dari release aktif
`20261113-campaign-cta-contrast-6719089d`, host `187.53.142.187`. Snapshot lokal
tidak berisi env, credential, log, .git atau node_modules server. SHA-256 archive:
`354464a66c405d5633112d9a190ffad6231ae241dff207dc068e29682ff100dc`.
Dependency dipasang dari package-lock snapshot; lifecycle install dinonaktifkan.

Patch tetap **dua baris**: field respons `modelCode` dan tipe opsionalnya. SKU,
identitas produk, source WooCommerce dan stok tidak berubah. Validasi pada
snapshot lokal memakai environment bersih, seluruh provider mock dan tanpa
kredensial produksi:

| Pemeriksaan | Hasil |
|---|---|
| Kontrak katalog nyata dengan fixture | 4/4 PASS: model, source SKU, legacy, model sama pada dua ID |
| `check:ginee` | PASS, provider mock; tidak menghubungi Ginee |
| `check:woocommerce-stock` | PASS, adapter mock; tidak menulis stok |
| Full `npm run build`, termasuk prebuild panduan admin | PASS |
| `npm run typecheck` | PASS |
| `test:product-variants` | FAIL pada fixture checkout kampanye; kegagalan identik pada source asli tanpa patch |

Kegagalan terakhir adalah `SecurityApiError: Produk kampanye tidak tersedia atau
sudah nonaktif.` Source sebelum patch diuji pada snapshot yang sama dan memberi
error identik; dua file patch kemudian dipulihkan. Ini keterbatasan uji yang
sudah ada pada konteks mock, bukan bukti kegagalan checkout produksi. Tidak
memperluas patch ke kode checkout/varian. Jangan menyatakan semua tes upstream
lulus. [Bukti verifikasi](product-model-evidence/UPSTREAM_CHECKS.json).

Bundle patch/rollback lokal `.vercel/ofissio-model-contract-release.zip`,
SHA-256 `3e9063f92f197147f2cd561a7562846dd98160bc3a4e341f91e36edb3b770255`,
berisi dua file setelah patch, dua file sebelum patch, patch dan manifest.
Belum diunggah. Rencana candidate release:
`/var/www/ofissio.com/releases/20261114-catalog-model-code-0aa43d6c`.
[Rencana rilis/pin source](product-model-evidence/OFISSIO_RELEASE_PLAN.json).
Build Windows/mock lokal membuktikan kompilasi, bukan artifact Linux produksi;
build Linux terisolasi dan pemeriksaan lokal server tetap diperlukan saat rilis
disetujui. Release aktif tidak boleh dipakai sebagai direktori build.

## Disk VPS dan langkah yang memerlukan izin

VPS terpakai **99%**, tersedia sekitar **3,9 GB**. Inventaris baca saja: folder
releases 159 GB, previews 6 GB, staging 3,4 GB. Tidak menghapus seluruh release
atau data. Dua kandidat cache compiler yang sudah diukur:

| Folder | Ukuran alokasi |
|---|---|
| `/var/www/ofissio.com/releases/20261108-ofistant-sleeves-95af5fff/.next/cache/webpack` | 745.368 KiB |
| `/var/www/ofissio.com/releases/20261108-ofistant-sleeves-b8f9b8c8/.next/cache/webpack` | 745.468 KiB |

Perkiraan ruang pulih sekitar **1,5 GB**. Keduanya di luar release produksi aktif.
`fetch-cache`, swc, berkas `.next` runtime, node_modules, media, env, database,
backup dan seluruh direktori release dipertahankan. **Belum ada izin pembersihan.**
Validasi path aktual, symlink, aktivitas build dan ruang bebas wajib dilakukan
ulang sebelum tindakan. Setelah pembersihan, minimal 4 GiB harus tersedia untuk
mulai isolated build; berhenti bila tidak cukup. Jangan menghapus direktori lain
secara otomatis. [Rencana batas pembersihan](product-model-evidence/OFISSIO_DISK_PREP_PLAN.json).

## Artifact HARMAS

Build Vercel lokal dari commit `014e19a7` selesai di folder terisolasi, memakai
hanya dua env publik yang tervalidasi ke project `uwlxkwyauxwewoexfgwi`.
**21 pemeriksaan artifact PASS**, 86 file dipindai, 14 asset utama di-hash.
Ofissio, PIC/default, kelayakan otomatis, rubrik Jahit, approval/aktivasi serta
peta gratis/satelit tetap tercakup. Dua perubahan peta working tree terbukti
tidak masuk export commit. Artifact belum diunggah/dideploy.
[Bukti build](product-model-evidence/FRONTEND_PREFLIGHT.json).

Uji fitur HARMAS sebelumnya tetap **28 DB + 8 handler + 10 browser PASS**; hash
14 berkas implementasi dikonfirmasi sama dengan yang diuji sebelum commit.
Tidak mengulang pengujian fitur tanpa perubahan source runtime.

## Tahap berikut dan pemisahan persetujuan

1. Minta izin spesifik membersihkan hanya dua cache Webpack di atas dan merilis
   patch API Ofissio. Setelah izin: backup/pin source, cek disk, siapkan release
   terpisah, build Linux, healthcheck lokal, lalu switch/restart service
   `ofissio.service` dan verifikasi `/api/catalog/search?q=KK-013` mengekspor
   modelCode=KK-013 sambil mempertahankan SKU OFS. Restart bisa menyebabkan
   jeda singkat aplikasi Ofissio; release lama tetap untuk rollback.
2. Hanya setelah API upstream siap, lakukan preflight HARMAS read-only, backup
   PostgreSQL/Storage terbaru dan verifikasi restore. Password PG diberikan lewat
   terminal tersembunyi bila diperlukan, bukan dari legacy service key.
3. Minta izin **migration HARMAS 202611130001** tersendiri; belum ada izin untuk
   SQL ini. Izin SKU induk dan migration rubrik sebelumnya tidak berlaku.
4. Sesudah SQL terverifikasi, minta izin deploy Edge Function dan promosi frontend
   HARMAS commit `014e19a7`/artifact yang sama. Tidak push Git tanpa izin.
5. Verifikasi setelah rilis: API memisahkan model/SKU, pencarian dan kartu model,
   sampel baru beserta retry, snapshot lama, RLS Sourcing/Direksi/Super Admin,
   QC, menu vendor aktif dan peta. UAT tulis memakai data riil yang diperlukan
   pengguna; tidak membuat fixture produksi tanpa scope.

Belum ada backup HARMAS baru atau migration produksi pada persiapan ini.
Laporan ini tidak mengklaim sinkronisasi Ginee live telah diuji.
