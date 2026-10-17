import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import { ToastProvider } from './components/ui';
import { RequireAuth, useAdmin } from './auth';
import * as P from './pages/pages';

function OrgHome() {
  const admin = useAdmin();
  const target = admin?.organizationId ? `users/${admin.organizationId}` : 'users';
  return <Navigate to={target} replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <RequireAuth>
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />

        {/* Super Admin Routes */}
        <Route path="/admin" element={<Layout role="super" />}>
          <Route index element={<P.OrganizationManager />} />
          <Route path="organizations" element={<P.OrganizationManager />} />
          <Route path="organizations/create" element={<P.OrganizationCreatePage />} />
          <Route path="organizations/:id" element={<P.OrganizationManager />} />
          <Route path="users" element={<P.UserManager />} />
          <Route path="rides" element={<P.RideManager />} />
          <Route path="bookings" element={<P.BookingManager />} />
          <Route path="reports" element={<P.ReportManager />} />
          <Route path="analytics" element={<P.AnalyticsPage />} />
          <Route path="settings" element={<P.AdminSettings />} />
        </Route>

        <Route path="/organizations/create" element={<Layout role="super" />}>
          <Route index element={<P.OrganizationCreatePage />} />
        </Route>

        {/* Organization Admin Routes */}
        <Route path="/org" element={<Layout role="org" />}>
          <Route index element={<OrgHome />} />
          <Route path="users" element={<P.UserManager />} />
          <Route path="users/:orgId" element={<P.UserManager />} />
          <Route path="rides" element={<P.RideManager />} />
          <Route path="rides/:orgId" element={<P.RideManager />} />
          <Route path="bookings" element={<P.BookingManager />} />
          <Route path="bookings/:orgId" element={<P.BookingManager />} />
          <Route path="reports" element={<P.ReportManager />} />
          <Route path="reports/:orgId" element={<P.ReportManager />} />
          <Route path="analytics" element={<P.AnalyticsPage />} />
          <Route path="analytics/:orgId" element={<P.AnalyticsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
      </RequireAuth>
    </ToastProvider>
  );
}
