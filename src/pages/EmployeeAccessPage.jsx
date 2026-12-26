import {useEffect,useState}from'react';
import{useAuth}from'../contexts/AuthContext';
import{useRolePermissions}from'../hooks/useRolePermissions';
import{supabase}from'../lib/supabase';
import{StorageImage}from'../components/StorageMedia';
import EmployeesPage from'./contracts/EmployeesPage';
export default function EmployeeAccessPage(){
 const{role}=useAuth();const{hasAccess,loading}=useRolePermissions();const[rows,setRows]=useState([]),[error,setError]=useState('');
 const personal=['hrd','super_admin'].includes(role?.role_name)||hasAccess('employee_personal_information');
 useEffect(()=>{if(loading||personal)return;let active=true;supabase.from('employee_directory').select('*').order('full_name').then(r=>{if(active){setRows(r.data||[]);setError(r.error?'Directory karyawan tidak dapat dimuat':'');}});return()=>{active=false;};},[loading,personal]);
 if(loading)return <p>Memuat akses karyawan...</p>;if(personal)return <EmployeesPage/>;
 return <section className="space-y-4"><h1 className="text-2xl font-semibold">Direktori Karyawan</h1>{error&&<p role="alert">{error}</p>}<div className="card overflow-x-auto"><table className="table"><thead><tr><th>Foto</th><th>Kode</th><th>Nama</th><th>Divisi</th><th>Departemen</th><th>Subdepartemen</th><th>Bagian kerja</th><th>Jabatan</th><th>Status</th></tr></thead><tbody>{rows.map(e=><tr key={e.id}><td>{e.photo_url&&<StorageImage src={e.photo_url} alt={e.full_name} className="w-10 h-10 rounded-full object-cover"/>}</td><td className="font-mono">{e.employee_code}</td><td>{e.full_name}</td><td>{e.division_name||'-'}</td><td>{e.department_name||'-'}</td><td>{e.sub_department_name||'-'}</td><td>{e.work_section_name||'-'}</td><td>{e.position||'-'}</td><td>{e.is_active?'Aktif':'Tidak aktif'}</td></tr>)}</tbody></table></div></section>;
}
