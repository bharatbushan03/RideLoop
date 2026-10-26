import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import {
  createOrganization,
  updateOrganization,
  useOrganizations,
  type Organization,
} from '../services/organization';
import { createProfile, useProfiles, type Profile } from '../services/profiles';
import { useRides, type Ride } from '../services/rides';
import { useBookings, type Booking } from '../services/bookings';
import { useReports, type Report } from '../services/reports';
import { useAnalytics, type SeriesData, type OrgBar } from '../services/analytics';
import { useAdmins, type Admin } from '../services/admins';
import { Modal } from '../components/ui';
import { staffRows } from '../lib/staff';
import { supabase } from '../lib/supabase';

const PageContainer = styled.div`
  padding: 20px;
  max-width: 1400px;
  margin: 0 auto;
`;

const Header = styled.header`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
`;

const HeaderH1 = styled.h1`
  margin: 0;
`;

const HeaderH2 = styled.h2`
  margin: 10px 0 0 0;
  font-size: 14px;
  color: #fff;
`;

const Button = styled.button`
  padding: 10px 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  transition:
    transform 0.2s,
    box-shadow 0.2s;
  text-decoration: none;
  display: inline-block;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 20px;
`;

const Card = styled.div`
  background: rgba(45, 55, 72, 0.5);
  backdrop-filter: blur(10px);
  border-radius: 16px;
  padding: 24px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: transform 0.3s ease;
  cursor: pointer;

  &:hover {
    transform: translateY(-5px);
  }
`;

const CardTitle = styled.h3`
  margin: 0 0 10px 0;
  font-size: 18px;
`;

const CardNumber = styled.p`
  margin: 0 0 15px 0;
  font-size: 28px;
  font-weight: bold;
`;

const StatusBadge = styled.span<{ active?: boolean }>`
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  background: ${(props) => (props.active ? 'rgba(34, 197, 94, 0.2)' : 'rgba(234, 179, 8, 0.2)')};
  color: ${(props) => (props.active ? '#22c55e' : '#eab308')};
`;

const StatCard = styled(Card)`
  display: flex;
  flex-direction: column;
  justify-content: space-between;
`;

const StatLabel = styled.p`
  color: #94a3b8;
  font-size: 14px;
  margin-bottom: 10px;
`;

const StatValue = styled.p`
  font-size: 24px;
  font-weight: bold;
  margin-bottom: 5px;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  margin-top: 10px;
`;

const TableHeader = styled.th`
  text-align: left;
  padding: 12px 16px;
  color: #fff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  text-transform: uppercase;
  font-size: 12px;
  letter-spacing: 0.5px;
`;

const TableData = styled.td`
  padding: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  vertical-align: middle;
`;

const TableRow = styled.tr`
  &:hover {
    background: rgba(255, 255, 255, 0.02);
  }
`;

const StatusBadgeNormal = styled.span<{ active: boolean }>`
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  background: ${(props) => (props.active ? 'rgba(34, 197, 94, 0.2)' : 'rgba(234, 179, 8, 0.2)')};
  color: ${(props) => (props.active ? '#22c55e' : '#eab308')};
`;

const ItemRow = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
`;

const ItemName = styled.span`
  color: #fff;
  font-size: 14px;
`;

const ItemValue = styled.span`
  color: #94a3b8;
  font-size: 14px;
`;

const ActionButtons = styled.div`
  display: inline-flex;
  gap: 10px;
`;

const NavButton = styled.button`
  padding: 6px 16px;
  background: rgba(102, 126, 234, 0.2);
  color: #667eea;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
  transition: background 0.2s;
  text-decoration: none;

  &:hover {
    background: rgba(102, 126, 234, 0.4);
  }
`;

const ChartContainer = styled.div`
  background: rgba(45, 55, 72, 0.5);
  backdrop-filter: blur(10px);
  border-radius: 16px;
  padding: 24px;
  margin-top: 20px;
  border: 1px solid rgba(255, 255, 255, 0.1);
`;

type PageField = 'Organization Admin' | 'Super Admin' | 'Mobile App';

interface PageFieldMetadata {
  path: string;
  label: string;
  description: string;
  page: PageRowRenderer;
  icon: string;
  color: string;
}

type PageRowRenderer = (any) => JSX.Element;

interface PageFieldComponentProps {
  path: string;
  label: string;
  description: string;
  page: PageRowRenderer;
  icon: string;
  color: string;
}

const OrganizationManagement: React.FC<PageFieldComponentProps> = ({
  path,
  label,
  description,
  page,
  icon,
  color,
}) => {
  return <div style={{ padding: 20, textAlign: 'center' }}>{page('Organization')}</div>;
};

const UsersManagement: React.FC<PageFieldComponentProps> = ({
  path,
  label,
  description,
  page,
  icon,
  color,
}) => {
  return <div style={{ padding: 20, textAlign: 'center' }}>{page('Users')}</div>;
};

const RidesManagement: React.FC<PageFieldComponentProps> = ({
  path,
  label,
  description,
  page,
  icon,
  color,
}) => {
  return <div style={{ padding: 20, textAlign: 'center' }}>{page('Rides')}</div>;
};

const BookingsManagement: React.FC<PageFieldComponentProps> = ({
  path,
  label,
  description,
  page,
  icon,
  color,
}) => {
  return <div style={{ padding: 20, textAlign: 'center' }}>{page('Bookings')}</div>;
};

const ReportsManagement: React.FC<PageFieldComponentProps> = ({
  path,
  label,
  description,
  page,
  icon,
  color,
}) => {
  return <div style={{ padding: 20, textAlign: 'center' }}>{page('Reports')}</div>;
};

const AnalyticsPage: React.FC = () => {
  const [currentRange, setCurrentRange] = useState<'7' | '30'>('7');
  const { org, orgId } = useParams();
  const [searchParams] = useSearchParams();
  const scopedOrg = orgId || org || searchParams.get('org') || undefined;
  const { series, orgBars, loading } = useAnalytics(scopedOrg);

  if (loading) return <div>Loading analytics...</div>;

  return (
    <PageContainer>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
        }}
      >
        <h1>Organization Analytics</h1>
        <div>
          <button style={{ padding: '8px 16px', marginRight: '8px' }}>7 Days</button>
          <button
            style={{ padding: '8px 16px', background: 'rgba(102, 126, 234, 0.3)' }}
            onClick={() => setCurrentRange('30')}
          >
            30 Days
          </button>
        </div>
      </div>

      <Grid style={{ marginBottom: '30px' }}>
        {orgBars.map((bar) => (
          <StatCard key={bar.name} style={{ cursor: 'default' }}>
            <h3>{bar.name}</h3>
            <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '10px' }}>
              Performance Metrics
            </p>
            <StatValue>{bar.rides} Rides</StatValue>
            <StatValue>{bar.bookings} Bookings</StatValue>
          </StatCard>
        ))}
      </Grid>

      {series.length > 0 ? (
        <ChartContainer>
          <h2>Activity Dashboard</h2>
          <div style={{ width: '100%', height: 350 }}>
            <ResponsiveContainer>
              <LineChart data={series}>
                <XAxis dataKey="d" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#334155',
                    borderColor: '#475569',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="rides"
                  stroke="#22c55e"
                  strokeWidth={2}
                  name="Rides"
                />
                <Line
                  type="monotone"
                  dataKey="bookings"
                  stroke="#764ba2"
                  strokeWidth={2}
                  name="Bookings"
                />
                <Line
                  type="monotone"
                  dataKey="completed"
                  stroke="#667eea"
                  strokeWidth={2}
                  name="Completed"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartContainer>
      ) : (
        <div style={{ textAlign: 'center', padding: '40px' }}>No data available</div>
      )}
    </PageContainer>
  );
};

const Profile: React.FC<Profile & { onEdit?: () => void; onDelete?: () => void }> = ({
  id,
  name,
  email,
  phone,
  role,
  status,
  onEdit,
  onDelete,
}) => (
  <TableRow>
    <TableData>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: 'radial-gradient(circle at 30% 30%, #667eea, #764ba2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '14px',
            fontWeight: 'bold',
            color: 'white',
          }}
        >
          {name.charAt(0).toUpperCase()}
        </div>
        <div>
          <div style={{ color: '#fff' }}>{name}</div>
          <div style={{ fontSize: '12px', color: '#94a3b8' }}>{email}</div>
        </div>
      </div>
    </TableData>
    <TableData>{role}</TableData>
    <TableData>{phone}</TableData>
    <TableData>
      <StatusBadgeNormal active={status === 'Active'}>{status}</StatusBadgeNormal>
    </TableData>
    <TableData>
      {onEdit && <NavButton onClick={onEdit}>View details</NavButton>}
      {onDelete && (
        <NavButton onClick={onDelete} style={{ marginLeft: '8px' }}>
          Delete
        </NavButton>
      )}
    </TableData>
  </TableRow>
);

const Ride: React.FC<Ride> = ({
  id,
  driver,
  org,
  start,
  dest,
  date,
  time,
  seats,
  booked,
  status,
}) => (
  <TableRow>
    <TableData>
      <div style={{ color: '#fff' }}>{driver}</div>
      <div style={{ fontSize: '12px', color: '#94a3b8' }}>{org}</div>
    </TableData>
    <TableData>
      <div style={{ color: '#fff' }}>{start}</div>
      <div style={{ fontSize: '12px', color: '#94a3b8' }}>→</div>
      <div style={{ color: '#fff' }}>{dest}</div>
    </TableData>
    <TableData>
      {date} {time}
    </TableData>
    <TableData>
      {seats} available • {booked} booked
    </TableData>
    <TableData>
      <StatusBadgeNormal active={status === 'Active'}>{status}</StatusBadgeNormal>
    </TableData>
  </TableRow>
);

const Booking: React.FC<Booking> = ({
  id,
  passenger,
  ride,
  org,
  driver,
  date,
  seats,
  status,
  created,
}) => (
  <TableRow>
    <TableData>
      <div style={{ color: '#fff' }}>{passenger}</div>
    </TableData>
    <TableData>
      <div style={{ color: '#fff' }}>{ride}</div>
    </TableData>
    <TableData>
      <div style={{ color: '#fff' }}>{driver}</div>
    </TableData>
    <TableData>{date}</TableData>
    <TableData>{seats} seat(s)</TableData>
    <TableData>
      <StatusBadgeNormal
        active={['accepted', 'confirmed', 'completed'].includes(status.toLowerCase())}
      >
        {status}
      </StatusBadgeNormal>
    </TableData>
    <TableData>{new Date(created).toLocaleString()}</TableData>
  </TableRow>
);

const Report: React.FC<Report> = ({
  id,
  reporter,
  target,
  type,
  priority,
  status,
  created,
  assignedTo,
  org,
  description,
}) => (
  <TableRow>
    <TableData>
      <div style={{ color: '#fff' }}>{reporter}</div>
      <div style={{ fontSize: '12px', color: '#94a3b8' }}>#{id}</div>
    </TableData>
    <TableData style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      {target}
    </TableData>
    <TableData>{type}</TableData>
    <TableData>
      <span
        style={{
          padding: '4px 8px',
          borderRadius: '6px',
          fontSize: '11px',
          border: '1px solid #eab308',
          color: '#eab308',
        }}
      >
        {priority}
      </span>
    </TableData>
    <TableData>
      <StatusBadgeNormal active={status === 'New'}>{status}</StatusBadgeNormal>
    </TableData>
    <TableData>{new Date(created).toLocaleDateString()}</TableData>
  </TableRow>
);

const AdminRow: React.FC<Admin> = ({ id, name, email, org, role, status, lastLogin, created }) => (
  <TableRow>
    <TableData>
      <div style={{ color: '#fff' }}>{name}</div>
      <div style={{ fontSize: '12px', color: '#94a3b8' }}>{email}</div>
    </TableData>
    <TableData>{org}</TableData>
    <TableData>{role}</TableData>
    <TableData>
      <StatusBadgeNormal active={status === 'Active'}>{status}</StatusBadgeNormal>
    </TableData>
    <TableData>{lastLogin}</TableData>
    <TableData>{new Date(created).toLocaleDateString()}</TableData>
  </TableRow>
);

const SidebarNav: React.FC<{
  selected:
    | 'organizations'
    | 'users'
    | 'rides'
    | 'bookings'
    | 'reports'
    | 'analytics'
    | 'settings'
    | 'profile'
    | 'logout';
}> = ({ selected }) => (
  <div style={{ width: '250px', padding: '20px' }}>
    <Link to="/admin" style={{ textDecoration: 'none', display: 'block', marginBottom: '25px' }}>
      <h1 style={{ margin: 0, color: '#fff', fontSize: '24px', fontFamily: 'inherit' }}>
        GreenCommute
      </h1>
      <h2 style={{ margin: 0, color: '#fff' }}>Platform Admin</h2>
    </Link>
    <nav style={{ display: 'flex', flexDirection: 'column' }}>
      {['organizations', 'users', 'rides', 'bookings', 'reports', 'analytics', 'settings'].map(
        (item) => (
          <Link
            to={`/admin/${item}`}
            key={item}
            style={{
              padding: '12px 16px',
              color: '#94a3b8',
              textDecoration: 'none',
              display: 'block',
              borderRadius: '8px',
              marginBottom: '5px',
              transition: 'all 0.2s',
              borderLeft: item === selected ? '3px solid #667eea' : '3px solid transparent',
            }}
          >
            {item.charAt(0).toUpperCase() + item.slice(1)}
          </Link>
        ),
      )}
    </nav>
  </div>
);

const AdminSettings: React.FC = () => {
  const { org } = useParams();
  const [settings, setSettings] = useState({
    maintenanceMode: false,
    maxRideAge: 10,
    requireLicense: true,
    requireInsurance: true,
  });
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.rpc('get_pilot_config_bools'),
      staffRows<Record<string, unknown>>('admin_list_audit_logs'),
    ])
      .then(([flags, logs]) => {
        if (cancelled) return;
        const value = (key: string, fallback: boolean) => {
          const row = (flags.data ?? []).find((item: { key: string }) => item.key === key);
          return row ? Boolean(row.value) : fallback;
        };
        setSettings({
          maintenanceMode: false,
          maxRideAge: 10,
          requireLicense: value('REQUIRE_DRIVER_VERIFICATION', true),
          requireInsurance: value('REQUIRE_INSURANCE_VERIFICATION', false),
        });
        setAuditLogs(
          logs.map((log) => ({
            id: log.log_id,
            created_at: log.created_at,
            action: log.action,
            status: 'Success',
            actor: { full_name: log.actor_name },
          })),
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [org]);

  if (loading) return <div>Loading settings...</div>;

  return (
    <PageContainer>
      <h1>{org ? 'Organization Settings' : 'Platform Settings'}</h1>

      <Grid style={{ marginTop: '20px' }}>
        <Card>
          <StatLabel>Maintenance Mode</StatLabel>
          <StatValue>
            <input
              type="checkbox"
              checked={settings.maintenanceMode}
              onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
            />
          </StatValue>
        </Card>

        <Card>
          <StatLabel>Max Ride Duration (hrs)</StatLabel>
          <StatValue>{settings.maxRideAge}</StatValue>
        </Card>

        <Card>
          <StatLabel>Require Driver License</StatLabel>
          <StatValue>{settings.requireLicense ? 'Yes' : 'No'}</StatValue>
        </Card>

        <Card>
          <StatLabel>Require Insurance</StatLabel>
          <StatValue>{settings.requireInsurance ? 'Yes' : 'No'}</StatValue>
        </Card>
      </Grid>

      <h2>Audit Logs</h2>
      <Table>
        <thead>
          <tr>
            <TableHeader>Timestamp</TableHeader>
            <TableHeader>Actor</TableHeader>
            <TableHeader>Action</TableHeader>
            <TableHeader>Status</TableHeader>
          </tr>
        </thead>
        <tbody>
          {auditLogs.map((log) => (
            <TableRow key={log.id}>
              <TableData>{new Date(log.created_at).toLocaleString()}</TableData>
              <TableData>{log.actor?.full_name || log.actor_id}</TableData>
              <TableData>{log.action}</TableData>
              <TableData>
                <StatusBadgeNormal active={log.status === 'Success'}>
                  {log.status}
                </StatusBadgeNormal>
              </TableData>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </PageContainer>
  );
};

const OrganizationCreatePage: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', location: '', latitude: '', longitude: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const setField = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async () => {
    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);
    if (
      !form.name.trim() ||
      !form.location.trim() ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      setError('Name, location, latitude, and longitude are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const organization = await createOrganization({ ...form, latitude, longitude });
      navigate(`/admin/organizations/${encodeURIComponent(organization.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create organization.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer>
      <Header>
        <div>
          <h1>Create organization</h1>
          <h2>Configure the fixed ride hub for this organization</h2>
        </div>
        <Button onClick={() => navigate('/admin/organizations')}>Back to organizations</Button>
      </Header>
      <StatCard style={{ maxWidth: 640, gap: 14 }}>
        <input
          aria-label="Organization name"
          placeholder="Organization name"
          value={form.name}
          onChange={(event) => setField('name', event.target.value)}
        />
        <input
          aria-label="Organization hub or location"
          placeholder="Organization hub / location"
          value={form.location}
          onChange={(event) => setField('location', event.target.value)}
        />
        <Button
          type="button"
          onClick={() => {
            if (!navigator.geolocation) {
              setError('This browser does not support location selection.');
              return;
            }
            navigator.geolocation.getCurrentPosition(
              ({ coords }) => {
                setField('latitude', String(coords.latitude));
                setField('longitude', String(coords.longitude));
              },
              () => setError('Could not read your location. Enter coordinates manually.'),
            );
          }}
        >
          Use my current map location
        </Button>
        <input
          aria-label="Latitude"
          placeholder="Latitude (e.g. 32.7273)"
          type="number"
          step="any"
          value={form.latitude}
          onChange={(event) => setField('latitude', event.target.value)}
        />
        <input
          aria-label="Longitude"
          placeholder="Longitude (e.g. 74.8570)"
          type="number"
          step="any"
          value={form.longitude}
          onChange={(event) => setField('longitude', event.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        <Button disabled={saving} onClick={() => void submit()}>
          {saving ? 'Creating…' : 'Create organization'}
        </Button>
      </StatCard>
    </PageContainer>
  );
};

const OrganizationManager: React.FC = () => {
  const { org, id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { organizations, loading, error } = useOrganizations();
  const [showAddModal, setShowAddModal] = useState(searchParams.get('create') === '1');
  const [newOrganization, setNewOrganization] = useState({
    name: '',
    location: '',
    latitude: '',
    longitude: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  if (loading) return <div>Loading organizations...</div>;
  if (error) {
    return (
      <PageContainer>
        <HeaderH1>Organizations</HeaderH1>
        <p role="alert">{error}</p>
      </PageContainer>
    );
  }

  const selectedOrganization = id ? organizations.find((item) => item.id === id) : undefined;
  if (id && !selectedOrganization) {
    return (
      <PageContainer>
        <HeaderH1>Organization not found</HeaderH1>
        <Button onClick={() => navigate('/admin/organizations')}>Back to organizations</Button>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <Header>
        <div>
          <h1>{selectedOrganization ? selectedOrganization.name : 'Organizations'}</h1>
          {org ? <h2>{org}</h2> : <h2>Master Platform</h2>}
        </div>
        <Button onClick={() => setShowAddModal(true)}>+ New Organization</Button>
      </Header>

      {selectedOrganization ? (
        <Grid>
          <StatCard>
            <StatLabel>Organization status</StatLabel>
            <StatValue>
              <StatusBadgeNormal active={selectedOrganization.status === 'Active'}>
                {selectedOrganization.status}
              </StatusBadgeNormal>
            </StatValue>
            <ItemRow>
              <ItemName>Location</ItemName>
              <ItemValue>{selectedOrganization.location}</ItemValue>
            </ItemRow>
            <ItemRow>
              <ItemName>Users</ItemName>
              <ItemValue>{selectedOrganization.users}</ItemValue>
            </ItemRow>
            <ItemRow>
              <ItemName>Admins</ItemName>
              <ItemValue>{selectedOrganization.admins}</ItemValue>
            </ItemRow>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[
                ['Users', 'users'],
                ['Rides', 'rides'],
                ['Bookings', 'bookings'],
                ['Reports', 'reports'],
                ['Analytics', 'analytics'],
              ].map(([label, path]) => (
                <Button
                  key={path}
                  onClick={() =>
                    navigate(`/admin/${path}?org=${encodeURIComponent(selectedOrganization.id)}`)
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
            <Button
              onClick={async () => {
                const nextStatus =
                  selectedOrganization.status === 'Active' ? 'Suspended' : 'Active';
                setSaving(true);
                try {
                  await updateOrganization(selectedOrganization.id, nextStatus);
                  window.location.reload();
                } catch (err) {
                  setSaveError(
                    err instanceof Error ? err.message : 'Could not update organization.',
                  );
                } finally {
                  setSaving(false);
                }
              }}
              disabled={saving}
            >
              {saving
                ? 'Saving…'
                : selectedOrganization.status === 'Active'
                  ? 'Suspend organization'
                  : 'Activate organization'}
            </Button>
            {saveError && <p role="alert">{saveError}</p>}
          </StatCard>
        </Grid>
      ) : (
        <Grid>
          {organizations.map((org) => (
            <StatCard
              key={org.id}
              style={{
                background: `radial-gradient(circle at 30% 30%, ${org.status === 'Active' ? '#22c55e' : '#eab308'}22, ${org.status === 'Active' ? '#22c55e' : '#eab308'}11)`,
                cursor: 'pointer',
              }}
              onClick={() => navigate(`/admin/organizations/${encodeURIComponent(org.id)}`)}
            >
              <StatLabel>Organization</StatLabel>
              <StatValue
                style={{
                  background: '#000',
                  padding: '10px 20px',
                  borderRadius: '8px',
                  display: 'inline-block',
                  marginBottom: '15px',
                }}
              >
                {org.name}
              </StatValue>
              <ItemRow>
                <ItemName>Location</ItemName>
                <ItemValue>{org.location}</ItemValue>
              </ItemRow>
              <ItemRow>
                <ItemName>Users</ItemName>
                <ItemValue>{org.users}</ItemValue>
              </ItemRow>
              <ItemRow>
                <ItemName>Active Rides</ItemName>
                <ItemValue>{org.activeRides}</ItemValue>
              </ItemRow>
              <ItemRow>
                <ItemName>Admins</ItemName>
                <ItemValue>{org.admins}</ItemValue>
              </ItemRow>
              <ItemRow>
                <ItemName>Status</ItemName>
                <ItemValue>
                  <StatusBadgeNormal active={org.status === 'Active'}>
                    {org.status}
                  </StatusBadgeNormal>
                </ItemValue>
              </ItemRow>
              <Button
                onClick={(event) => {
                  event.stopPropagation();
                  navigate(`/admin/users?org=${encodeURIComponent(org.id)}`);
                }}
              >
                View organization users
              </Button>
            </StatCard>
          ))}
        </Grid>
      )}
      {showAddModal && (
        <Modal title="Create organization" onClose={() => setShowAddModal(false)}>
          <div style={{ display: 'grid', gap: 12 }}>
            <input
              placeholder="Organization name"
              value={newOrganization.name}
              onChange={(event) =>
                setNewOrganization({ ...newOrganization, name: event.target.value })
              }
            />
            <input
              placeholder="Organization hub / location"
              value={newOrganization.location}
              onChange={(event) =>
                setNewOrganization({ ...newOrganization, location: event.target.value })
              }
            />
            <Button
              type="button"
              onClick={() => {
                if (!navigator.geolocation) {
                  setSaveError('This browser does not support location selection.');
                  return;
                }
                navigator.geolocation.getCurrentPosition(
                  ({ coords }) =>
                    setNewOrganization({
                      ...newOrganization,
                      latitude: String(coords.latitude),
                      longitude: String(coords.longitude),
                    }),
                  () => setSaveError('Could not read your location. Enter coordinates manually.'),
                );
              }}
            >
              Use my current map location
            </Button>
            <input
              placeholder="Latitude (e.g. 32.7273)"
              type="number"
              step="any"
              value={newOrganization.latitude}
              onChange={(event) =>
                setNewOrganization({ ...newOrganization, latitude: event.target.value })
              }
            />
            <input
              placeholder="Longitude (e.g. 74.8570)"
              type="number"
              step="any"
              value={newOrganization.longitude}
              onChange={(event) =>
                setNewOrganization({ ...newOrganization, longitude: event.target.value })
              }
            />
            {saveError && <p role="alert">{saveError}</p>}
            <Button
              disabled={saving}
              onClick={async () => {
                const latitude = Number(newOrganization.latitude);
                const longitude = Number(newOrganization.longitude);
                if (
                  !newOrganization.name.trim() ||
                  !newOrganization.location.trim() ||
                  !Number.isFinite(latitude) ||
                  !Number.isFinite(longitude)
                ) {
                  setSaveError('Name, location, latitude, and longitude are required.');
                  return;
                }
                setSaving(true);
                setSaveError('');
                try {
                  await createOrganization({ ...newOrganization, latitude, longitude });
                  setShowAddModal(false);
                  setNewOrganization({ name: '', location: '', latitude: '', longitude: '' });
                  window.location.reload();
                } catch (err) {
                  setSaveError(
                    err instanceof Error ? err.message : 'Could not create organization.',
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? 'Creating…' : 'Create organization'}
            </Button>
          </div>
        </Modal>
      )}
    </PageContainer>
  );
};

const UserManager: React.FC = () => {
  const { org, orgId } = useParams();
  const [searchParams] = useSearchParams();
  const scopedOrg = orgId || org || searchParams.get('org') || undefined;
  const { profiles, loading, error: loadError } = useProfiles(scopedOrg);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', phone: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submitInvite = async () => {
    if (!scopedOrg || !form.full_name.trim() || !form.email.trim()) {
      setError('Name, email, and organization are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createProfile({ ...form, organization_id: scopedOrg });
      setShowInvite(false);
      setForm({ full_name: '', email: '', phone: '' });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create user.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading users...</div>;

  return (
    <PageContainer>
      <Header>
        <div>
          <h1>Users & Profiles</h1>
          <p style={{ color: '#94a3b8', marginTop: '6px' }}>
            {scopedOrg ? `Organization: ${scopedOrg}` : 'All organizations'}
          </p>
        </div>
        {scopedOrg && <Button onClick={() => setShowInvite(true)}>+ Create User</Button>}
      </Header>
      {loadError && (
        <p role="alert" style={{ color: '#f87171' }}>
          {loadError}
        </p>
      )}

      <Table>
        <thead>
          <tr>
            <TableHeader>User</TableHeader>
            <TableHeader>Role</TableHeader>
            <TableHeader>Contact</TableHeader>
            <TableHeader>Status</TableHeader>
            <TableHeader>Actions</TableHeader>
          </tr>
        </thead>
        <tbody>
          {profiles.map((profile) => (
            <Profile
              key={profile.id}
              id={profile.id}
              name={profile.name || 'Unknown'}
              org={profile.org}
              email={profile.email || 'No email'}
              phone={profile.phone || 'No phone'}
              role={profile.role || 'Student'}
              status={profile.status || 'Active'}
              onEdit={() => setSelected(profile)}
            />
          ))}
        </tbody>
      </Table>
      {!profiles.length && !loadError && <p>No users found for this scope.</p>}
      {selected && (
        <Modal title="User details" onClose={() => setSelected(null)}>
          {Object.entries(selected).map(([key, value]) => (
            <ItemRow key={key}>
              <ItemName>{key.replace('_', ' ')}</ItemName>
              <ItemValue>{String(value || '—')}</ItemValue>
            </ItemRow>
          ))}
        </Modal>
      )}
      {showInvite && (
        <Modal title="Create organization user" onClose={() => setShowInvite(false)}>
          <div style={{ display: 'grid', gap: '12px' }}>
            <input
              placeholder="Full name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
            <input
              placeholder="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <input
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            {error && <div style={{ color: '#f87171' }}>{error}</div>}
            <Button onClick={() => void submitInvite()} disabled={saving}>
              {saving ? 'Creating…' : 'Create user'}
            </Button>
          </div>
        </Modal>
      )}
    </PageContainer>
  );
};

const RideManager: React.FC = () => {
  const { org, orgId } = useParams();
  const [searchParams] = useSearchParams();
  const scopedOrg = orgId || org || searchParams.get('org') || undefined;
  const { rides, loading, error } = useRides(scopedOrg);

  if (loading) return <div>Loading rides...</div>;

  return (
    <PageContainer>
      <Header>
        <h1>Rides Management</h1>
        <Button>+ Create Ride</Button>
      </Header>
      {error && <p role="alert">{error}</p>}
      <Table>
        <thead>
          <tr>
            <TableHeader>Driver</TableHeader>
            <TableHeader>Route</TableHeader>
            <TableHeader>Time</TableHeader>
            <TableHeader>Availability</TableHeader>
            <TableHeader>Status</TableHeader>
          </tr>
        </thead>
        <tbody>
          {rides.map((ride) => (
            <Ride
              key={ride.id}
              id={ride.id}
              driver={ride.driver || 'Unknown'}
              org={ride.org || 'Unknown organization'}
              start={ride.start || 'Unknown'}
              dest={ride.dest || 'Unknown'}
              date={ride.date || 'Today'}
              time={ride.time || '12:00'}
              seats={ride.seats}
              booked={ride.booked}
              status={ride.status || 'Scheduled'}
            />
          ))}
        </tbody>
      </Table>
    </PageContainer>
  );
};

const BookingManager: React.FC = () => {
  const { org, orgId } = useParams();
  const [searchParams] = useSearchParams();
  const scopedOrg = orgId || org || searchParams.get('org') || undefined;
  const { bookings, loading, error } = useBookings(scopedOrg);

  if (loading) return <div>Loading bookings...</div>;

  return (
    <PageContainer>
      <Header>
        <h1>Bookings Management</h1>
        <Button>+ New Booking</Button>
      </Header>
      {error && <p role="alert">{error}</p>}
      <Table>
        <thead>
          <tr>
            <TableHeader>Passenger</TableHeader>
            <TableHeader>Ride</TableHeader>
            <TableHeader>Driver</TableHeader>
            <TableHeader>Date</TableHeader>
            <TableHeader>Seats</TableHeader>
            <TableHeader>Status</TableHeader>
            <TableHeader>Created At</TableHeader>
          </tr>
        </thead>
        <tbody>
          {bookings.map((booking) => (
            <Booking
              key={booking.id}
              id={booking.id}
              passenger={booking.passenger || 'Unknown'}
              ride={booking.ride || 'Unknown'}
              org={booking.org || 'Unknown organization'}
              driver={booking.driver || 'Unknown'}
              date={booking.date || new Date().toISOString()}
              seats={booking.seats}
              status={booking.status || 'Pending'}
              created={booking.created || new Date().toISOString()}
            />
          ))}
        </tbody>
      </Table>
    </PageContainer>
  );
};

const ReportManager: React.FC = () => {
  const { org, orgId } = useParams();
  const [searchParams] = useSearchParams();
  const scopedOrg = orgId || org || searchParams.get('org') || undefined;
  const { reports, loading, error } = useReports(scopedOrg);

  if (loading) return <div>Loading reports...</div>;

  return (
    <PageContainer>
      <Header>
        <h1>Reports & Safety</h1>
        <Button>+ File Report</Button>
      </Header>
      {error && <p role="alert">{error}</p>}
      <Table>
        <thead>
          <tr>
            <TableHeader>Reporter</TableHeader>
            <TableHeader>Target</TableHeader>
            <TableHeader>Type</TableHeader>
            <TableHeader>Priority</TableHeader>
            <TableHeader>Status</TableHeader>
            <TableHeader>Created</TableHeader>
          </tr>
        </thead>
        <tbody>
          {reports.map((report) => (
            <Report
              key={report.id}
              id={report.id}
              reporter={report.reporter || 'Unknown'}
              target={report.target || 'Unknown'}
              type={report.type || 'Other'}
              priority={report.priority || 'Low'}
              status={report.status || 'New'}
              created={report.created || new Date().toISOString()}
              assignedTo={report.assignedTo || 'Unassigned'}
              org={report.org || 'Unknown organization'}
              description={report.description || ''}
            />
          ))}
        </tbody>
      </Table>
    </PageContainer>
  );
};

export const pages = {
  organizations: {
    path: '/org/organizations',
    label: 'Organizations',
    description: 'Manage organizations and their settings',
    page: OrganizationManager,
    icon: '🏢',
    color: '#667eea',
  },
  users: {
    path: '/org/users',
    label: 'Users',
    description: 'Manage user profiles and access control',
    page: UserManager,
    icon: '👥',
    color: '#22c55e',
  },
  rides: {
    path: '/org/rides',
    label: 'Rides',
    description: 'Create and manage ride offers',
    page: RideManager,
    icon: '🚗',
    color: '#f59e0b',
  },
  bookings: {
    path: '/org/bookings',
    label: 'Bookings',
    description: 'View and manage ride bookings',
    page: BookingManager,
    icon: '📱',
    color: '#8b5cf6',
  },
  reports: {
    path: '/org/reports',
    label: 'Reports',
    description: 'Report and safety management',
    page: ReportManager,
    icon: '🛡️',
    color: '#ef4444',
  },
  analytics: {
    path: '/org/analytics',
    label: 'Analytics',
    description: 'Organization analytics and insights',
    page: AnalyticsPage,
    icon: '📊',
    color: '#06b6d4',
  },
  settings: {
    path: '/org/settings',
    label: 'Settings',
    description: 'Organization and platform configuration',
    page: AdminSettings,
    icon: '⚙️',
    color: '#64748b',
  },
};

const superAdminPages = {
  organizations: {
    path: '/admin/organizations',
    label: 'Organizations',
    description: 'Master platform organizations',
    page: OrganizationManager,
    icon: '🏢',
    color: '#667eea',
  },
  users: {
    path: '/admin/users',
    label: 'Users',
    description: 'All platform users',
    page: UserManager,
    icon: '👥',
    color: '#22c55e',
  },
  rides: {
    path: '/admin/rides',
    label: 'Rides',
    description: 'Master platform ride data',
    page: RideManager,
    icon: '🚗',
    color: '#f59e0b',
  },
  bookings: {
    path: '/admin/bookings',
    label: 'Bookings',
    description: 'Master platform booking data',
    page: BookingManager,
    icon: '📱',
    color: '#8b5cf6',
  },
  reports: {
    path: '/admin/reports',
    label: 'Reports',
    description: 'Platform-wide reports',
    page: ReportManager,
    icon: '🛡️',
    color: '#ef4444',
  },
  analytics: {
    path: '/admin/analytics',
    label: 'Analytics',
    description: 'Platform analytics',
    page: AnalyticsPage,
    icon: '📊',
    color: '#06b6d4',
  },
  settings: {
    path: '/admin/platform/settings',
    label: 'Platform Settings',
    description: 'Applies to all organizations',
    page: AdminSettings,
    icon: '⚙️',
    color: '#64748b',
  },
};

export const pagesByRole = {
  'Organization Admin': pages,
  'Super Admin': superAdminPages,
};

export {
  AdminSettings,
  AnalyticsPage,
  BookingManager,
  OrganizationCreatePage,
  OrganizationManager,
  ReportManager,
  RideManager,
  UserManager,
};
