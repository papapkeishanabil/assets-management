# Staging kode model Ofissio HARMAS

**Pembaruan akhir 14 November 11.54 WIB: rilis LIVE VERIFIED.** Backend baru
`ofissio-model-d624225f` lulus 6/6 pemeriksaan. Deployment staging yang sama
dipromosikan ke domain utama tanpa rebuild; alias completed dan 22/22 pemeriksaan
produksi lulus. [Laporan rilis](OFISSIO_MODEL_PRODUCTION_RELEASE_20261114.md).
Catatan di bawah adalah checkpoint historis sebelum rilis selesai.

**Pembaruan 14 November 11.48 WIB:** user melaporkan fungsi sudah diperbarui dan
deploy. Probe OPTIONS/CORS dan penolakan POST anonim lulus, tetapi header release
masih `ofissio-e1285125`. Probe kedua dengan query unik/no-cache mendapat nilai
sama, cache DYNAMIC/no-store dan project ref HARMAS benar. Versi bundle baru belum
terverifikasi; tidak menyatakan body fungsi pasti lama hanya dari header ini.
Frontend tetap belum dipromosikan saat itu. [Bukti historis](product-model-evidence/EDGE_DEPLOYMENT_MISMATCH_20261114.json)
mencatat `expected_release=false`.

Agent memeriksa hash bundle lokal, memastikan string release lama tidak ada, lalu
membuka salinan identik di Notepad bernama `index.ofissio-model-d624225f.ts` pada
folder `.vercel`. User diminta mengganti seluruh index.ts melalui Ctrl+A di fungsi
existing, mencocokkan `ofissio-model-d624225f` pada baris terakhir, mempertahankan
Verify JWT, lalu Deploy updates dan melaporkan selesai. Izin deploy tetap berlaku;
ini kebutuhan tindakan Dashboard, bukan permintaan persetujuan ulang. Staging
yang sama tetap READY dan menunggu backend version gate.

14 November 2026. User menyetujui: **“Setuju deploy Edge dan frontend kode model
Ofissio”**, termasuk staging dan promosi setelah verifikasi. Push Git tidak termasuk.

Staging produksi **READY**:
`https://harmas-asset-management-hnk8gtstd.vercel.app`,
deployment `dpl_ETPBAvRxuM3FE5q3dLpGE5L1WfvG`.
Project `prj_2MBxDEiNjz80jfB2L0dQ55hUbG0P`, team
`team_gulGpJeEXpB77MplKv8w4Ilo` cocok dengan proyek HARMAS yang diperiksa melalui
konektor Vercel dan `vercel project inspect --non-interactive` pada direktori
artifact terisolasi.

Unggahan CLI memakai `--prebuilt --prod --skip-domain`: artifact commit
`014e19a7b99f95027a254bb22af81ad97342b732` yang sudah teruji. Tidak rebuild,
mengikutkan perubahan working tree lain, push, mengganti environment/proteksi,
atau memindahkan domain utama. Konektor Vercel dipakai untuk verifikasi proyek
dan deployment; CLI diperlukan untuk upload artifact prebuilt lokal.

## Verifikasi staging

**21/21 PASS**: 14 aset terpilih (HTML/JS/CSS/PWA/modul vendor) berstatus 200 dan
hash identik dengan artifact; 7 rute merespons app shell yang benar:
`/vendors`, `/vendor`, `/vendor/database`, `/vendor/followups`, `/vendor/map`,
`/vendor/samples`, `/vendor/approvals`.

[Bukti](product-model-evidence/STAGING_CHECKS.json).
Verifikasi menggunakan autentikasi CLI `vercel curl` tanpa mencetak token/header.
Probe Node pertama gagal karena quoting argumen curl di Windows; diperbaiki
dengan argumen langsung dan output relatif privat. Seluruh pemeriksaan di atas
lulus setelah perbaikan. Tidak mengubah proteksi atau membuat public share link.
Uji ini bukan UAT dengan akun login. Tidak ada dummy account atau CRUD produksi.

## Langkah manual backend yang sedang ditunggu

Tidak ada token management Supabase dalam sesi. Sesuai metode user sebelumnya,
agent membuka bundle baru di Notepad dan meminta user memperbarui fungsi melalui
[Dashboard HARMAS](https://supabase.com/dashboard/project/uwlxkwyauxwewoexfgwi/functions):

1. Pilih fungsi **existing `vendor-ofissio-catalog`**, buka editor kode.
2. Ganti seluruh `index.ts` dengan isi
   `E:/ASSET MANAGEMENTS/harmas-asset-management/.vercel/ofissio-model-function-bundle.ts`.
3. Pertahankan **Verify JWT aktif** dan environment Supabase yang sudah ada;
   klik **Deploy updates**, lalu beri tahu agent.

Bundle release `ofissio-model-d624225f`; hash dan lima uji lokal sudah dicatat di
[persiapan Edge](product-model-evidence/EDGE_BUNDLE_PREPARATION.json).
Probe terakhir 14 November 10.04 WIB: OPTIONS 200, release masih
`ofissio-e1285125`. Main tetap deployment rubrik
`dpl_Dgx9E54QU5kwdppRtH44zxvdbb4e` sampai backend baru diverifikasi.

Setelah user menyelesaikan langkah manual, verifikasi header baru, CORS, dan
penolakan anonim; promosikan deployment staging **yang sama**, sesuai izin yang
sudah diberikan. Jangan membuat deployment pengganti atau meminta izin ulang
tanpa alasan baru. UAT akun operasional dan pekerjaan sampel nyata mengikuti.
Migration model sudah selesai dan izinnya consumed; jangan jalankan ulang SQL.
