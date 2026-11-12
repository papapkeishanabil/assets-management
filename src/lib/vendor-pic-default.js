// Defaults follow active account roles; names and profile IDs are never fixed in code.
export const VENDOR_PIC_USER_SELECT = 'id,full_name,account_status,role_id';

export function resolveVendorPic({ users = [], candidatePicId = '', currentUserId = '' } = {}) {
  const active = users.filter((user) => user.account_status === 'ACTIVE');
  if (candidatePicId && active.some((user) => user.id === candidatePicId)) return candidatePicId;
  const sourcing = active.filter((user) => user.role?.role_name === 'sourcing');
  if (sourcing.length === 1) return sourcing[0].id;
  return sourcing.some((user) => user.id === currentUserId) ? currentUserId : '';
}
