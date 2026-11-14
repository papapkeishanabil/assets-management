import { ArrowRight, CalendarClock, ClipboardCheck } from 'lucide-react';
import { getSampleAction, getSampleDue } from '../../lib/vendor-sample-actions';
import { SAMPLE_TRANSITIONS } from '../../lib/vendor-sampling';

export default function SampleNextAction({ sample, picName, canWriteSamples, canWriteQC, locked, busy, onStatus, onQC }) {
  const guide = getSampleAction(sample), due = getSampleDue(sample);
  const canAct = !locked && (guide.needsQC ? canWriteQC && canWriteSamples : canWriteSamples);
  const hasAction = guide.type === 'qc' || SAMPLE_TRANSITIONS[sample.status]?.includes(guide.nextStatus);
  return <section aria-label="Tindakan berikutnya" className="card p-4 sm:p-5 space-y-3 border-primary-500/30 bg-primary-500/5">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="badge-blue">Langkah berikutnya</p><p className="text-xs text-ink-400">PIC HARMAS: <strong className="text-white">{picName || 'Belum ditugaskan'}</strong></p></div>
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"><div className="min-w-0"><h3 className="font-semibold text-white">{guide.title}</h3><p className="text-sm text-ink-300 mt-1 max-w-2xl">{guide.description}</p></div>
      {canAct && hasAction && <button className="btn-primary text-primary-50 shrink-0 self-start sm:self-auto" disabled={busy} onClick={() => guide.type === 'qc' ? onQC() : onStatus(guide.nextStatus)}>{guide.type === 'qc' ? <ClipboardCheck size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}{guide.label}</button>}
    </div>
    {sample.status === 'SEDANG_QC' && Number(sample.qc_count) === 0 && <p className="text-xs text-ink-400">Belum ada hasil QC yang tersimpan untuk sampel ini.</p>}
    {hasAction && !canAct && <p className="text-xs text-ink-400">{locked ? 'Data ini hanya dapat dilihat.' : guide.needsQC ? 'Langkah ini memerlukan petugas dengan izin sampel dan input QC.' : 'Langkah ini memerlukan petugas dengan izin input sampel.'}</p>}
    {due?.lateDays > 0 && <div className="flex items-start gap-2"><CalendarClock size={15} aria-hidden="true" className="shrink-0 text-ink-400 mt-1" /><div><span className="badge-yellow">{due.label}</span><p className="text-xs text-ink-400 mt-1">Target pengerjaan {sample.target_date}. Konfirmasi kondisi nyata; tanggal terlewat tidak mengubah status.</p></div></div>}
  </section>;
}
