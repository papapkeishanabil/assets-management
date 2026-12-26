import { lazy, Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRolePermissions } from '../hooks/useRolePermissions';
import { LOCATION_READ_ROLES } from '../lib/vendor-location-utils';
import { MASTER_VENDOR_READ_ROLES, MASTER_VENDOR_WRITE_ROLES, VENDOR_WRITE_ROLES } from '../lib/vendor-constants';
import { VENDOR_TYPES, VENDOR_TYPE_CODE_PREFIXES, PRODUCTION_VENDOR_TYPES, SUPPORT_VENDOR_TYPES } from '../lib/constants';
import toast from 'react-hot-toast';
import { Plus, Edit, Eye, Trash2, Search, RefreshCw, Truck, X, Save, MapPin } from 'lucide-react';

const MasterVendorLocationsPanel = lazy(() => import('../components/vendor/MasterVendorLocationsPanel'));

// scope 'production' (default) = Vendor Aktif (hasil rekrutmen, jahit/bordir);
// scope 'support' = Supplier & Teknisi (kontak penunjang, tanpa rekrutmen).
export default function VendorsPage({ scope = 'production' }) {
  const { profile, role } = useAuth();
  const { hasAccess, loading: permissionsLoading } = useRolePermissions();
  const canReadMaster = !permissionsLoading && hasAccess('vendors') && MASTER_VENDOR_READ_ROLES.includes(role?.role_name);
  const canWriteMaster = canReadMaster && MASTER_VENDOR_WRITE_ROLES.includes(role?.role_name);
  const canReadLocations = !permissionsLoading && hasAccess('vendor_map') && LOCATION_READ_ROLES.includes(role?.role_name);
  const canWriteLocations = canReadLocations && VENDOR_WRITE_ROLES.includes(role?.role_name);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingVendor, setEditingVendor] = useState(null);
  const [modalTab, setModalTab] = useState('profile');
  const [saving, setSaving] = useState(false);
  const [generatingVendorCode, setGeneratingVendorCode] = useState(false);
  const savingRef = useRef(false);
  const isSupportScope = scope === 'support';
  const scopedVendorTypes = isSupportScope ? SUPPORT_VENDOR_TYPES : PRODUCTION_VENDOR_TYPES;
  const showingLocations = Boolean(editingId && canReadLocations && modalTab === 'location');
  const [form, setForm] = useState({
    vendor_code: '',
    vendor_name: '',
    vendor_type: '',
    contact_person: '',
    whatsapp_number: '',
    phone_number: '',
    email: '',
    address: '',
    city: '',
    tax_number: '',
    service_type: '',
    notes: '',
    is_active: true
  });

  const fetchVendors = useCallback(async () => {
    if (!canReadMaster) return;
    setLoading(true);
    try {
      let query = supabase
        .from('vendors')
        .select('*')
        .in('vendor_type', scopedVendorTypes)
        .order('vendor_name', { ascending: true });

      if (search) {
        query = query.or(`vendor_name.ilike.%${search}%,vendor_code.ilike.%${search}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      setVendors(data || []);
    } catch (error) {
      console.error('Error fetching vendors:', error);
      toast.error('Gagal memuat data vendor');
    } finally {
      setLoading(false);
    }
  }, [search, canReadMaster, scopedVendorTypes]);

  useEffect(() => {
    fetchVendors();
  }, [fetchVendors]);

  // Kode vendor otomatis (mode tambah): prefix dari Jenis Vendor + nomor urut
  // via RPC generate_vendor_code — tidak diketik manual lagi.
  useEffect(() => {
    if (!showModal || editingId) return;
    const prefix = VENDOR_TYPE_CODE_PREFIXES[form.vendor_type];
    if (!prefix) {
      setForm(prev => (prev.vendor_code ? { ...prev, vendor_code: '' } : prev));
      return;
    }
    let cancelled = false;
    setGeneratingVendorCode(true);
    supabase.rpc('generate_vendor_code', { type_prefix: prefix })
      .then(({ data, error }) => {
        if (cancelled) return;
        setGeneratingVendorCode(false);
        if (error) {
          toast.error(`Gagal membuat kode vendor: ${error.message}`);
          return;
        }
        setForm(prev => ({ ...prev, vendor_code: data }));
      });
    return () => { cancelled = true; };
  }, [showModal, editingId, form.vendor_type]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canWriteMaster) return;
    if (savingRef.current) return;
    if (!form.vendor_name) {
      toast.error('Nama vendor wajib diisi');
      return;
    }
    if (!form.vendor_code) {
      toast.error(editingId ? 'Kode vendor tidak boleh kosong' : 'Pilih Jenis Vendor dulu — kode dibuat otomatis darinya');
      return;
    }

    savingRef.current = true; setSaving(true);
    const continueToLocation = !editingId && canWriteLocations && form.is_active && e.nativeEvent.submitter?.value === 'location';
    try {
      const dataToSubmit = { ...form, created_by: profile?.id };
      let createdVendor;

      if (editingId) {
        const { error } = await supabase.from('vendors').update(dataToSubmit).eq('id', editingId);
        if (error) throw error;
        toast.success('Vendor berhasil diperbarui');
      } else {
        const query = supabase.from('vendors').insert([dataToSubmit]);
        const { data, error } = await (continueToLocation ? query.select('*').single() : query);
        if (error) throw error;
        createdVendor = data;
        toast.success('Vendor berhasil ditambahkan');
      }

      if (continueToLocation) {
        await fetchVendors();
        handleEdit(createdVendor, 'location');
        return;
      }

      setShowModal(false);
      setEditingId(null);
      setForm({
        vendor_code: '',
        vendor_name: '',
        vendor_type: '',
        contact_person: '',
        whatsapp_number: '',
        phone_number: '',
        email: '',
        address: '',
        city: '',
        tax_number: '',
        service_type: '',
        notes: '',
        is_active: true
      });
      fetchVendors();
    } catch (error) {
      toast.error(error.message);
    } finally {
      savingRef.current = false; setSaving(false);
    }
  };

  const handleEdit = (vendor, tab = 'profile') => {
    setEditingId(vendor.id);
    setEditingVendor(vendor);
    setModalTab(tab);
    setForm({
      vendor_code: vendor.vendor_code,
      vendor_name: vendor.vendor_name,
      vendor_type: vendor.vendor_type || '',
      contact_person: vendor.contact_person || '',
      whatsapp_number: vendor.whatsapp_number || '',
      phone_number: vendor.phone_number || '',
      email: vendor.email || '',
      address: vendor.address || '',
      city: vendor.city || '',
      tax_number: vendor.tax_number || '',
      service_type: vendor.service_type || '',
      notes: vendor.notes || '',
      is_active: vendor.is_active
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!canWriteMaster) return;
    if (!confirm('Yakin ingin menghapus vendor ini?')) return;
    try {
      const { error } = await supabase.from('vendors').delete().eq('id', id);
      if (error) throw error;
      toast.success('Vendor berhasil dihapus');
      fetchVendors();
    } catch (error) {
      toast.error(error.message);
    }
  };

  if (permissionsLoading) return <p role="status" className="text-ink-400">Memuat akses vendor…</p>;
  if (!canReadMaster) return <p className="text-ink-400">Akses {isSupportScope ? 'Supplier & Teknisi' : 'Vendor Aktif'} ditolak.</p>;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-white tracking-tight">{isSupportScope ? 'Supplier & Teknisi' : 'Vendor Aktif'}</h1>
          <p className="text-sm text-ink-400 mt-1">
            {isSupportScope
              ? 'Kontak penunjang (toko supplier, bengkel, teknisi) — pendaftaran langsung, tanpa proses rekrutmen'
              : 'Vendor produksi hasil rekrutmen (calon vendor → sampling → aktivasi) — status, lokasi & koordinat'}
          </p>
          {!canWriteMaster && <p className="text-xs text-ink-400 mt-2">Akses profil vendor hanya untuk melihat. Pengelolaan lokasi mengikuti izin Peta Vendor.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
        {hasAccess('vendor_management') && <Link to="/vendor" className="btn-secondary text-sm">Dashboard Vendor</Link>}
        {canReadLocations && <Link to="/vendor/map" className="btn-secondary text-sm"><MapPin size={14} /> Peta Vendor</Link>}
        <button onClick={fetchVendors} className="btn-secondary text-sm" disabled={loading}>
          <RefreshCw size={14} className={`${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        </div>
      </div>

      <div className="card">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 relative group">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500 group-focus-within:text-primary-400 transition-colors pointer-events-none" />
            <input type="text" className="input pl-9" placeholder="Cari kode atau nama vendor..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {canWriteMaster && <button onClick={() => { setEditingId(null); setEditingVendor(null); setModalTab('profile'); setForm({ vendor_code: '', vendor_name: '', vendor_type: '', contact_person: '', whatsapp_number: '', phone_number: '', email: '', address: '', city: '', tax_number: '', service_type: '', notes: '', is_active: true }); setShowModal(true); }} className="btn-primary text-sm whitespace-nowrap">
            <Plus size={14} />
            Tambah Vendor
          </button>}
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-white/5 rounded-md animate-pulse"></div>
            ))}
          </div>
        ) : vendors.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Truck size={48} /></div>
            <h3 className="empty-state-title">Tidak ada data vendor</h3>
            <p className="empty-state-text">{canWriteMaster ? 'Tambahkan vendor baru untuk mulai mencatat supplier' : 'Data vendor operasional belum tersedia.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Nama</th>
                  <th>Tipe</th>
                  <th>Kontak</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {vendors.map((vendor) => (
                  <tr key={vendor.id}>
                    <td className="font-mono text-[13px] text-white">{vendor.vendor_code}</td>
                    <td className="font-medium text-white">{vendor.vendor_name}</td>
                    <td className="text-ink-400">{vendor.vendor_type || '-'}</td>
                    <td className="text-ink-400">{vendor.contact_person || vendor.phone_number || vendor.email || '-'}</td>
                    <td>
                      <span className={vendor.is_active ? 'badge-green' : 'badge-gray'}>
                        {vendor.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canReadLocations && <button type="button" onClick={() => handleEdit(vendor, 'location')} className="inline-flex items-center gap-1 px-2 py-1.5 text-primary-400 hover:bg-primary-500/10 rounded-md transition-all text-xs whitespace-nowrap" aria-label={`Lokasi & Koordinat ${vendor.vendor_name}`} title="Lokasi & Koordinat"><MapPin size={14} /> Koordinat</button>}
                        {canWriteMaster ? <>
                          <button onClick={() => handleEdit(vendor)} className="p-1.5 text-primary-400 hover:bg-primary-500/10 rounded-md transition-all" title="Edit"><Edit size={14} /></button>
                          <button onClick={() => handleDelete(vendor.id)} className="p-1.5 text-danger-400 hover:bg-danger-500/10 rounded-md transition-all" title="Hapus"><Trash2 size={14} /></button>
                        </> : <button onClick={() => handleEdit(vendor)} className="p-1.5 text-primary-400 hover:bg-primary-500/10 rounded-md transition-all" aria-label={`Lihat profil ${vendor.vendor_name}`} title="Lihat profil"><Eye size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className={`modal-content ${showingLocations ? 'max-w-5xl' : 'max-w-lg'}`} role="dialog" aria-modal="true" aria-labelledby="master-vendor-modal-title">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-primary-500/10 border border-primary-500/20">
                  <Truck size={18} className="text-primary-400" />
                </div>
                <h3 id="master-vendor-modal-title" className="text-lg font-semibold text-white">{editingId ? canWriteMaster ? 'Edit Vendor' : 'Detail Vendor' : 'Tambah Vendor'}</h3>
              </div>
              <button disabled={saving} aria-label="Tutup vendor" onClick={() => { setShowModal(false); setEditingId(null); }} className="p-1.5 text-ink-400 hover:bg-white/5 hover:text-white rounded-md transition-all">
                <X size={18} />
              </button>
            </div>
            {editingId && canReadLocations && <div role="tablist" aria-label="Data vendor" className="flex gap-2 border-b border-white/10 mb-5 px-5" onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const nextLocation = event.key === 'End' || (event.key !== 'Home' && !showingLocations);
              setModalTab(nextLocation ? 'location' : 'profile');
              document.getElementById(nextLocation ? 'master-vendor-location-tab' : 'master-vendor-profile-tab')?.focus();
            }}>
              <button type="button" role="tab" id="master-vendor-profile-tab" tabIndex={showingLocations ? -1 : 0} aria-selected={!showingLocations} aria-controls="master-vendor-profile" disabled={saving} className={`px-3 py-2 text-sm border-b-2 ${!showingLocations ? 'border-primary-400 text-white' : 'border-transparent text-ink-400'}`} onClick={() => setModalTab('profile')}>Profil Vendor</button>
              <button type="button" role="tab" id="master-vendor-location-tab" tabIndex={showingLocations ? 0 : -1} aria-selected={showingLocations} aria-controls="master-vendor-location" disabled={saving} className={`px-3 py-2 text-sm border-b-2 ${showingLocations ? 'border-primary-400 text-white' : 'border-transparent text-ink-400'}`} onClick={() => setModalTab('location')}>Lokasi & Koordinat</button>
            </div>}
            {showingLocations ? <section id="master-vendor-location" role="tabpanel" aria-labelledby="master-vendor-location-tab" className="px-5 pb-5">
              <p className="font-medium text-white mb-4">{editingVendor.vendor_name}</p>
              <Suspense fallback={<p role="status" className="p-4 text-ink-400">Memuat pengelolaan koordinat…</p>}><MasterVendorLocationsPanel key={editingId} vendor={editingVendor} /></Suspense>
            </section> : <form id="master-vendor-profile" role={editingId && canReadLocations ? 'tabpanel' : undefined} aria-labelledby={editingId && canReadLocations ? 'master-vendor-profile-tab' : undefined} onSubmit={handleSubmit} className="space-y-4">
              <fieldset disabled={!canWriteMaster || saving} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label" htmlFor="master-vendor-code">Kode Vendor <span className="text-danger-400">*</span></label>
                  <input
                    id="master-vendor-code"
                    type="text"
                    className="input font-mono"
                    value={generatingVendorCode && !editingId ? 'Membuat kode…' : form.vendor_code}
                    readOnly
                    placeholder={editingId ? '' : 'Otomatis setelah pilih Jenis Vendor'}
                  />
                  <p className="text-[11px] text-ink-500 mt-1">
                    {editingId
                      ? 'Kode vendor tidak dapat diubah.'
                      : 'Dibuat otomatis dari Jenis Vendor (contoh: MKJ-009 untuk Maklun Jahit) — tidak perlu diketik.'}
                  </p>
                </div>
                <div>
                  <label className="label" htmlFor="master-vendor-name">Nama Vendor <span className="text-danger-400">*</span></label>
                  <input id="master-vendor-name" type="text" className="input" value={form.vendor_name} onChange={(e) => setForm({...form, vendor_name: e.target.value})} required />
                </div>
              </div>
              <div>
                <label className="label">Jenis Vendor</label>
                <select className="input" value={form.vendor_type} onChange={(e) => setForm({...form, vendor_type: e.target.value})}>
                  <option value="">Pilih jenis...</option>
                  {Object.entries(VENDOR_TYPES).filter(([, label]) => scopedVendorTypes.includes(label)).map(([key, label]) => (
                    <option key={key} value={label}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">Nama Kontak</label>
                  <input type="text" className="input" value={form.contact_person} onChange={(e) => setForm({...form, contact_person: e.target.value})} />
                </div>
                <div>
                  <label className="label">WhatsApp</label>
                  <input type="text" className="input" value={form.whatsapp_number} onChange={(e) => setForm({...form, whatsapp_number: e.target.value})} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">Telepon</label>
                  <input type="text" className="input" value={form.phone_number} onChange={(e) => setForm({...form, phone_number: e.target.value})} />
                </div>
                <div>
                  <label className="label">Email</label>
                  <input type="email" className="input" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="master-vendor-address">Alamat</label>
                <textarea id="master-vendor-address" className="input" rows="2" value={form.address} onChange={(e) => setForm({...form, address: e.target.value})}></textarea>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label" htmlFor="master-vendor-city">Kota</label>
                  <input id="master-vendor-city" type="text" className="input" value={form.city} onChange={(e) => setForm({...form, city: e.target.value})} />
                </div>
                <div>
                  <label className="label">NPWP</label>
                  <input type="text" className="input" value={form.tax_number} onChange={(e) => setForm({...form, tax_number: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Jenis Layanan</label>
                <textarea className="input" rows="2" value={form.service_type} onChange={(e) => setForm({...form, service_type: e.target.value})}></textarea>
              </div>
              <div>
                <label className="label">Catatan</label>
                <textarea className="input" rows="2" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})}></textarea>
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-sm text-ink-200">
                <input type="checkbox" id="is_active" checked={form.is_active} onChange={(e) => setForm({...form, is_active: e.target.checked})} className="w-4 h-4 rounded border-white/10 bg-white/5 text-primary-500 focus:ring-primary-500/30" />
                Aktif
              </label>
              {!editingId && canReadLocations && <p className="text-xs text-ink-400">Alamat lokasi, latitude dan longitude dapat diisi setelah profil vendor aktif disimpan.</p>}
              </fieldset>
              <div className="flex flex-wrap gap-3 justify-end pt-2">
                <button type="button" disabled={saving} onClick={() => { setShowModal(false); setEditingId(null); }} className="btn-secondary">{canWriteMaster ? 'Batal' : 'Tutup'}</button>
                {canWriteMaster && <button type="submit" disabled={saving} className="btn-primary">
                  <Save size={14} />
                  {saving ? 'Menyimpan…' : 'Simpan'}
                </button>}
                {canWriteMaster && !editingId && canWriteLocations && form.is_active && <button type="submit" value="location" disabled={saving} className="btn-secondary"><MapPin size={14} /> Simpan dan Isi Koordinat</button>}
              </div>
            </form>}
          </div>
        </div>
      )}
    </div>
  );
}
