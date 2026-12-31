import { Navigate, Route, BrowserRouter, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { RequireAccount, RequireStaff } from './auth/guards';
import AccidentPage from './pages/AccidentPage';
import AdUsersPage from './pages/AdUsersPage';
import MyRequestsPage from './pages/MyRequestsPage';
import ReportsPage from './pages/ReportsPage';
import ServicesPage from './pages/ServicesPage';
import Layout from './components/Layout';
import AssetProfilePage from './pages/AssetProfilePage';
import DashboardPage from './pages/DashboardPage';
import DmrFormPage from './pages/DmrFormPage';
import HamOverviewPage from './pages/HamOverviewPage';
import HistoryPage from './pages/HistoryPage';
import ImportExportPage from './pages/ImportExportPage';
import LabelSettingsPage from './pages/LabelSettingsPage';
import LabelsPage from './pages/LabelsPage';
import LoginPage from './pages/LoginPage';
import PortalPage from './pages/PortalPage';
import ProcurementPage from './pages/ProcurementPage';
import SettingsPage from './pages/SettingsPage';
import UsersPage from './pages/UsersPage';

/** Role landing: admin → dashboard, engineer → service queue, procurement →
 *  its ledger, user/guest → the request portal. */
function HomeRoute() {
  const { isStaff, isAdmin, isMis, isProcurement, ready } = useAuth();
  if (!ready) return null;
  if (isAdmin) return <DashboardPage />;
  if (isMis) return <Navigate to="/services" replace />;
  if (isProcurement) return <Navigate to="/procurement" replace />;
  if (isStaff) return <DashboardPage />;
  return <Navigate to="/portal" replace />;
}

/** Unknown URLs: each role lands on its own home. */
function CatchAll() {
  const { isAdmin, isMis, isProcurement, ready } = useAuth();
  if (!ready) return null;
  return <Navigate to={isAdmin ? '/' : isMis ? '/services' : isProcurement ? '/procurement' : '/portal'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<Layout />}>
            {/* Public: the "Filled By User" part of MIS-FORM-006 + Wi-Fi / Share Folder */}
            <Route path="/portal" element={<PortalPage />} />
            <Route path="/my-requests" element={<RequireAccount><MyRequestsPage /></RequireAccount>} />
            {/* Legacy alias from the pre-split form */}
            <Route path="/dmr/new" element={<Navigate to="/portal" replace />} />
            <Route path="/" element={<HomeRoute />} />
            {/* Locked: register, progress and administration */}
            <Route path="/assets/:id/edit" element={<RequireStaff adminOnly><DmrFormPage /></RequireStaff>} />
            <Route path="/assets/:id" element={<RequireStaff adminOnly><AssetProfilePage /></RequireStaff>} />
            <Route path="/ham" element={<RequireStaff adminOnly><HamOverviewPage /></RequireStaff>} />
            <Route path="/procurement" element={<RequireStaff procOnly><ProcurementPage /></RequireStaff>} />
            <Route path="/labels" element={<RequireStaff adminOnly><LabelsPage /></RequireStaff>} />
            <Route path="/labels/settings" element={<RequireStaff adminOnly><LabelSettingsPage /></RequireStaff>} />
            <Route path="/services" element={<RequireStaff misOnly><ServicesPage /></RequireStaff>} />
            <Route path="/reports" element={<RequireStaff misOnly><ReportsPage /></RequireStaff>} />
            <Route path="/history" element={<RequireStaff misOnly><HistoryPage /></RequireStaff>} />
            <Route path="/accident" element={<RequireStaff adminOnly><AccidentPage /></RequireStaff>} />
            <Route path="/import" element={<RequireStaff adminOnly><ImportExportPage /></RequireStaff>} />
            <Route path="/users" element={<RequireStaff adminOnly><UsersPage /></RequireStaff>} />
            <Route path="/ad-users" element={<RequireStaff adminOnly><AdUsersPage /></RequireStaff>} />
            <Route path="/settings" element={<RequireStaff adminOnly><SettingsPage /></RequireStaff>} />
            <Route path="*" element={<CatchAll />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
