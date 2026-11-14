// Guidance describes recorded work; dates never advance a sample automatically.
const result = { title: 'Catat hasil sampel yang sudah diterima dan diperiksa', description: 'Cukup isi hasil dan QC sekali. Penerimaan, tahap pemeriksaan, serta status akhir dicatat bersama secara otomatis.', label: 'Catat Hasil / QC', type: 'qc', needsQC: true };
const actions = {
  BRIEF_DIBUAT: { title: 'Lengkapi penugasan draft lama', description: 'Isi tanggal, target dan PIC sekali untuk menugaskan draft ini. Setelah itu langsung catat hasil ketika sampel sudah diperiksa.', label: 'Lengkapi Penugasan', nextStatus: 'DITUGASKAN', confirmation: 'Konfirmasi Penugasan' },
  DITUGASKAN: result, DIKERJAKAN: result, SAMPEL_DITERIMA: result, SEDANG_QC: result,
  PERLU_REVISI: { ...result, title: 'Catat hasil pemeriksaan ulang', description: 'Setelah vendor mengirim hasil perbaikan, catat penerimaan ulang dan QC dalam satu form. Tidak perlu memperbarui status pengerjaan.', label: 'Catat Hasil Revisi' },
  SELESAI: { title: 'Pengerjaan sampel sudah ditutup', description: 'Lihat hasil QC sebagai bahan keputusan manajemen. Selesai tidak selalu berarti Lulus, dan tidak otomatis menyetujui atau mengaktifkan vendor.' },
  DIBATALKAN: { title: 'Sampel dibatalkan', description: 'Alasan dan riwayat tetap tersimpan. Buat sampel terkait bila diperlukan penugasan baru.' },
};
export const SAMPLE_WORK_FILTERS = { BERJALAN: 'Menunggu hasil / QC', PERLU_REVISI: 'Menunggu hasil revisi', SELESAI: 'Selesai', DIBATALKAN: 'Dibatalkan', BRIEF_DIBUAT: 'Draft lama' };
export const RUNNING_SAMPLE_STATUSES = ['DITUGASKAN', 'DIKERJAKAN', 'SAMPEL_DITERIMA', 'SEDANG_QC'];
export const sampleWorkStatus = sample => RUNNING_SAMPLE_STATUSES.includes(sample.status) ? SAMPLE_WORK_FILTERS.BERJALAN : SAMPLE_WORK_FILTERS[sample.status] || 'Periksa data';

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
