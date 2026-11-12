import { useCallback, useEffect, useRef } from 'react';
import { resolveVendorPic } from '../lib/vendor-pic-default';

// Late option loads can fill a new form, but never undo a deliberate PIC choice.
export function useVendorPicDefault({ users, candidatePicId, currentUserId, contextKey, enabled = true, setForm }) {
  const chosen = useRef(false);
  const markPicChosen = useCallback(() => { chosen.current = true; }, []);
  const resetPicChoice = useCallback(() => { chosen.current = false; }, []);
  const suggested = resolveVendorPic({ users, candidatePicId, currentUserId });
  useEffect(() => {
    if (!enabled || chosen.current) return;
    setForm((form) => form.internal_pic_id === suggested ? form : { ...form, internal_pic_id: suggested });
  }, [suggested, contextKey, enabled, setForm]);
  return { markPicChosen, resetPicChoice };
}
