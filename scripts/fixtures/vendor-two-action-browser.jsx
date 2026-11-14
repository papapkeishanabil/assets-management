import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import SampleDetailModal from '../../src/components/vendor/SampleDetailModal';
import SampleFormModal from '../../src/components/vendor/SampleFormModal';
import SampleStatusModal from '../../src/components/vendor/SampleStatusModal';
import VendorSamplesPanel from '../../src/components/vendor/VendorSamplesPanel';
const fixture = window.sampleActionFixture;
document.documentElement.dataset.theme = fixture.theme || 'light';
function Harness() {
  const [saved, setSaved] = useState(false);
  return <main className="p-5"><output hidden aria-label="Tersimpan">{String(saved)}</output>{fixture.mode === 'assignment' ? <SampleFormModal candidateId={fixture.sample.candidate_id} options={fixture.options} currentUserId={fixture.sample.internal_pic_id} onClose={() => {}} onSaved={() => setSaved(true)} /> : fixture.mode === 'panel' ? <VendorSamplesPanel /> : fixture.mode === 'status' ? !saved && <SampleStatusModal sample={fixture.sample} nextStatus={fixture.nextStatus} options={fixture.options} profileId={fixture.sample.internal_pic_id} onClose={() => {}} onSaved={() => setSaved(true)} /> : <SampleDetailModal id={fixture.sample.id} options={fixture.options} canSamples canQC={fixture.canQC !== false} canWriteSamples={fixture.canWriteSamples !== false} canWriteQC={fixture.canWriteQC !== false} readOnly={fixture.readOnly} profileId={fixture.sample.internal_pic_id} onClose={() => {}} onChanged={() => setSaved(true)} onRelated={() => {}} />}</main>;
}
createRoot(document.getElementById('root')).render(<Harness />);
