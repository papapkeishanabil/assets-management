import { useEffect, useId, useRef, useState } from 'react';
import { SAMPLE_STATUSES, SAMPLE_TRANSITIONS, updateSample, assignSample } from '../../lib/vendor-sampling';
import { getSampleAction } from '../../lib/vendor-sample-actions';
import { toJakartaInput, fromJakartaInput } from '../../lib/vendor-followup-helpers';
import { resolveVendorPic } from '../../lib/vendor-pic-default';
import { useVendorPicDefault } from '../../hooks/useVendorPicDefault';

export default function SampleStatusModal({ sample, nextStatus, options, profileId, onClose, onSaved }) {
  const ref = useRef(null), pending = useRef(false), requestId = useRef(crypto.randomUUID()), prefix = useId();
  const candidatePicId = options.candidates.find((c) => c.id === sample.candidate_id)?.internal_pic_id;
  const cancel = nextStatus === 'DIBATALKAN', guide = getSampleAction(sample);
  const allowed = SAMPLE_TRANSITIONS[sample.status]?.includes(nextStatus);
  const setup = !cancel && (nextStatus === 'DITUGASKAN' || !sample.assigned_at || !sample.target_date || !sample.internal_pic_id);
  const receiving = !cancel && (nextStatus === 'SAMPEL_DITERIMA' || nextStatus === 'SEDANG_QC' && !sample.received_at);
  const [form, setForm] = useState({ assigned_at: sample.assigned_at ? toJakartaInput(sample.assigned_at) : toJakartaInput(), target_date: sample.target_date || '', received_at: sample.received_at ? toJakartaInput(sample.received_at) : toJakartaInput(), internal_pic_id: sample.internal_pic_id || resolveVendorPic({ users: options.users, candidatePicId, currentUserId: profileId }), revision_note: '' });
  const { markPicChosen } = useVendorPicDefault({ users: options.users, candidatePicId, currentUserId: profileId, contextKey: sample.id, enabled: !cancel && !sample.internal_pic_id, setForm });
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close(); }, []);
  const change = (e) => { if (e.target.name === 'internal_pic_id') markPicChosen(); setForm(s => ({ ...s, [e.target.name]: e.target.value })); };
  const submit = async (e) => {
    e.preventDefault(); if (pending.current || !allowed) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const payload = { status: nextStatus };
      if (!cancel) {
        if (setup) Object.assign(payload, { assigned_at: fromJakartaInput(form.assigned_at), target_date: form.target_date || null, internal_pic_id: form.internal_pic_id || null });
        if (sample.status === 'PERLU_REVISI') payload.target_date = form.target_date || null;
        if (receiving) payload.received_at = fromJakartaInput(form.received_at);
      }
      if (cancel || sample.status === 'PERLU_REVISI') payload.revision_note = form.revision_note.trim();
      if (nextStatus === 'DITUGASKAN') { const { status: _status, ...assignment } = payload; await assignSample(assignment, requestId.current, sample); }
      else await updateSample(sample, payload); onSaved();
    } catch (err) { setError(err.message); }
    finally { pending.current = false; setBusy(false); }
  };
  const title = cancel ? 'Batalkan Sampel' : guide.label;
  return <dialog ref={ref} aria-labelledby={prefix + 'title'} onCancel={e => { e.preventDefault(); if (!busy) onClose(); }} className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-white/10 bg-ink-900 text-white p-5 backdrop:bg-black/70"><form className="space-y-4" onSubmit={submit}>
    <h2 id={prefix + 'title'} className="text-lg font-semibold">{title}</h2>
    <p className="text-xs text-ink-400">{sample.sample_code} · {sample.business_name}</p>
    <p className="text-sm text-ink-300">{cancel ? 'Isi alasan pembatalan. Sampel dan riwayatnya tetap tersimpan.' : guide.description}</p>
    <p className="text-xs text-ink-400">Setelah dikonfirmasi: <strong className="text-white">{SAMPLE_STATUSES[nextStatus] || 'Tahap tidak tersedia'}</strong>. Perubahan tercatat di riwayat.</p>
    {!allowed && <p role="alert" className="text-sm text-danger-400">Tindakan tidak sesuai tahap sampel. Tutup dan muat ulang data.</p>}
    {setup && <>
      <div><label className="label" htmlFor={prefix + 'assigned'}>Tanggal penugasan (WIB)</label><input id={prefix + 'assigned'} name="assigned_at" type="datetime-local" className="input" value={form.assigned_at} onChange={change} disabled={busy} required /></div>
      <div><label className="label" htmlFor={prefix + 'pic'}>PIC HARMAS</label><select id={prefix + 'pic'} name="internal_pic_id" className="input" value={form.internal_pic_id} onChange={change} disabled={busy} required><option value="">Pilih PIC…</option>{options.users.map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></div>
    </>}
    {!cancel && (setup || sample.status === 'PERLU_REVISI') && <div><label className="label" htmlFor={prefix + 'target'}>{sample.status === 'PERLU_REVISI' ? 'Target selesai revisi' : 'Target selesai'}</label><input id={prefix + 'target'} name="target_date" type="date" className="input" value={form.target_date} onChange={change} disabled={busy} required /></div>}
    {receiving && <div><label className="label" htmlFor={prefix + 'received'}>Waktu sampel diterima di HARMAS (WIB)</label><input id={prefix + 'received'} name="received_at" type="datetime-local" className="input" value={form.received_at} onChange={change} disabled={busy} required /><p className="text-xs text-ink-400 mt-1">Isi waktu penerimaan barang yang sebenarnya.</p></div>}
    {(cancel || sample.status === 'PERLU_REVISI') && <div><label className="label" htmlFor={prefix + 'reason'}>{cancel ? 'Alasan pembatalan' : 'Arahan / catatan mulai revisi'}</label><textarea id={prefix + 'reason'} name="revision_note" className="input" value={form.revision_note} onChange={change} disabled={busy} required minLength={5} /></div>}
    {error && <p role="alert" className="text-sm text-danger-400">{error}</p>}
    <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Kembali</button><button className={`${cancel ? 'btn-danger' : 'btn-primary'} text-primary-50`} disabled={busy || !allowed}>{busy ? 'Menyimpan…' : cancel ? 'Konfirmasi Pembatalan' : guide.confirmation}</button></div>
  </form></dialog>;
}
