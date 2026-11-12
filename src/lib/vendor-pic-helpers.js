import { supabase } from './supabase';
import { VENDOR_PIC_USER_SELECT } from './vendor-pic-default';

async function all(table, columns, configure = query => query) {
  const rows = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await configure(supabase.from(table).select(columns)).order('id').range(from, from + 499);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

export async function fetchVendorPicUsers() {
  // Match UsersPage: resolve role_id explicitly without relying on a PostgREST relation.
  const [users, roles] = await Promise.all([
    all('user_profiles', VENDOR_PIC_USER_SELECT, query => query.eq('account_status', 'ACTIVE')),
    all('roles', 'id,role_name')
  ]);
  const byId = new Map(roles.map(role => [role.id, role]));
  return users.map(user => ({ ...user, role: byId.get(user.role_id) || null }))
    .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'id'));
}
