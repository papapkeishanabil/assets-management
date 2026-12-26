import {authenticatedUploadPath} from '../lib/private-storage';
import {StorageImage} from '../components/StorageMedia';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { ArrowLeft, Save, X, Upload, Check, Loader2, AlertTriangle, Power, CheckCircle2 } from 'lucide-react';
import { VENDOR_TYPES, PRODUCTION_VENDOR_TYPES } from '../lib/constants';

// Selaras dengan daftar alasan pada handleDeactivate (AssetsPage.jsx).
const DEACTIVATION_REASON_LABELS = {
  '1': 'Dijual',
  '2': 'Dihapuskan',
  '3': 'Rusak Berat',
  '4': 'Hilang',
  '5': 'Tidak Digunakan',
  '6': 'Data Duplikat',
  '7': 'Lainnya'
};

function formatDeactivationReason(reason) {
  if (!reason) return 'tanpa alasan tercatat';
  return DEACTIVATION_REASON_LABELS[String(reason).trim()] || reason;
}

function formatDeactivationDate(at) {
  if (!at) return '';
  try {
    return new Date(at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return '';
  }
}

export default function AssetFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile, role, loading: authLoading } = useAuth();
  const isEdit = !!id;
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [conditions, setConditions] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [users, setUsers] = useState([]);
  const [assetResponsibles, setAssetResponsibles] = useState([]);
  const [selectedResponsibleIds, setSelectedResponsibleIds] = useState([]);
  const [initialResponsibleIds, setInitialResponsibleIds] = useState([]);
  const [previewCode, setPreviewCode] = useState('');
  const [generatingCode, setGeneratingCode] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  // Saat mode edit: terisi { reason, at } jika aset dimuat dalam keadaan nonaktif dari inventaris.
  // Dipakai untuk banner peringatan + pengaktifan ulang lewat form (bukan lewat field Status).
  const [originalDeactivation, setOriginalDeactivation] = useState(null);
  const [form, setForm] = useState({
    asset_code: '',
    asset_name: '',
    category_id: '',
    brand: '',
    model: '',
    serial_number: '',
    manufacture_year: '',
    purchase_date: '',
    purchase_price: '',
    vendor_id: '',
    purchase_vendor_id: '',
    invoice_number: '',
    warranty_start_date: '',
    warranty_end_date: '',
    location_id: '',
    department_id: '',
    responsible_user_id: '',
    condition_id: '',
    status_id: '',
    vendor_contact_name: '',
    vehicle_registration_number: '',
    vehicle_owner_name: '',
    engine_number: '',
    chassis_number: '',
    vehicle_color: '',
    fuel_type: '',
    current_odometer: '',
    current_operating_hours: '',
    technical_specification: '',
    notes: '',
    is_active: true,
    is_draft: false
  });

  const selectedCategory = categories.find(category => category.id === form.category_id);
  const selectedCategoryParent = selectedCategory?.parent_category_id 
    ? categories.find(category => category.id === selectedCategory.parent_category_id)
    : null;
  const isVehicle = Boolean(
    selectedCategory &&
    (selectedCategory.category_code === 'KEND' || selectedCategoryParent?.category_code === 'KEND')
  );
  const rootCategories = categories.filter(category => !category.parent_category_id || category.category_code === 'KEND');
  const orphanCategories = categories.filter(category =>
    category.parent_category_id &&
    !categories.some(parent => parent.id === category.parent_category_id)
  );

  const getCategoryLabel = (categoryId) => {
    const category = categories.find(item => item.id === categoryId);
    if (!category) return '';
    const parent = categories.find(item => item.id === category.parent_category_id);
    return parent ? `${parent.category_name} → ${category.category_name}` : category.category_name;
  };

  const selectedLocation = locations.find(loc => loc.id === form.location_id);
  const isVendorLocation = selectedLocation?.location_type === 'Lokasi Vendor';

  useEffect(() => {
    fetchMasterData();
    if (isEdit) {
      fetchAsset();
    }
  }, [id]);

  // Guard: RLS tabel assets mengizinkan super_admin/hrd/finance menulis.
  // Blokir akses form (termasuk via URL langsung) agar tidak muncul error RLS mentah.
  const canManageAssets = role && ['super_admin', 'hrd', 'finance'].includes(role.role_name);
  useEffect(() => {
    if (!authLoading && !canManageAssets) {
      toast.error('Anda tidak memiliki izin menambah/mengubah data aset');
      navigate('/assets', { replace: true });
    }
  }, [authLoading, canManageAssets, navigate]);

  useEffect(() => {
    if (!isEdit && form.category_id) {
      generateAssetCode();
    } else if (!isEdit && !form.category_id) {
      setPreviewCode('');
      setForm(prev => ({ ...prev, asset_code: '' }));
    }
  }, [form.category_id, categories, isEdit]);

  const fetchMasterData = async () => {
    const [catRes, locRes, deptRes, venRes, condRes, statRes, userRes, responsibleRes] = await Promise.all([
      supabase.from('asset_categories').select('*').eq('is_active', true).order('display_order'),
      supabase.from('asset_locations').select('*').eq('is_active', true).order('location_name'),
      supabase.from('departments').select('*').eq('is_active', true).order('department_name'),
      supabase.from('vendors').select('*').eq('is_active', true).order('vendor_name'),
      supabase.from('asset_conditions').select('*').eq('is_active', true).order('display_order'),
      supabase.from('asset_statuses').select('*').eq('is_active', true).order('display_order'),
      supabase.from('user_profiles').select('id, full_name').eq('account_status', 'ACTIVE').order('full_name'),
      supabase.from('asset_responsibles').select('*').eq('is_active', true).order('responsible_name')
    ]);

    if (catRes.data) setCategories(catRes.data);
    if (locRes.data) setLocations(locRes.data);
    if (deptRes.data) setDepartments(deptRes.data);
    if (venRes.data) setVendors(venRes.data);
    if (condRes.data) setConditions(condRes.data);
    if (statRes.data) setStatuses(statRes.data);
    if (userRes.data) setUsers(userRes.data);
    if (responsibleRes.data) setAssetResponsibles(responsibleRes.data);
  };

  const fetchAsset = async () => {
    try {
      const { data, error } = await supabase.from('assets').select('*').eq('id', id).single();
      if (error) throw error;
      setForm({
        asset_code: data.asset_code || '',
        asset_name: data.asset_name || '',
        category_id: data.category_id || '',
        brand: data.brand || '',
        model: data.model || '',
        serial_number: data.serial_number || '',
        manufacture_year: data.manufacture_year || '',
        purchase_date: data.purchase_date || '',
        purchase_price: data.purchase_price || '',
        vendor_id: data.vendor_id || '',
        purchase_vendor_id: data.purchase_vendor_id || '',
        invoice_number: data.invoice_number || '',
        warranty_start_date: data.warranty_start_date || '',
        warranty_end_date: data.warranty_end_date || '',
        location_id: data.location_id || '',
        department_id: data.department_id || '',
        responsible_user_id: data.responsible_user_id || '',
        condition_id: data.condition_id || '',
        status_id: data.status_id || '',
        vendor_contact_name: data.vendor_contact_name || '',
        vehicle_registration_number: data.vehicle_registration_number || '',
        vehicle_owner_name: data.vehicle_owner_name || '',
        engine_number: data.engine_number || '',
        chassis_number: data.chassis_number || '',
        vehicle_color: data.vehicle_color || '',
        fuel_type: data.fuel_type || '',
        current_odometer: data.current_odometer || '',
        current_operating_hours: data.current_operating_hours || '',
        technical_specification: data.technical_specification || '',
        notes: data.notes || '',
        is_active: data.is_active,
        is_draft: data.is_draft
      });
      setOriginalDeactivation(data.is_active ? null : { reason: data.deactivation_reason, at: data.deactivated_at });

      const { data: photosData } = await supabase
        .from('asset_photos')
        .select('*')
        .eq('asset_id', id)
        .order('created_at');
      if (photosData) setPhotos(photosData);

      const { data: responsibleData } = await supabase
        .from('asset_responsible_assignments')
        .select('responsible_id')
        .eq('asset_id', id);
      if (responsibleData) {
        const responsibleIds = responsibleData.map(item => item.responsible_id);
        setSelectedResponsibleIds(responsibleIds);
        setInitialResponsibleIds(responsibleIds);
      }
    } catch (error) {
      toast.error('Gagal memuat data aset');
      navigate('/assets');
    }
  };

  const generateAssetCode = async () => {
    const category = categories.find(c => c.id === form.category_id);
    if (!category) return;

    setGeneratingCode(true);
    setPreviewCode('');
    setForm(prev => ({ ...prev, asset_code: '' }));
    try {
      const year = new Date().getFullYear();
      const { data, error } = await supabase.rpc('generate_asset_code', {
        cat_code: category.category_code,
        year_val: year
      });
      if (error) throw error;
      if (!data) throw new Error('Kode aset tidak berhasil dibuat');

      setPreviewCode(data);
      if (!isEdit) {
        setForm(prev => ({ ...prev, asset_code: data }));
      }
    } catch (error) {
      toast.error(`Gagal membuat kode aset: ${error.message}`);
    } finally {
      setGeneratingCode(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('File harus berupa gambar');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 5MB');
      return;
    }

    setUploadingPhoto(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = await authenticatedUploadPath(supabase,`asset-photos/${fileName}`);

      const { error: uploadError } = await supabase.storage
        .from('assets')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('assets')
        .getPublicUrl(filePath);

      if (isEdit) {
        const { error: dbError } = await supabase
          .from('asset_photos')
          .insert([{
            asset_id: id,
            photo_url: publicUrl,
            photo_type: 'foto',
            uploaded_by: profile?.id
          }]);

        if (dbError) throw dbError;

        const { data: photosData } = await supabase
          .from('asset_photos')
          .select('*')
          .eq('asset_id', id)
          .order('created_at');
        if (photosData) setPhotos(photosData);
      } else {
        setPhotos(prev => [...prev, {
          photo_url: publicUrl,
          photo_type: 'foto',
          is_primary: prev.length === 0
        }]);
      }

      toast.success('Foto berhasil diupload');
    } catch (error) {
      console.error('Upload error:', error);
      toast.error('Gagal upload foto: ' + error.message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDeletePhoto = async (photoId) => {
    if (!confirm('Yakin ingin menghapus foto ini?')) return;

    try {
      if (photoId) {
        const { error } = await supabase
          .from('asset_photos')
          .delete()
          .eq('id', photoId);
        if (error) throw error;
      }
      setPhotos(prev => prev.filter(p => p.id !== photoId));
      toast.success('Foto berhasil dihapus');
    } catch (error) {
      toast.error('Gagal menghapus foto');
    }
  };

  const handleSubmit = async (e, asDraft = false) => {
    e.preventDefault();
    if (!form.asset_name || !form.category_id) {
      toast.error('Nama aset dan kategori wajib diisi');
      return;
    }

    // Validasi: vendor wajib dipilih ketika status "Dipinjamkan"
    const selectedStatus = statuses.find(s => s.id === form.status_id);
    if (selectedStatus?.status_name === 'Dipinjamkan' && !form.vendor_id) {
      toast.error('Vendor wajib dipilih ketika status "Dipinjamkan"');
      return;
    }

    setLoading(true);
    try {
      const nullFields = ['category_id', 'vendor_id', 'purchase_vendor_id', 'location_id', 'department_id', 'responsible_user_id', 'condition_id', 'status_id', 'purchase_date', 'warranty_start_date', 'warranty_end_date', 'current_odometer', 'current_operating_hours'];
      const cleanedForm = { ...form };
      nullFields.forEach(field => {
        if (cleanedForm[field] === '') {
          cleanedForm[field] = null;
        }
      });

      // Lokasi vendor => penanggung jawab = vendor. Assignment PJ master harus dibersihkan,
      // sebab picker PJ tidak tampil di mode vendor dan assignment lama tersimpan ulang
      // secara tersembunyi (kasus MO-2026-0003: Asep Purnama masih tercatat sebagai PJ).
      const effectiveResponsibleIds = isVendorLocation ? [] : selectedResponsibleIds;

      // Lokasi internal => bersihkan vendor PJ yang basi (aset sudah kembali dari vendor),
      // kecuali status masih "Dipinjamkan" yang memang butuh vendor tercatat.
      if (!isVendorLocation && selectedStatus?.status_name !== 'Dipinjamkan') {
        cleanedForm.vendor_id = null;
        cleanedForm.vendor_contact_name = null;
      }

      const dataToSubmit = {
        ...cleanedForm,
        responsible_user_id: isVendorLocation ? null : getPrimaryResponsibleUserId(effectiveResponsibleIds),
        manufacture_year: form.manufacture_year ? parseInt(form.manufacture_year) : null,
        purchase_price: form.purchase_price ? parseFloat(form.purchase_price) : null,
        current_odometer: form.current_odometer ? parseFloat(form.current_odometer) : null,
        current_operating_hours: form.current_operating_hours ? parseFloat(form.current_operating_hours) : null,
        is_draft: asDraft,
        created_by: profile?.id
      };

      let assetId = id;

      if (isEdit) {
        const { asset_code, created_by, ...editableData } = dataToSubmit;
        // Pengaktifan ulang dari banner form: bersihkan jejak penonaktifan
        // (identik dengan handleActivate di AssetsPage.jsx).
        const reactivatingNow = originalDeactivation && form.is_active;
        if (reactivatingNow) {
          Object.assign(editableData, {
            deactivation_reason: null,
            deactivated_by: null,
            deactivated_at: null,
            updated_at: new Date().toISOString()
          });
        }
        const { error } = await supabase.from('assets').update(editableData).eq('id', id);
        if (error) throw error;
        await saveResponsibleAssignments(assetId, effectiveResponsibleIds);
        await logResponsibleTransfer(assetId, effectiveResponsibleIds);
        toast.success(
          reactivatingNow
            ? 'Aset berhasil diperbarui & diaktifkan kembali ke inventaris'
            : asDraft ? 'Draft berhasil disimpan' : 'Aset berhasil diperbarui'
        );
      } else {
        const { data, error } = await supabase.from('assets').insert([dataToSubmit]).select('id').single();
        if (error) throw error;
        assetId = data.id;
        await saveResponsibleAssignments(assetId, effectiveResponsibleIds);

        if (photos.length > 0) {
          const photoInserts = photos.map(photo => ({
            asset_id: assetId,
            photo_url: photo.photo_url,
            photo_type: photo.photo_type || 'foto',
            uploaded_by: profile?.id
          }));

          const { error: photoError } = await supabase
            .from('asset_photos')
            .insert(photoInserts);

          if (photoError) throw photoError;
        }

        toast.success(asDraft ? 'Draft berhasil disimpan' : 'Aset berhasil ditambahkan');
      }

      navigate('/assets');
    } catch (error) {
      const friendlyMessage = error?.message?.includes('row-level security')
        ? 'Akses ditolak: role Anda tidak berwenang menyimpan data aset'
        : error.message;
      toast.error(friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const toggleResponsible = (responsibleId) => {
    setSelectedResponsibleIds(prev =>
      prev.includes(responsibleId)
        ? prev.filter(id => id !== responsibleId)
        : [...prev, responsibleId]
    );
  };

  const getPrimaryResponsibleUserId = (ids = selectedResponsibleIds) => {
    const selected = ids
      .map(responsibleId => assetResponsibles.find(item => item.id === responsibleId))
      .filter(Boolean);
    return selected.find(item => item.user_profile_id)?.user_profile_id || null;
  };

  const saveResponsibleAssignments = async (assetId, ids = selectedResponsibleIds) => {
    const { error: deleteError } = await supabase
      .from('asset_responsible_assignments')
      .delete()
      .eq('asset_id', assetId);
    if (deleteError) throw deleteError;

    if (ids.length === 0) return;

    const assignments = ids.map((responsibleId, index) => ({
      asset_id: assetId,
      responsible_id: responsibleId,
      responsibility_type: index === 0 ? 'utama' : 'pendukung',
      is_primary: index === 0,
      created_by: profile?.id
    }));

    const { error: insertError } = await supabase
      .from('asset_responsible_assignments')
      .insert(assignments);
    if (insertError) throw insertError;
  };

  const logResponsibleTransfer = async (assetId, currentIdsArg = selectedResponsibleIds) => {
    const previousIds = [...initialResponsibleIds].sort();
    const currentIds = [...currentIdsArg].sort();
    if (JSON.stringify(previousIds) === JSON.stringify(currentIds)) return;

    const getNames = (ids) => ids
      .map((responsibleId) => assetResponsibles.find((item) => item.id === responsibleId)?.responsible_name)
      .filter(Boolean);
    const previousNames = getNames(previousIds);
    // Saat lokasi vendor, PJ efektif adalah vendor — bukan "Belum ditentukan".
    const currentNames = (isVendorLocation && currentIds.length === 0)
      ? [vendors.find(v => v.id === form.vendor_id)?.vendor_name || 'Vendor']
      : getNames(currentIds);

    const { error } = await supabase.from('asset_activity_logs').insert([{
      asset_id: assetId,
      user_id: profile?.id,
      action_type: 'RESPONSIBLE_TRANSFER',
      description: `Perpindahan penanggung jawab: ${previousNames.join(', ') || 'Belum ditentukan'} → ${currentNames.join(', ') || 'Belum ditentukan'}`,
      old_data: { responsible_ids: previousIds, responsible_names: previousNames },
      new_data: { responsible_ids: currentIds, responsible_names: currentNames, vendor_mode: isVendorLocation }
    }]);
    if (error) throw error;
    setInitialResponsibleIds(currentIdsArg);
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!form.asset_name.trim()) {
        toast.error('Nama aset wajib diisi');
        return;
      }
      if (!form.category_id) {
        toast.error('Kategori aset wajib dipilih');
        return;
      }
      if (generatingCode) {
        toast.error('Tunggu hingga kode aset selesai dibuat');
        return;
      }
      if (!form.asset_code) {
        toast.error('Kode aset belum berhasil dibuat. Pilih ulang kategori.');
        return;
      }
    }
    setStep(step + 1);
  };

  const steps = ['Identitas', 'Teknis', 'Pembelian', 'Penempatan', 'Foto', 'Review'];

  // Supplier (toko penjual) vs vendor operasional (maklun/PJ) — konsep berbeda.
  const supplierTypeNames = Object.values(VENDOR_TYPES).filter(t => t.toLowerCase().startsWith('supplier'));
  const supplierVendors = vendors.filter(v => supplierTypeNames.includes(v.vendor_type));
  const operationalVendors = vendors.filter(v => !supplierTypeNames.includes(v.vendor_type));
  // Vendor produksi (maklun jahit/bordir) — kandidat penanggung jawab saat
  // aset ditempatkan/dipinjamkan ke lokasi vendor.
  const productionVendors = vendors.filter(v => PRODUCTION_VENDOR_TYPES.includes(v.vendor_type));

  const ReviewField = ({ label, value }) => (
    <div className="p-3 rounded-lg bg-white/[0.03] border border-white/5">
      <p className="text-[11px] font-mono uppercase tracking-wider text-ink-500 mb-1">{label}</p>
      <p className="font-medium text-white text-sm">{value || '-'}</p>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/assets')} className="p-2 hover:bg-white/5 rounded-md transition-all">
          <ArrowLeft size={18} className="text-ink-300" />
        </button>
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-white tracking-tight">{isEdit ? 'Edit Aset' : 'Tambah Aset Baru'}</h1>
          <p className="text-sm text-ink-400">Lengkapi data aset per step</p>
        </div>
      </div>

      {/* Progress Steps */}
      <div className="card">
        <div className="flex items-center justify-between overflow-x-auto">
          {steps.map((label, idx) => (
            <div key={idx} className="flex items-center gap-2 flex-shrink-0">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-all ${
                step > idx + 1
                  ? 'bg-success-500 text-white shadow-glow-emerald'
                  : step === idx + 1
                    ? 'bg-gradient-to-br from-primary-500 to-indigo-600 text-white shadow-glow-blue'
                    : 'bg-white/5 border border-white/10 text-ink-500'
              }`}>
                {step > idx + 1 ? <Check size={14} /> : idx + 1}
              </div>
              <span className={`text-xs hidden md:block ${step >= idx + 1 ? 'text-white font-medium' : 'text-ink-500'}`}>{label}</span>
              {idx < steps.length - 1 && (
                <div className={`w-6 md:w-12 h-px ${step > idx + 1 ? 'bg-success-500/40' : 'bg-white/10'} hidden md:block`}></div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Banner inventaris — hanya mode edit, hanya jika aset dimuat dalam keadaan nonaktif */}
      {isEdit && originalDeactivation && !form.is_active && (
        <div className="card border border-orange-500/40 bg-orange-500/10">
          <div className="flex items-start gap-3">
            <AlertTriangle size={20} className="text-orange-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-orange-300">Aset ini NONAKTIF dari inventaris</p>
              <p className="text-xs text-ink-400 mt-1">
                Alasan: <span className="text-ink-300">{formatDeactivationReason(originalDeactivation.reason)}</span>
                {originalDeactivation.at && <> · dinonaktifkan {formatDeactivationDate(originalDeactivation.at)}</>}
              </p>
              <p className="text-xs text-ink-500 mt-1">
                Perhatian: field <span className="text-ink-300">Status</span> pada form ini (Aktif / Dipinjamkan / dll.)
                <em> tidak</em> mengubah status inventaris — keduanya berbeda.
              </p>
              <button
                type="button"
                onClick={() => setForm(prev => ({ ...prev, is_active: true }))}
                className="btn-primary text-sm mt-3 inline-flex items-center gap-2"
              >
                <Power size={14} />
                Aktifkan Kembali ke Inventaris
              </button>
            </div>
          </div>
        </div>
      )}
      {isEdit && originalDeactivation && form.is_active && (
        <div className="card border border-success-500/40 bg-success-500/10">
          <div className="flex items-center gap-3">
            <CheckCircle2 size={18} className="text-success-400 flex-shrink-0" />
            <p className="text-sm text-success-300 flex-1">
              Aset akan <span className="font-medium">diaktifkan kembali ke inventaris</span> saat Anda klik Simpan.
            </p>
            <button
              type="button"
              onClick={() => setForm(prev => ({ ...prev, is_active: false }))}
              className="text-xs text-ink-400 hover:text-ink-200 underline"
            >
              batalkan
            </button>
          </div>
        </div>
      )}

      <form onSubmit={(e) => handleSubmit(e, false)}>
        <div className="card space-y-5">
          {step === 1 && (
            <div className="space-y-4 animate-fade-in">
              <h3 className="section-title text-base">Identitas Aset</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">Nama Aset <span className="text-danger-400">*</span></label>
                  <input type="text" name="asset_name" className="input" value={form.asset_name} onChange={handleChange} required />
                </div>
                <div>
                  <label className="label">Kategori Aset <span className="text-danger-400">*</span></label>
                  <select name="category_id" className="input" value={form.category_id} onChange={handleChange} required>
                    <option value="">Pilih kategori...</option>
                    {rootCategories.map(parent => {
                      const children = categories.filter(category => category.parent_category_id === parent.id);
                      if (children.length === 0) {
                        return (
                          <option key={parent.id} value={parent.id}>
                            {parent.category_name} ({parent.category_code})
                          </option>
                        );
                      }
                      return (
                        <optgroup key={parent.id} label={parent.category_name}>
                          {children.map(child => (
                            <option key={child.id} value={child.id}>
                              {child.category_name} ({child.category_code})
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                    {orphanCategories.map(category => (
                      <option key={category.id} value={category.id}>
                        {category.category_name} ({category.category_code})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-ink-500 mt-1.5">Pilih jenis aset yang paling spesifik.</p>
                </div>
                <div>
                  <label className="label">Kode Aset <span className="text-danger-400">*</span></label>
                  <div className="relative">
                    <input
                      type="text"
                      name="asset_code"
                      className="input font-mono pr-10"
                      value={form.asset_code}
                      onChange={handleChange}
                      placeholder={form.category_id ? 'Membuat kode otomatis...' : 'Pilih kategori terlebih dahulu'}
                      readOnly={!isEdit}
                    />
                    {generatingCode && (
                      <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-primary-400 animate-spin" />
                    )}
                  </div>
                  {!isEdit && (
                    <p className="text-xs text-ink-500 mt-1.5">
                      {generatingCode
                        ? 'Sedang membuat kode berdasarkan kategori...'
                        : previewCode
                          ? <>Dibuat otomatis: <span className="text-primary-400 font-mono">{previewCode}</span></>
                          : 'Kode dibuat otomatis setelah kategori dipilih.'}
                    </p>
                  )}
                </div>
                <div>
                  <label className="label">Merek</label>
                  <input type="text" name="brand" className="input" value={form.brand} onChange={handleChange} />
                </div>
                <div>
                  <label className="label">Model</label>
                  <input type="text" name="model" className="input" value={form.model} onChange={handleChange} />
                </div>
                <div>
                  <label className="label">Nomor Seri</label>
                  <input type="text" name="serial_number" className="input font-mono" value={form.serial_number} onChange={handleChange} />
                </div>
                {!isVehicle && (
                  <div>
                    <label className="label">Tahun Produksi</label>
                    <input type="number" name="manufacture_year" className="input" value={form.manufacture_year} onChange={handleChange} />
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4 animate-fade-in">
              <h3 className="section-title text-base">Pembelian & Garansi</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">Tanggal Pembelian</label>
                  <input type="date" name="purchase_date" className="input" value={form.purchase_date} onChange={handleChange} />
                </div>
                <div>
                  <label className="label">Harga Pembelian</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500 pointer-events-none text-sm">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      name="purchase_price"
                      className="input pl-10 font-mono"
                      placeholder="0"
                      value={form.purchase_price ? Number(form.purchase_price).toLocaleString('id-ID') : ''}
                      onChange={(e) => setForm({ ...form, purchase_price: e.target.value.replace(/[^\d]/g, '') })}
                    />
                  </div>
                </div>
                <div>
                  <label className="label">Supplier (Toko Penjual)</label>
                  <select name="purchase_vendor_id" className="input" value={form.purchase_vendor_id} onChange={handleChange}>
                    <option value="">Pilih supplier...</option>
                    {supplierVendors.length > 0 && (
                      <optgroup label="Supplier">
                        {supplierVendors.map(v => (
                          <option key={v.id} value={v.id}>{v.vendor_name}{v.vendor_type ? ` — ${v.vendor_type}` : ''}</option>
                        ))}
                      </optgroup>
                    )}
                    {operationalVendors.length > 0 && (
                      <optgroup label="Vendor Lainnya">
                        {operationalVendors.map(v => (
                          <option key={v.id} value={v.id}>{v.vendor_name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <p className="text-[11px] text-ink-500 mt-1">
                    Toko/penjual tempat aset dibeli — berbeda dengan vendor penanggung jawab.
                    Supplier belum terdaftar? Tambahkan di Data Vendor dengan tipe Supplier.
                  </p>
                </div>
                <div>
                  <label className="label">Nomor Invoice</label>
                  <input type="text" name="invoice_number" className="input font-mono" value={form.invoice_number} onChange={handleChange} />
                </div>
                <div>
                  <label className="label">Awal Garansi</label>
                  <input type="date" name="warranty_start_date" className="input" value={form.warranty_start_date} onChange={handleChange} />
                </div>
                <div>
                  <label className="label">Akhir Garansi</label>
                  <input type="date" name="warranty_end_date" className="input" value={form.warranty_end_date} onChange={handleChange} />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4 animate-fade-in">
              <h3 className="section-title text-base">Penempatan</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">Lokasi</label>
                  <select name="location_id" className="input" value={form.location_id} onChange={handleChange}>
                    <option value="">Pilih lokasi...</option>
                    {locations.map(loc => (
                      <option key={loc.id} value={loc.id}>{loc.location_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Departemen</label>
                  <select name="department_id" className="input" value={form.department_id} onChange={handleChange}>
                    <option value="">Pilih departemen...</option>
                    {departments.map(dept => (
                      <option key={dept.id} value={dept.id}>{dept.department_name}</option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="label">Penanggung Jawab</label>
                  {isVendorLocation ? (
                    <div className="p-3 rounded-lg border border-primary-500/20 bg-primary-500/5">
                      <p className="text-xs text-primary-300 mb-2">Lokasi vendor terdeteksi. Pilih vendor sebagai penanggung jawab <span className="text-ink-400">(vendor operasional/maklun — bukan toko penjual aset; supplier pembelian diisi pada step Pembelian)</span>:</p>
                      <select
                        name="vendor_id"
                        className="input"
                        value={form.vendor_id}
                        onChange={handleChange}
                      >
                        <option value="">Pilih vendor...</option>
                        {productionVendors.map(v => (
                          <option key={v.id} value={v.id}>{v.vendor_name}</option>
                        ))}
                      </select>
                      {form.vendor_id && (
                        <div className="mt-2">
                          <label className="label">Nama Kontak di Vendor</label>
                          <input
                            type="text"
                            name="vendor_contact_name"
                            className="input"
                            value={form.vendor_contact_name}
                            onChange={handleChange}
                            placeholder="Nama orang yang bisa dihubungi di vendor"
                          />
                        </div>
                      )}
                    </div>
                  ) : assetResponsibles.length === 0 ? (
                    <div className="p-3 rounded-lg border border-warning-500/20 bg-warning-500/10 text-sm text-warning-300">
                      Belum ada master penanggung jawab aktif. Tambahkan dulu di menu Master Data &gt; Penanggung Jawab.
                    </div>
                  ) : (
                    <div>
                      <select
                        className="input"
                        value={selectedResponsibleIds[0] || ''}
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          if (selectedId) {
                            setSelectedResponsibleIds([selectedId]);
                          } else {
                            setSelectedResponsibleIds([]);
                          }
                        }}
                      >
                        <option value="">Pilih penanggung jawab...</option>
                        {assetResponsibles.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.responsible_name} {item.role_title ? `(${item.role_title})` : ''}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-ink-400 mt-1">Pilih satu penanggung jawab utama untuk aset ini</p>
                    </div>
                  )}
                </div>
                <div>
                  <label className="label">Kondisi</label>
                  <select name="condition_id" className="input" value={form.condition_id} onChange={handleChange}>
                    <option value="">Pilih kondisi...</option>
                    {conditions.map(c => (
                      <option key={c.id} value={c.id}>{c.condition_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Status</label>
                  <select name="status_id" className="input" value={form.status_id} onChange={handleChange}>
                    <option value="">Pilih status...</option>
                    {statuses.map(s => (
                      <option key={s.id} value={s.id}>{s.status_name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 animate-fade-in">
              <h3 className="section-title text-base">Data Teknis</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {isVehicle && (
                  <>
                    <div>
                      <label className="label">Plat Nomor</label>
                      <input type="text" name="vehicle_registration_number" className="input font-mono uppercase" value={form.vehicle_registration_number} onChange={handleChange} placeholder="Contoh: B 1234 XYZ" />
                    </div>
                    <div>
                      <label className="label">Nama Pemilik</label>
                      <input type="text" name="vehicle_owner_name" className="input uppercase" value={form.vehicle_owner_name} onChange={handleChange} placeholder="Sesuai STNK" />
                    </div>
                    <div>
                      <label className="label">Nomor Rangka</label>
                      <input type="text" name="chassis_number" className="input font-mono uppercase" value={form.chassis_number} onChange={handleChange} placeholder="NIK/VIN sesuai STNK" />
                    </div>
                    <div>
                      <label className="label">Nomor Mesin</label>
                      <input type="text" name="engine_number" className="input font-mono uppercase" value={form.engine_number} onChange={handleChange} placeholder="Sesuai STNK" />
                    </div>
                    <div>
                      <label className="label">Warna</label>
                      <input type="text" name="vehicle_color" className="input" value={form.vehicle_color} onChange={handleChange} placeholder="Sesuai STNK" />
                    </div>
                    <div>
                      <label className="label">Bahan Bakar / Sumber Energi</label>
                      <input type="text" name="fuel_type" className="input" value={form.fuel_type} onChange={handleChange} placeholder="Contoh: Bensin, Solar, Listrik" />
                    </div>
                    <div>
                      <label className="label">Tahun Pembuatan</label>
                      <input type="number" name="manufacture_year" className="input" value={form.manufacture_year} onChange={handleChange} min="1900" max={new Date().getFullYear() + 1} placeholder="Sesuai STNK" />
                    </div>
                    <div>
                      <label className="label">Kilometer Saat Ini</label>
                      <input type="number" name="current_odometer" className="input" value={form.current_odometer} onChange={handleChange} />
                    </div>
                  </>
                )}
                <div className="md:col-span-2">
                  <label className="label">Spesifikasi Teknis</label>
                  <textarea name="technical_specification" className="input" rows="4" value={form.technical_specification} onChange={handleChange}></textarea>
                </div>
                <div className="md:col-span-2">
                  <label className="label">Catatan</label>
                  <textarea name="notes" className="input" rows="3" value={form.notes} onChange={handleChange}></textarea>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4 animate-fade-in">
              <h3 className="section-title text-base">Foto Aset</h3>

              <div className="border-2 border-dashed border-white/10 rounded-lg p-6 text-center hover:border-primary-500/50 hover:bg-primary-500/[0.03] transition-all">
                <input
                  type="file"
                  id="photo-upload"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                  disabled={uploadingPhoto}
                />
                <label htmlFor="photo-upload" className="cursor-pointer">
                  <div className="flex flex-col items-center gap-2">
                    <div className="p-3 rounded-full bg-primary-500/10 border border-primary-500/20">
                      <Upload size={20} className="text-primary-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">
                        {uploadingPhoto ? 'Mengupload...' : 'Klik untuk upload foto'}
                      </p>
                      <p className="text-xs text-ink-500 mt-1 font-mono">PNG, JPG, JPEG · MAX 5MB</p>
                    </div>
                  </div>
                </label>
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {photos.map((photo, idx) => (
                    <div key={photo.id || idx} className="relative group rounded-lg overflow-hidden">
                      <StorageImage
                        src={photo.photo_url}
                        alt={`Foto aset ${idx + 1}`}
                        className="w-full h-40 object-cover"
                      />
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(photo.id)}
                          className="p-2 bg-danger-500/90 text-white rounded-md hover:bg-danger-500"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      {photo.is_primary && (
                        <span className="absolute top-2 left-2 badge badge-yellow text-[10px]">Utama</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4 animate-fade-in">
              <h3 className="section-title text-base">Review Data</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ReviewField label="Nama Aset" value={form.asset_name} />
                <ReviewField label="Kode Aset" value={form.asset_code} />
                <ReviewField label="Kategori" value={getCategoryLabel(form.category_id)} />
                <ReviewField label="Merek" value={form.brand} />
                <ReviewField label="Lokasi" value={locations.find(l => l.id === form.location_id)?.location_name} />
                <ReviewField label="Departemen" value={departments.find(d => d.id === form.department_id)?.department_name} />
                <ReviewField
                  label="Penanggung Jawab"
                  value={
                    isVendorLocation
                      ? [
                          vendors.find(v => v.id === form.vendor_id)?.vendor_name,
                          form.vendor_contact_name ? `Kontak: ${form.vendor_contact_name}` : null
                        ].filter(Boolean).join(' · ')
                      : selectedResponsibleIds.map(responsibleId => assetResponsibles.find(item => item.id === responsibleId)?.responsible_name).filter(Boolean).join(', ')
                  }
                />
                {isVendorLocation && form.vendor_id && (
                  <ReviewField label="Jenis PJ" value="Vendor (bukan karyawan)" />
                )}
                <ReviewField label="Kondisi" value={conditions.find(c => c.id === form.condition_id)?.condition_name} />
                <ReviewField label="Status" value={statuses.find(s => s.id === form.status_id)?.status_name} />
                {form.purchase_vendor_id && (
                  <ReviewField label="Supplier (Toko Penjual)" value={vendors.find(v => v.id === form.purchase_vendor_id)?.vendor_name} />
                )}
                {isEdit && originalDeactivation && form.is_active && (
                  <ReviewField label="Inventaris" value="Aktif (diaktifkan kembali)" />
                )}
                {isVehicle && (
                  <>
                    <ReviewField label="Plat Nomor" value={form.vehicle_registration_number} />
                    <ReviewField label="Nama Pemilik" value={form.vehicle_owner_name} />
                    <ReviewField label="Nomor Rangka" value={form.chassis_number} />
                    <ReviewField label="Nomor Mesin" value={form.engine_number} />
                    <ReviewField label="Warna" value={form.vehicle_color} />
                    <ReviewField label="Bahan Bakar / Sumber Energi" value={form.fuel_type} />
                    <ReviewField label="Tahun Pembuatan" value={form.manufacture_year} />
                  </>
                )}
                <ReviewField label="Foto" value={`${photos.length} foto`} />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-white/5">
            <div>
              {step > 1 && (
                <button type="button" onClick={() => setStep(step - 1)} className="btn-secondary">
                  Kembali
                </button>
              )}
            </div>
            <div className="flex gap-3">
              {step < 6 ? (
                <button type="button" onClick={handleNextStep} className="btn-primary" disabled={generatingCode}>
                  Lanjut
                </button>
              ) : (
                <>
                  <button type="button" onClick={(e) => handleSubmit(e, true)} className="btn-secondary" disabled={loading}>
                    Simpan Draft
                  </button>
                  <button type="submit" className="btn-primary" disabled={loading}>
                    {loading ? (
                      <>
                        <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                        </svg>
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Save size={14} />
                        Simpan Aset
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
