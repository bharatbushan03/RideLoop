import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { AdminAuditLogSection } from '@/features/admin/sections/AdminAuditLogSection';
import { AdminAnalyticsSection } from '@/features/admin/sections/AdminAnalyticsSection';
import { AdminInvitationsSection } from '@/features/admin/sections/AdminInvitationsSection';
import { AdminMetricsSection } from '@/features/admin/sections/AdminMetricsSection';
import { AdminOrganizationsSection } from '@/features/admin/sections/AdminOrganizationsSection';
import { AdminRatingReviewsSection } from '@/features/admin/sections/AdminRatingReviewsSection';
import { AdminPilotSection } from '@/features/admin/sections/AdminPilotSection';
import { AdminReportsSection } from '@/features/admin/sections/AdminReportsSection';
import { AdminRideRequestsSection } from '@/features/admin/sections/AdminRideRequestsSection';
import { AdminRidesSection } from '@/features/admin/sections/AdminRidesSection';
import { AdminSafetyEventsSection } from '@/features/admin/sections/AdminSafetyEventsSection';
import { AdminUsersSection } from '@/features/admin/sections/AdminUsersSection';
import { AdminVerificationsSection } from '@/features/admin/sections/AdminVerificationsSection';
import { ADMIN_SECTIONS, adminRoleLabel, type AdminRole, type AdminSection } from '@/types/admin';

type AdminDashboardPanelProps = {
  role: AdminRole;
};

/** Sections only admins may see/act on (backend enforces regardless). */
const ADMIN_ONLY_SECTIONS: AdminSection[] = [
  'verifications',
  'invitations',
  'metrics',
  'analytics',
];

export function AdminDashboardPanel({ role }: AdminDashboardPanelProps) {
  const isAdmin = role === 'admin';
  const sections = ADMIN_SECTIONS.filter((s) => isAdmin || !ADMIN_ONLY_SECTIONS.includes(s.key));
  const [section, setSection] = useState<AdminSection>(sections[0]?.key ?? 'users');

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Admin dashboard
        </Text>
        <Badge label={adminRoleLabel(role)} tone={isAdmin ? 'accent' : 'warning'} />
      </View>

      <View style={styles.nav}>
        {isAdmin ? (
          <Button
            label="Organizations"
            variant={section === 'organizations' ? 'primary' : 'ghost'}
            size="sm"
            onPress={() => setSection('organizations')}
          />
        ) : null}
        {sections.map((s) => (
          <Button
            key={s.key}
            label={s.label}
            variant={section === s.key ? 'primary' : 'ghost'}
            size="sm"
            onPress={() => setSection(s.key)}
          />
        ))}
      </View>

      <Text style={styles.note}>
        Staff actions are authorized server-side — the interface only mirrors the role granted in
        the database.
      </Text>

      {section === 'users' ? <AdminUsersSection isAdmin={isAdmin} /> : null}
      {section === 'organizations' && isAdmin ? <AdminOrganizationsSection /> : null}
      {section === 'invitations' && isAdmin ? <AdminInvitationsSection /> : null}
      {section === 'metrics' && isAdmin ? <AdminMetricsSection /> : null}
      {section === 'analytics' && isAdmin ? <AdminAnalyticsSection /> : null}
      {section === 'verifications' && isAdmin ? <AdminVerificationsSection /> : null}
      {section === 'rides' ? <AdminRidesSection isAdmin={isAdmin} /> : null}
      {section === 'rideRequests' ? <AdminRideRequestsSection /> : null}
      {section === 'reports' ? <AdminReportsSection /> : null}
      {section === 'ratingReviews' ? <AdminRatingReviewsSection /> : null}
      {section === 'safetyEvents' ? <AdminSafetyEventsSection /> : null}
      {section === 'auditLog' ? <AdminAuditLogSection /> : null}
      {section === 'pilot' ? <AdminPilotSection isAdmin={isAdmin} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    flexShrink: 1,
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  nav: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  note: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
});
