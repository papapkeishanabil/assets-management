// Synthetic data and intercepted loopback APIs only; no real user session.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import SampleDetailModal from '../../src/components/vendor/SampleDetailModal';
import SampleFormModal from '../../src/components/vendor/SampleFormModal';
import { fetchSamples } from '../../src/lib/vendor-sampling';
import { displayProductCode } from '../../src/lib/vendor-product-code';
import '../../src/index.css';
function Harness() {
  const { mode, sample, reference, options } = window.skuFixture;
  const [saved, setSaved] = useState(false), [rows, setRows] = useState(null);
  const props = { options, onClose() {}, onSaved() { setSaved(true); } };
  return <main><output aria-label="Tersimpan">{String(saved)}</output>{mode === 'detail'
    ? <SampleDetailModal id={sample.id} options={options} canSamples canQC={false} canWriteSamples={false} canWriteQC={false} onClose={() => {}} onChanged={() => {}} />
    : mode === 'search' ? <><button onClick={async () => setRows((await fetchSamples({ search: 'KK-013' })).rows)}>Cari sampel KK-013</button>{rows?.map(s => <p key={s.id}>{displayProductCode(s.product_code)}</p>)}</>
    : <SampleFormModal {...props} candidateId={sample.candidate_id} editing={mode === 'edit' ? { ...sample, product_reference: reference } : null} />}</main>;
}
createRoot(document.getElementById('root')).render(<Harness />);
