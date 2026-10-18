import { Navigate, Route, Routes } from 'react-router-dom';

import { JoinPage, RequireAuth } from './auth';
import Layout from './components/Layout';
import { SecurityPage, SystemHealthPage } from './pages/system-health';
import {
  AnnouncementsPage,
  AuditPage,
  BookingsPage,
  InvitationsPage,
  MembersPage,
  OrganizationsPage,
  OverviewPage,
  ReportsPage,
  RidesPage,
} from './pages/console';

function RootRedirect() {
  return <Navigate to="/admin" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/join" element={<JoinPage />} />
      <Route
        path="*"
        element={
          <RequireAuth>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/admin" element={<Layout mode="platform" />}>
                <Route index element={<OverviewPage />} />
                <Route path="organizations" element={<OrganizationsPage />} />
                <Route path="users" element={<MembersPage />} />
                <Route path="invitations" element={<InvitationsPage />} />
                <Route path="rides" element={<RidesPage />} />
                <Route path="bookings" element={<BookingsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="announcements" element={<AnnouncementsPage />} />
                <Route path="health" element={<SystemHealthPage />} />
                <Route path="security" element={<SecurityPage />} />
                <Route path="audit" element={<AuditPage />} />
              </Route>
              <Route path="/org/:orgId" element={<Layout mode="organization" />}>
                <Route index element={<OverviewPage />} />
                <Route path="users" element={<MembersPage />} />
                <Route path="invitations" element={<InvitationsPage />} />
                <Route path="rides" element={<RidesPage />} />
                <Route path="bookings" element={<BookingsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="announcements" element={<AnnouncementsPage />} />
                <Route path="health" element={<SystemHealthPage />} />
                <Route path="security" element={<SecurityPage />} />
              </Route>
              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
