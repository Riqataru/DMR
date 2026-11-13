import { Navigate, Route, BrowserRouter, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { RequireStaff } from './auth/guards';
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

/** Root: staff land on the dashboard, everyone else on the public DMR form. */
function HomeRoute() {
  const { isStaff, ready } = useAuth();
  if (!ready) return null;
  return isStaff ? <DashboardPage /> : <Navigate to="/portal" replace />;
}

/** Unknown URLs: guests to the DMR form, staff to their dashboard. */
function CatchAll() {
  const { isStaff, ready } = useAuth();
  if (!ready) return null;
  return <Navigate to={isStaff ? '/' : '/portal'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<Layout />}>
            {/* Public: the "Filled By User" part of MIS-FORM-006 */}
            <Route path="/portal" element={<PortalPage />} />
            {/* Legacy alias from the pre-split form */}
            <Route path="/dmr/new" element={<Navigate to="/portal" replace />} />
            <Route path="/" element={<HomeRoute />} />
            {/* Locked: register, progress and administration */}
            <Route path="/assets/:id/edit" element={<RequireStaff misOnly><DmrFormPage /></RequireStaff>} />
            <Route path="/assets/:id" element={<RequireStaff><AssetProfilePage /></RequireStaff>} />
            <Route path="/ham" element={<RequireStaff><HamOverviewPage /></RequireStaff>} />
            <Route path="/procurement" element={<RequireStaff><ProcurementPage /></RequireStaff>} />
            <Route path="/labels" element={<RequireStaff><LabelsPage /></RequireStaff>} />
            <Route path="/labels/settings" element={<RequireStaff adminOnly><LabelSettingsPage /></RequireStaff>} />
            <Route path="/history" element={<RequireStaff misOnly><HistoryPage /></RequireStaff>} />
            <Route path="/import" element={<RequireStaff adminOnly><ImportExportPage /></RequireStaff>} />
            <Route path="/users" element={<RequireStaff adminOnly><UsersPage /></RequireStaff>} />
            <Route path="/settings" element={<RequireStaff adminOnly><SettingsPage /></RequireStaff>} />
            <Route path="*" element={<CatchAll />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
