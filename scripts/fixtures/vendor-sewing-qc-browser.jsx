// Synthetic inputs only, served by the loopback test runner.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import SampleQCModal from '../../src/components/vendor/SampleQCModal';
import SampleDetailModal from '../../src/components/vendor/SampleDetailModal';
import QCParametersModal from '../../src/components/vendor/QCParametersModal';
import '../../src/index.css';
function Harness() {
  const [open, setOpen] = useState(true), [saved, setSaved] = useState(false);
  const { sample, options, editing, mode } = window.sewingFixture;
  const props = { onClose: () => setOpen(false), onSaved: () => { setSaved(true); setOpen(false); } };
  return <main><output aria-label="Tersimpan">{String(saved)}</output>{open && (mode === 'masters'
    ? <QCParametersModal {...props} options={options} />
    : mode === 'detail' ? <SampleDetailModal id={sample.id} canSamples={false} canQC canWriteSamples={false} canWriteQC={false} readOnly options={options} onClose={props.onClose} onChanged={() => {}} onRelated={() => {}} />
    : <SampleQCModal {...props} sample={sample} options={options} editing={editing} />)}</main>;
}
createRoot(document.getElementById('root')).render(<Harness />);
