// Ekspor Daftar Aset — CSV / Excel (.xls) / Cetak-PDF, murni client-side
// tanpa dependensi baru. PDF ditempuh lewat dialog cetak browser
// (Simpan sebagai PDF), sehingga tampilan cetak bisa distyling penuh.

// Definisi kolom: [judul, pengambil nilai dari baris]
const COLUMNS = [
  ['No', (r) => r.no],
  ['Nomor Aset', (r) => r.label_number ? `ASET ${String(r.label_number).padStart(4, '0')}` : ''],
  ['Kode Aset', (r) => r.asset_code || ''],
  ['Nama Aset', (r) => r.asset_name || ''],
  ['Kategori', (r) => r.category || ''],
  ['Merek', (r) => r.brand || ''],
  ['Model', (r) => r.model || ''],
  ['No. Seri', (r) => r.serial_number || ''],
  ['Tahun', (r) => r.manufacture_year || ''],
  ['Lokasi', (r) => r.location || ''],
  ['Departemen', (r) => r.department || ''],
  ['Kondisi', (r) => r.condition || ''],
  ['Status', (r) => r.status || ''],
  ['Vendor (PJ)', (r) => r.vendor || ''],
  ['Penanggung Jawab', (r) => r.responsibles || ''],
  ['Tgl Pembelian', (r) => r.purchase_date || ''],
  ['Harga Pembelian', (r) => r.price || ''],
  ['Supplier (Pembelian)', (r) => r.purchaseVendor || ''],
  ['Service Terakhir', (r) => r.lastService || ''],
  ['Jml Perbaikan', (r) => r.repairCount != null ? String(r.repairCount) : ''],
  ['Aktif', (r) => r.active]
];

const pick = (list, id, key) => (list || []).find((item) => item.id === id)?.[key] || '';

// Susun baris ekspor dari daftar aset terfilter + peta nama master.
export function buildAssetExportRows(assets, ctx) {
  const { categories, locations, departments, conditions, statuses, vendors, usersMap, responsiblesMap, serviceStats } = ctx;
  return (assets || []).map((asset, index) => ({
    no: index + 1,
    label_number: asset.label_number,
    asset_code: asset.asset_code,
    asset_name: asset.asset_name,
    category: pick(categories, asset.category_id, 'category_name'),
    brand: asset.brand,
    model: asset.model,
    serial_number: asset.serial_number,
    manufacture_year: asset.manufacture_year,
    location: pick(locations, asset.location_id, 'location_name'),
    department: pick(departments, asset.department_id, 'department_name'),
    condition: pick(conditions, asset.condition_id, 'condition_name'),
    status: pick(statuses, asset.status_id, 'status_name'),
    vendor: pick(vendors, asset.vendor_id, 'vendor_name'),
    purchaseVendor: pick(vendors, asset.purchase_vendor_id, 'vendor_name'),
    responsibles: [
      ...(responsiblesMap?.[asset.id] || []),
      ...(asset.responsible_user_id && usersMap?.[asset.responsible_user_id] ? [usersMap[asset.responsible_user_id]] : [])
    ].join(', '),
    purchase_date: asset.purchase_date || '',
    price: asset.purchase_price ? Number(asset.purchase_price).toLocaleString('id-ID') : '',
    lastService: serviceStats?.[asset.id]?.lastDate ? String(serviceStats[asset.id].lastDate).slice(0, 10) : '',
    repairCount: serviceStats?.[asset.id]?.repairCount ?? '',
    active: asset.is_active ? 'Ya' : 'Nonaktif'
  }));
}

const stamp = () => new Date().toISOString().slice(0, 10);

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// ---------- CSV (pemisah ";" agar langsung rapi di Excel Indonesia) ----------
export function exportAssetsCsv(rows, meta = {}) {
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const lines = [
    esc(meta.title || 'Daftar Aset — HARMAS Asset Management'),
    esc(`Filter: ${meta.filterSummary || 'Semua aset'}`),
    esc(`Diekspor: ${new Date().toLocaleString('id-ID')}`),
    '',
    COLUMNS.map(([label]) => esc(label)).join(';')
  ];
  for (const row of rows) lines.push(COLUMNS.map(([, get]) => esc(get(row))).join(';'));
  downloadBlob('﻿' + lines.join('\r\n'), `daftar-aset-${stamp()}.csv`, 'text/csv;charset=utf-8');
}

// ---------- Excel (.xls berbasis tabel HTML — dibuka Excel tanpa add-in) ----------
export function exportAssetsXls(rows, meta = {}) {
  const th = COLUMNS.map(([label]) => `<th>${label}</th>`).join('');
  const tr = rows.map((row) => `<tr>${COLUMNS.map(([, get]) => `<td>${String(get(row) ?? '')}</td>`).join('')}</tr>`).join('');
  const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><style>
    table{border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:10pt}
    th,td{border:1px solid #94a3b8;padding:4px 6px;vertical-align:top}
    th{background:#1e40af;color:#fff;text-align:center}
    .meta td{border:0;font-weight:600;font-size:11pt}
  </style></head><body>
    <table class="meta"><tr><td>${meta.title || 'Daftar Aset — HARMAS Asset Management'}</td></tr>
    <tr><td>Filter: ${meta.filterSummary || 'Semua aset'} — Diekspor: ${new Date().toLocaleString('id-ID')} — ${rows.length} aset</td></tr></table><br/>
    <table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></body></html>`;
  downloadBlob('﻿' + html, `daftar-aset-${stamp()}.xls`, 'application/vnd.ms-excel');
}

// ---------- Cetak / PDF (lewat dialog cetak; pilih "Simpan sebagai PDF") ----------
export function printAssetsTable(rows, meta = {}) {
  const th = COLUMNS.map(([label]) => `<th>${label}</th>`).join('');
  const tr = rows.map((row) => `<tr>${COLUMNS.map(([, get]) => `<td>${String(get(row) ?? '')}</td>`).join('')}</tr>`).join('');
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${meta.title || 'Daftar Aset'}</title><style>
    @page{size:A4 landscape;margin:10mm}
    body{font-family:Calibri,Arial,sans-serif;color:#0f172a;font-size:8.5pt}
    h1{margin:0;font-size:13pt;letter-spacing:.5px}
    .sub{color:#475569;font-size:8.5pt;margin:2px 0 10px}
    table{border-collapse:collapse;width:100%}
    th,td{border:1px solid #94a3b8;padding:3px 4px;vertical-align:top}
    th{background:#1e40af;color:#fff;text-align:center;font-size:8pt}
    tr:nth-child(even) td{background:#f1f5f9}
    tfoot .foot{border:0;padding-top:8px;color:#64748b;font-size:7.5pt}
  </style></head><body>
    <h1>HARMAS — ${meta.title || 'Daftar Aset'}</h1>
    <p class="sub">Filter: ${meta.filterSummary || 'Semua aset'} &nbsp;·&nbsp; ${rows.length} aset &nbsp;·&nbsp; Dicetak: ${new Date().toLocaleString('id-ID')}</p>
    <table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody>
    <tfoot><tr><td class="foot" colspan="${COLUMNS.length}">Dicetak dari HARMAS Asset Management — nilai harga dalam Rupiah.</td></tr></tfoot></table>
  </body></html>`;
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(frame);
  frame.srcdoc = html;
  frame.onload = () => {
    setTimeout(() => {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(() => frame.remove(), 60 * 1000); // biarkan dialog mencetak tenang
    }, 150);
  };
}
