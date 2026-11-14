// Guidance describes recorded work; dates never advance a sample automatically.
const actions = {
  BRIEF_DIBUAT: { title: 'Tugaskan sampel ke vendor', description: 'Setelah brief dan bahan siap diserahkan, catat penugasan, target selesai, dan PIC HARMAS.', label: 'Tugaskan ke Vendor', nextStatus: 'DITUGASKAN', confirmation: 'Konfirmasi Penugasan' },
  DITUGASKAN: { title: 'Konfirmasi vendor mulai bekerja', description: 'Hubungi vendor. Klik setelah vendor benar-benar mengonfirmasi mulai mengerjakan sampel.', label: 'Vendor Mulai Mengerjakan', nextStatus: 'DIKERJAKAN', confirmation: 'Konfirmasi Mulai Dikerjakan' },
  DIKERJAKAN: { title: 'Catat saat sampel tiba di HARMAS', description: 'Pantau pengerjaan vendor. Setelah barang fisik diterima, catat waktu penerimaannya agar bisa diperiksa.', label: 'Sampel Sudah Diterima', nextStatus: 'SAMPEL_DITERIMA', confirmation: 'Konfirmasi Penerimaan' },
  SAMPEL_DITERIMA: { title: 'Mulai pemeriksaan sampel', description: 'Sampel sudah diterima. Mulai pemeriksaan fisik dengan membandingkan brief dan produk acuan.', label: 'Mulai Pemeriksaan QC', nextStatus: 'SEDANG_QC', confirmation: 'Mulai Pemeriksaan QC', needsQC: true },
  SEDANG_QC: { title: 'Catat hasil pemeriksaan QC', description: 'Isi penilaian dan hasil pemeriksaan. Setelah disimpan, sistem otomatis menentukan sampel Selesai atau Perlu Revisi sesuai hasil QC.', label: 'Catat Hasil QC', type: 'qc', needsQC: true },
  PERLU_REVISI: { title: 'Tindak lanjuti perbaikan vendor', description: 'Sampaikan temuan QC kepada vendor. Konfirmasi setelah vendor mulai memperbaiki; catat target dan arahan revisinya.', label: 'Vendor Mulai Revisi', nextStatus: 'DIKERJAKAN', confirmation: 'Konfirmasi Mulai Revisi' },
  SELESAI: { title: 'Pengerjaan sampel sudah ditutup', description: 'Lihat hasil QC sebagai bahan keputusan manajemen. Selesai tidak selalu berarti Lulus, dan tidak otomatis menyetujui atau mengaktifkan vendor.' },
  DIBATALKAN: { title: 'Sampel dibatalkan', description: 'Alasan dan riwayat tetap tersimpan. Buat sampel terkait bila diperlukan penugasan baru.' },
};
export function getSampleAction(sample) {
  return actions[sample.status] || { title: 'Periksa data sampel', description: 'Muat ulang data sebelum melanjutkan. Tahap sampel belum dikenali.' };
}
export function getSampleDue(sample, now = new Date()) {
  if (['SELESAI', 'DIBATALKAN'].includes(sample.status) || !/^\d{4}-\d{2}-\d{2}$/.test(sample.target_date || '')) return null;
  const target = new Date(sample.target_date + 'T00:00:00Z');
  if (Number.isNaN(target.getTime()) || target.toISOString().slice(0, 10) !== sample.target_date) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map(p => [p.type, p.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const lateDays = Math.max(0, Math.round((Date.parse(today + 'T00:00:00Z') - target.getTime()) / 86400000));
  return { lateDays, label: lateDays ? `Target lewat ${lateDays} hari` : sample.target_date === today ? 'Target hari ini' : 'Target belum terlewat' };
}
