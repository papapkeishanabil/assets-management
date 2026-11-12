// Synthetic loopback-only form harness. Never imported by the application.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import VendorFormModal from '../../src/components/vendor/VendorFormModal';
import FollowUpModal from '../../src/components/vendor/FollowUpModal';
import SampleFormModal from '../../src/components/vendor/SampleFormModal';
import SampleStatusModal from '../../src/components/vendor/SampleStatusModal';
import { fetchVendorPicUsers } from '../../src/lib/vendor-pic-helpers';

const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const candidates = [
  { id: id(11), candidate_code: 'VR-TEST1', business_name: 'Vendor fixture A', internal_pic_id: id(2) },
  { id: id(12), candidate_code: 'VR-TEST2', business_name: 'Vendor fixture B', internal_pic_id: id(3) }
];
const category = { id: id(20), name: 'Jahit fixture', is_active: true, specialties: [] };
const scenario = new URLSearchParams(location.search).get('scenario') || 'candidate';
function Harness() {
  const [users, setUsers] = useState([]), [open, setOpen] = useState(true), [saved, setSaved] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    let ignore = false;
    fetchVendorPicUsers().then(rows => { if (!ignore) setUsers(rows); }).catch(err => { if (!ignore) setError(err.message); });
    window.vendorPicTest = { refresh: () => setUsers(rows => [...rows, { id: id(5), full_name: 'Resources kedua fixture', account_status: 'ACTIVE', role: { role_name: 'sourcing' } }]) };
    return () => { ignore = true; delete window.vendorPicTest; };
  }, []);
  const actor = scenario === 'multi-actor' ? id(2) : id(1);
  const options = { users, candidates, categories: [category], parameters: [], employees: [] };
  const sample = { id: id(30), sample_code: 'S-FIXTURE', candidate_id: id(12), sample_type: 'JAHIT_PRODUK', product_code: 'FIXTURE', brief: 'Brief fixture untuk pengujian lokal', material_source: 'HARMAS', quantity: 1, unit: 'pcs', status: 'BRIEF_DIBUAT', internal_pic_id: scenario === 'status-existing' || scenario === 'sample-edit' ? id(2) : null };
  const props = { onClose: () => setOpen(false), onSaved: () => { setSaved(true); setOpen(false); } };
  return <main>
    <button onClick={() => setOpen(true)}>Buka form</button>
    <output aria-label="Jumlah opsi">{users.length}</output><output aria-label="Tersimpan">{String(saved)}</output>
    {error && <p role="alert">{error}</p>}
    {scenario.startsWith('candidate') || ['multi', 'multi-actor', 'pagination'].includes(scenario)
      ? <VendorFormModal {...props} open={open} users={users} currentUserId={actor} categories={[category]}
        editing={scenario === 'candidate-edit' || scenario === 'candidate-edit-empty' ? { ...candidates[0], category_id: category.id, internal_pic_id: scenario === 'candidate-edit' ? id(3) : null } : null} />
      : !open ? null : scenario.startsWith('followup')
        ? <FollowUpModal {...props} candidates={candidates} users={users} currentUserId={actor} candidateId={scenario === 'followup-fixed' ? id(12) : ''} />
        : scenario.startsWith('status')
          ? <SampleStatusModal {...props} options={options} sample={sample} profileId={actor} />
          : <SampleFormModal {...props} options={options} currentUserId={actor} candidateId={scenario === 'sample-fixed' ? id(12) : ''} editing={scenario.startsWith('sample-edit') ? sample : null} />}
  </main>;
}
createRoot(document.getElementById('root')).render(<Harness />);
