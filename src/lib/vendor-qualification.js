import { supabase } from './supabase';
export const qualificationBackendMissing = error => ['PGRST202', 'PGRST205', '42P01', '42883'].includes(error?.code);
export async function fetchQualification(candidateId, refresh = false) {
  const { data, error } = await supabase.rpc(refresh ? 'vendor_refresh_qualification' : 'vendor_qualification_status', { p_candidate_id: candidateId });
  if (error) throw error; return data;
}
export async function submitQualification(state, requestId) {
  const { data, error } = await supabase.rpc('vendor_submit_qualification', {
    p_candidate_id: state.candidate_id, p_expected_updated_at: state.updated_at,
    p_basis_token: state.basis_token, p_request_id: requestId
  });
  if (error) throw error; return data;
}
export async function fetchQualificationQueue(category = '', pic = '') {
  const { data, error } = await supabase.rpc('vendor_qualification_queue', { p_category_id: category || null, p_pic_id: pic || null });
  if (error) throw error; return data;
}
