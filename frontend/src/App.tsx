import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import { JoinPage, RequireAuth, SignInPage } from './auth';
import { OrgAdminRegisterPage } from './pages/org-admin-register';
import Layout from './components/Layout';
import { performanceEvent } from './lib/performance';

const OverviewPage = lazy(async () => ({
  default: (await import('./pages/console')).OverviewPage,
}));
const ProfilePage = lazy(async () => ({
  default: (await import('./pages/console')).ProfilePage,
}));
const OrganizationsPage = lazy(async () => ({
  default: (await import('./pages/console')).OrganizationsPage,
}));
const MembersPage = lazy(async () => ({
  default: (await import('./pages/console')).MembersPage,
}));
const InvitationsPage = lazy(async () => ({
  default: (await import('./pages/console')).InvitationsPage,
}));
const RidesPage = lazy(async () => ({
  default: (await import('./pages/console')).RidesPage,
}));
const BookingsPage = lazy(async () => ({
  default: (await import('./pages/console')).BookingsPage,
}));
const ReportsPage = lazy(async () => ({
  default: (await import('./pages/console')).ReportsPage,
}));
const PotholesPage = lazy(async () => ({
  default: (await import('./pages/console')).PotholesPage,
}));
const VerificationsPage = lazy(async () => ({
  default: (await import('./pages/verifications')).VerificationsPage,
}));
const AnnouncementsPage = lazy(async () => ({
  default: (await import('./pages/console')).AnnouncementsPage,
}));
const AuditPage = lazy(async () => ({
  default: (await import('./pages/console')).AuditPage,
}));
const SystemHealthPage = lazy(async () => ({
  default: (await import('./pages/system-health')).SystemHealthPage,
}));
const SecurityPage = lazy(async () => ({
  default: (await import('./pages/system-health')).SecurityPage,
}));
const LeaderboardPage = lazy(async () => ({
  default: (await import('./pages/leaderboard')).LeaderboardPage,
}));

function RootRedirect() {
  return <Navigate to="/admin" replace />;
}

export default function App() {
  useEffect(() => {
    performanceEvent('admin.app.ready');
  }, []);

  return (
    <Routes>
      <Route path="/join" element={<JoinPage />} />
      <Route path="/organization/register" element={<OrgAdminRegisterPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/login" element={<SignInPage />} />
      <Route path="/admin/sign-in" element={<SignInPage audience="platform" />} />
      <Route path="/organization/sign-in" element={<SignInPage audience="organization" />} />
      <Route
        path="*"
        element={
          <RequireAuth>
            <Suspense
              fallback={<div className="p-6 text-sm text-slate-500">Loading admin console…</div>}
            >
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route path="/admin" element={<Layout mode="platform" />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="organizations" element={<OrganizationsPage />} />
                  <Route path="users" element={<MembersPage />} />
                  <Route path="invitations" element={<InvitationsPage />} />
                  <Route path="rides" element={<RidesPage />} />
                  <Route path="leaderboard" element={<LeaderboardPage />} />
                  <Route path="bookings" element={<BookingsPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="potholes" element={<PotholesPage />} />
                  <Route path="verifications" element={<VerificationsPage />} />
                  <Route path="announcements" element={<AnnouncementsPage />} />
                  <Route path="health" element={<SystemHealthPage />} />
                  <Route path="security" element={<SecurityPage />} />
                  <Route path="audit" element={<AuditPage />} />
                </Route>
                <Route path="/org/:orgId" element={<Layout mode="organization" />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="users" element={<MembersPage />} />
                  <Route path="invitations" element={<InvitationsPage />} />
                  <Route path="rides" element={<RidesPage />} />
                  <Route path="leaderboard" element={<LeaderboardPage />} />
                  <Route path="bookings" element={<BookingsPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="potholes" element={<PotholesPage />} />
                  <Route path="verifications" element={<VerificationsPage />} />
                  <Route path="announcements" element={<AnnouncementsPage />} />
                  <Route path="health" element={<SystemHealthPage />} />
                  <Route path="security" element={<SecurityPage />} />
                </Route>
                <Route path="*" element={<RootRedirect />} />
              </Routes>
            </Suspense>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
