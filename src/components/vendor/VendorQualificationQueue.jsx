import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchQualificationQueue, qualificationBackendMissing } from '../../lib/vendor-qualification';
export default function VendorQualificationQueue({ category, pic, version }) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [missing, setMissing] = useState(false);
  useEffect(() => {
    let ignore = false; setError(''); setMissing(false); setData(null);
    fetchQualificationQueue(category, pic).then(value => { if (!ignore) setData(value); }).catch(err => { if (!ignore) { setMissing(qualificationBackendMissing(err)); setError(err.message); } });
    return () => { ignore = true; };
  }, [category, pic, version]);
  if (missing) return <p role="status" className="card p-4 text-xs text-ink-400">Monitoring pengajuan persetujuan belum diaktifkan.</p>;
  if (error) return <p role="alert" className="card p-4 text-sm text-danger-400">Monitoring pengajuan: {error}</p>;
  if (!data) return <p role="status" className="card p-4 text-ink-400">Memuat tindakan penilaian berikutnya…</p>;
  return <section className="card p-5 space-y-4" aria-label="Tindakan kelayakan vendor"><h2 className="font-semibold text-white">Tindakan penilaian berikutnya</h2>
    <div className="grid sm:grid-cols-3 gap-3">{[[data.incomplete, 'Perlu melengkapi bukti'], [data.ready, 'Siap diajukan'], [data.pending, 'Menunggu keputusan']].map(([value, label]) => <div key={label} className="rounded-lg bg-white/5 p-3"><p className="text-2xl font-semibold text-white">{value}</p><p className="text-xs text-ink-400">{label}</p></div>)}</div>
    {!data.priority.length ? <p className="text-xs text-ink-400">Tidak ada calon vendor yang memerlukan penilaian.</p> : <ul className="divide-y divide-white/5">{data.priority.map(row => <li key={row.id} className="py-3 flex flex-wrap justify-between gap-2"><div><p className="text-sm text-white">{row.business_name}</p><p className="text-xs text-ink-400">{row.next_action === 'SUBMIT' ? 'Bukti lengkap; ajukan persetujuan.' : row.next_action === 'WAIT_DECISION' ? 'Menunggu keputusan manajemen.' : row.missing_checks[0]?.label || 'Periksa kelengkapan penilaian.'}</p></div><Link className="text-xs text-primary-400 underline" to={`/vendor/database/${row.id}`}>Buka tindakan</Link></li>)}</ul>}
    <p className="text-xs text-ink-500">Menghitung calon vendor unik. Pengajuan dan keputusan adalah tindakan terpisah.</p>
  </section>;
}
