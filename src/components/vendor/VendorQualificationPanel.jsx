import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Send, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { QUALIFICATION_LABELS, QUALIFICATION_BADGES } from '../../lib/vendor-constants';
import { fetchQualification, submitQualification, qualificationBackendMissing } from '../../lib/vendor-qualification';
import { formatFollowupTime } from '../../lib/vendor-followup-helpers';

export default function VendorQualificationPanel({ candidate, canWrite, onChanged, onNavigate }) {
  const [state, setState] = useState(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [missing, setMissing] = useState(false), [version, setVersion] = useState(0);
  const pending = useRef(false), request = useRef(null);
  useEffect(() => {
    let ignore = false; setLoading(true); setError(''); setMissing(false);
    fetchQualification(candidate.id, canWrite).then(value => {
      if (ignore) return;
      setState(value);
      if (value.stored_qualification_status !== candidate.qualification_status) onChanged?.();
    }).catch(err => { if (!ignore) { setError(err.message); setMissing(qualificationBackendMissing(err)); } }).finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [candidate.id, candidate.updated_at, candidate.qualification_status, canWrite, onChanged, version]);
  const submit = async () => {
    if (pending.current || !state?.ready_to_submit || !canWrite) return;
    pending.current = true; setBusy(true); setError('');
    if (request.current?.basis !== state.basis_token) request.current = { basis: state.basis_token, id: crypto.randomUUID() };
    try {
      await submitQualification(state, request.current.id);
      toast.success('Diajukan untuk ditinjau Direksi/Super Admin'); setVersion(n => n + 1); onChanged?.();
    } catch (err) { setError(err.message); }
    finally { pending.current = false; setBusy(false); }
  };
  const incomplete = state?.checks.filter(check => !check.passed) || [];
  const status = state?.qualification_status || candidate.qualification_status;
  return <section className="space-y-3 border-t border-white/10 pt-4" aria-label="Kelayakan dan pengajuan">
    <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold text-white">Kelayakan & tindakan berikutnya</h4><button type="button" className="btn-ghost p-1.5" aria-label="Refresh kelayakan" disabled={loading || busy} onClick={() => setVersion(n => n + 1)}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></button></div>
    <span className={QUALIFICATION_BADGES[status]}>{QUALIFICATION_LABELS[status]}</span>
    <p className="text-xs text-ink-400">Status mengikuti evaluasi yang tercatat. Keputusan akhir dilakukan Direksi/Super Admin.</p>
    {missing ? <p role="status" className="text-xs text-ink-400">Alur pengajuan belum diaktifkan. Profil, lokasi dan sampel tetap dapat dilengkapi.</p> : <>
      {error && <p role="alert" className="text-sm text-danger-400">{error}</p>}
      {loading ? <p role="status" className="text-xs text-ink-400">Memeriksa kelengkapan…</p> : state && <>
        {state.next_action === 'WAIT_DECISION' ? <p role="status" className="text-sm text-primary-300">Sudah diajukan {formatFollowupTime(state.submission?.submitted_at)}. Menunggu keputusan manajemen.</p>
          : state.next_action === 'FINAL' ? <p className="text-xs text-ink-400">Keputusan manajemen sudah tercatat. Aktivasi operasional diperiksa dan dilakukan terpisah pada tab Keputusan.</p>
            : state.next_action === 'ARCHIVED' ? <p className="text-xs text-ink-400">Kandidat dalam arsip; pengajuan tidak tersedia.</p>
              : <>
                {state.submission?.invalidated_at && <p role="status" className="text-sm text-warning-400">Bukti berubah setelah pengajuan. Periksa kembali kelengkapan, lalu ajukan ulang.</p>}
                {incomplete.length ? <div><p className="text-xs text-ink-300 mb-2">Lengkapi sebelum diajukan:</p><ul className="space-y-1.5 text-xs text-ink-400">{incomplete.map(check => <li key={check.key}>• {check.label}</li>)}</ul></div> : <p className="flex gap-2 text-sm text-success-400"><CheckCircle2 size={16} className="shrink-0" />Bukti penilaian lengkap dan siap diajukan.</p>}
                {canWrite && state.ready_to_submit && <button type="button" className="btn-primary text-sm" onClick={submit} disabled={busy}><Send size={14} />{busy ? 'Mengajukan…' : 'Ajukan Persetujuan'}</button>}
                <div className="flex flex-wrap gap-2">{incomplete.some(c => ['primary_location', 'coordinates', 'exterior', 'verified'].includes(c.key)) && onNavigate?.location && <button type="button" className="btn-secondary text-xs" onClick={onNavigate.location}>Lokasi & Foto</button>}{incomplete.some(c => c.key === 'qc') && onNavigate?.sample && <button type="button" className="btn-secondary text-xs" onClick={onNavigate.sample}>Sampel & QC</button>}</div>
              </>}
        {onNavigate?.decision && <button type="button" className="text-xs text-primary-400 underline" onClick={onNavigate.decision}>Lihat checklist & keputusan manajemen</button>}
      </>}
    </>}
  </section>;
}
