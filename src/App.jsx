import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from './lib/supabase';
import MainLayout from './components/layout/MainLayout';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';
import UsersPage from './pages/UsersPage';
import RolesPage from './pages/RolesPage';
import MaintenanceTypesPage from './pages/MaintenanceTypesPage';
import MaintenanceSchedulesPage from './pages/MaintenanceSchedulesPage';
import MaintenanceScheduleForm from './pages/MaintenanceScheduleForm';
import MaintenanceScheduleDetailPage from './pages/MaintenanceScheduleDetailPage';
import MaintenanceDraftsPage from './pages/MaintenanceDraftsPage';
import MaintenanceExecutionsPage from './pages/MaintenanceExecutionsPage';
import RolePermissionsPage from './pages/RolePermissionsPage';
import CategoriesPage from './pages/CategoriesPage';
import LocationsPage from './pages/LocationsPage';
import DepartmentsPage from './pages/DepartmentsPage';
import AssetResponsiblesPage from './pages/AssetResponsiblesPage';
import VendorsPage from './pages/VendorsPage';
import AssetsPage from './pages/AssetsPage';
import AssetDetailPage from './pages/AssetDetailPage';
import AssetFormPage from './pages/AssetFormPage';
import AssetQrPage from './pages/AssetQrPage';
import AssetQrLabelsPage from './pages/AssetQrLabelsPage';
import NotificationsPage from './pages/NotificationsPage';
import InspectionsPage from './pages/InspectionsPage';
import InspectionDetailPage from './pages/InspectionDetailPage';
import ScheduleExecutionsPage from './pages/ScheduleExecutionsPage';
import SettingsPage from './pages/SettingsPage';
import SystemNotificationTestPage from './pages/SystemNotificationTestPage';
import PPMMeetingsPage from './pages/PPMMeetingsPage';
import PPMCreateMeetingPage from './pages/PPMCreateMeetingPage';
import PPMMeetingRoomPage from './pages/PPMMeetingRoomPage';
import PPMPoDetailPage from './pages/PPMPoDetailPage';
import LoadingScreen from './components/LoadingScreen';
import { ROLES } from './lib/constants';
import { useRolePermissions } from './hooks/useRolePermissions';
import { MASTER_VENDOR_READ_ROLES } from './lib/vendor-constants';
import ContractsPage from './pages/contracts/ContractsPage';
import ContractFormPage from './pages/contracts/ContractFormPage';
import ContractDetailPage from './pages/contracts/ContractDetailPage';
import ContractTypesPage from './pages/contracts/ContractTypesPage';
import EmployeesPage from './pages/contracts/EmployeesPage';
import VendorDatabasePage from './pages/vendor/VendorDatabasePage';
import VendorDetailPage from './pages/vendor/VendorDetailPage';
import VendorDashboardPage from './pages/vendor/VendorDashboardPage';
import VendorFollowupsPage from './pages/vendor/VendorFollowupsPage';
const VendorMapPage = lazy(() => import('./pages/vendor/VendorMapPage'));
const VendorSamplesPage = lazy(() => import('./pages/vendor/VendorSamplesPage'));
const VendorApprovalsPage = lazy(() => import('./pages/vendor/VendorApprovalsPage'));

function LogoutButton() {
  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  return (
    <button
      onClick={handleLogout}
      className="text-primary-400 hover:text-primary-300 font-medium text-sm transition-colors"
    >
      Kembali ke Login
    </button>
  );
}

function ProtectedRoute({ children }) {
  const { profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingScreen />;
  if (!profile) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }
  
  if (profile.account_status !== 'ACTIVE') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink-950 p-4 relative overflow-hidden">
        {/* Ambient orbs */}
        <div className="orb w-[500px] h-[500px] bg-warning-600/15 top-[-200px] left-[-150px] animate-orbit pointer-events-none fixed"></div>
        <div className="orb w-[400px] h-[400px] bg-primary-600/10 bottom-[-100px] right-[10%] animate-orbit pointer-events-none fixed" style={{ animationDelay: '-10s' }}></div>
        <div className="absolute inset-0 dot-grid-bg opacity-30 pointer-events-none"></div>

        <div className="card max-w-md w-full text-center relative">
          <div className="w-16 h-16 bg-warning-500/10 border border-warning-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-warning-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m0 0v2m0-2h2m-2 0H10m9.364-7.364A9 9 0 1112 3a9 9 0 017.364 4.636z" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">Akun Belum Aktif</h2>
          <p className="text-ink-300 mb-2">
            Status akun Anda: <span className="font-medium text-white font-mono">{profile.account_status}</span>
          </p>
          {profile.account_status === 'PENDING' && (
            <p className="text-sm text-ink-400 mb-4">
              Akun Anda masih menunggu persetujuan dari Super Admin.
            </p>
          )}
          {profile.account_status === 'REJECTED' && (
            <p className="text-sm text-danger-300 mb-4">
              Pendaftaran Anda ditolak. Silakan hubungi Super Admin.
            </p>
          )}
          {profile.account_status === 'DISABLED' && (
            <p className="text-sm text-ink-400 mb-4">
              Akun Anda dinonaktifkan. Silakan hubungi Super Admin.
            </p>
          )}
          <LogoutButton />
        </div>
      </div>
    );
  }

  return children;
}

function LoginRoute() {
  const { profile } = useAuth();
  const location = useLocation();
  const returnTo = new URLSearchParams(location.search).get('returnTo');
  const safeTarget = returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/dashboard';
  return profile ? <Navigate to={safeTarget} replace /> : <LoginPage />;
}

function AdminRoute({ children }) {
  const { role, profile, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!profile) return <Navigate to="/login" replace />;
  if (!role || role.role_name !== ROLES.SUPER_ADMIN) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function HRDRoute({ children }) {
  const { role, profile, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!profile) return <Navigate to="/login" replace />;
  if (!role || !['super_admin', 'hrd'].includes(role.role_name)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

// Modul Manajemen Vendor: guard kombinasi role + module access
// (RLS database tetap penjaga utama; ini mencegah akses URL langsung).
function VendorRoute({ children, moduleKey = 'vendor_management', allowedRoles = ['super_admin', 'hrd', 'direksi', 'sourcing'] }) {
  const { role, profile, loading } = useAuth();
  const { hasAccess, loading: permissionsLoading } = useRolePermissions();

  if (loading || permissionsLoading) return <LoadingScreen />;
  if (!profile) return <Navigate to="/login" replace />;
  const roleAllowed = role && allowedRoles.includes(role.role_name);
  if (!roleAllowed || !hasAccess(moduleKey)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default function App() {
  const { profile, loading } = useAuth();

  if (loading) return <LoadingScreen />;

  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/scan/assets/:token" element={<AssetQrPage />} />

      {/* Protected Routes */}
      <Route path="/" element={
        <ProtectedRoute>
          <MainLayout />
        </ProtectedRoute>
      }>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="inspections" element={<InspectionsPage />} />
        <Route path="inspections/:id" element={<InspectionDetailPage />} />
        <Route path="schedule-executions" element={<ScheduleExecutionsPage />} />
        <Route path="users" element={
          <AdminRoute>
            <UsersPage />
          </AdminRoute>
        } />
        <Route path="roles" element={
          <AdminRoute>
            <RolesPage />
          </AdminRoute>
        } />
        <Route path="categories" element={
          <HRDRoute>
            <CategoriesPage />
          </HRDRoute>
        } />
        <Route path="locations" element={
          <HRDRoute>
            <LocationsPage />
          </HRDRoute>
        } />
        <Route path="departments" element={
          <HRDRoute>
            <DepartmentsPage />
          </HRDRoute>
        } />
        <Route path="asset-responsibles" element={
          <HRDRoute>
            <AssetResponsiblesPage />
          </HRDRoute>
        } />
        <Route path="vendors" element={
          <VendorRoute moduleKey="vendors" allowedRoles={MASTER_VENDOR_READ_ROLES}>
            <VendorsPage />
          </VendorRoute>
        } />
        <Route path="vendors/pendukung" element={
          <VendorRoute moduleKey="vendors" allowedRoles={MASTER_VENDOR_READ_ROLES}>
            <VendorsPage scope="support" />
          </VendorRoute>
        } />
        <Route path="vendor" element={<VendorRoute><VendorDashboardPage /></VendorRoute>} />
        <Route path="vendor/approvals" element={<VendorRoute moduleKey="vendor_approval"><Suspense fallback={<LoadingScreen />}><VendorApprovalsPage /></Suspense></VendorRoute>} />
        <Route path="vendor/samples" element={<VendorRoute moduleKey="vendor_samples"><Suspense fallback={<LoadingScreen />}><VendorSamplesPage /></Suspense></VendorRoute>} />
        <Route path="vendor/qc" element={<VendorRoute moduleKey="vendor_qc"><Suspense fallback={<LoadingScreen />}><VendorSamplesPage mode="qc" /></Suspense></VendorRoute>} />
        <Route path="vendor/followups" element={<VendorRoute moduleKey="vendor_followups"><VendorFollowupsPage /></VendorRoute>} />
        <Route path="vendor/map" element={<VendorRoute moduleKey="vendor_map"><Suspense fallback={<LoadingScreen />}><VendorMapPage /></Suspense></VendorRoute>} />
        <Route path="vendor/database" element={
          <VendorRoute>
            <VendorDatabasePage />
          </VendorRoute>
        } />
        <Route path="vendor/database/:id" element={
          <VendorRoute>
            <VendorDetailPage />
          </VendorRoute>
        } />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="assets/new" element={<AssetFormPage />} />
        <Route path="assets/qr-labels" element={<AssetQrLabelsPage />} />
        <Route path="assets/:id" element={<AssetDetailPage />} />
        <Route path="assets/:id/edit" element={<AssetFormPage />} />
        <Route path="maintenance/types" element={
          <HRDRoute>
            <MaintenanceTypesPage />
          </HRDRoute>
        } />
        <Route path="maintenance/schedules" element={<MaintenanceSchedulesPage />} />
        <Route path="maintenance/schedules/new" element={
          <HRDRoute>
            <MaintenanceScheduleForm />
          </HRDRoute>
        } />
        <Route path="maintenance/schedules/:id" element={<MaintenanceScheduleDetailPage />} />
        <Route path="maintenance/drafts" element={
          <HRDRoute>
            <MaintenanceDraftsPage />
          </HRDRoute>
        } />
        <Route path="maintenance/executions" element={<MaintenanceExecutionsPage />} />
        <Route path="roles/permissions" element={
          <AdminRoute>
            <RolePermissionsPage />
          </AdminRoute>
        } />
        <Route path="maintenance/schedules/:id/edit" element={
          <HRDRoute>
            <MaintenanceScheduleForm />
          </HRDRoute>
        } />
        <Route path="employees" element={
          <HRDRoute>
            <EmployeesPage />
          </HRDRoute>
        } />
        <Route path="contracts" element={<ContractsPage />} />
        <Route path="contracts/types" element={
          <HRDRoute>
            <ContractTypesPage />
          </HRDRoute>
        } />
        <Route path="contracts/new" element={
          <HRDRoute>
            <ContractFormPage />
          </HRDRoute>
        } />
        <Route path="contracts/:id" element={<ContractDetailPage />} />
        <Route path="contracts/:id/edit" element={
          <HRDRoute>
            <ContractFormPage />
          </HRDRoute>
        } />
        <Route path="settings" element={
          <AdminRoute>
            <SettingsPage />
          </AdminRoute>
        } />
        <Route path="settings/system-notification-test" element={
          <AdminRoute>
            <SystemNotificationTestPage />
          </AdminRoute>
        } />
        <Route path="ppm" element={<PPMMeetingsPage />} />
        <Route path="ppm/create" element={<PPMCreateMeetingPage />} />
        <Route path="ppm/:meetingId" element={<PPMMeetingRoomPage />} />
        <Route path="ppm/:meetingId/po/:poId" element={<PPMPoDetailPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
