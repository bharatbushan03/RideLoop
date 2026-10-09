import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import styled from 'styled-components';
import { LineChart, Line, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { useOrganizations } from '../services/organization';
import { useProfiles } from '../services/profiles';
import { useRides } from '../services/rides';
import { useBookings } from '../services/bookings';
import { useReports } from '../services/reports';
import { useAnalytics } from '../services/analytics';
const PageContainer = styled.div `
  padding: 20px;
  max-width: 1400px;
  margin: 0 auto;
`;
const Header = styled.header `
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
`;
const HeaderH1 = styled.h1 `
  margin: 0;
`;
const HeaderH2 = styled.h2 `
  margin: 10px 0 0 0;
  font-size: 14px;
  color: #fff;
`;
const Button = styled.button `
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
const Grid = styled.div `
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 20px;
`;
const Card = styled.div `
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
const CardTitle = styled.h3 `
  margin: 0 0 10px 0;
  font-size: 18px;
`;
const CardNumber = styled.p `
  margin: 0 0 15px 0;
  font-size: 28px;
  font-weight: bold;
`;
const StatusBadge = styled.span `
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  background: ${(props) => (props.active ? 'rgba(34, 197, 94, 0.2)' : 'rgba(234, 179, 8, 0.2)')};
  color: ${(props) => (props.active ? '#22c55e' : '#eab308')};
`;
const StatCard = styled(Card) `
  display: flex;
  flex-direction: column;
  justify-content: space-between;
`;
const StatLabel = styled.p `
  color: #94a3b8;
  font-size: 14px;
  margin-bottom: 10px;
`;
const StatValue = styled.p `
  font-size: 24px;
  font-weight: bold;
  margin-bottom: 5px;
`;
const Table = styled.table `
  width: 100%;
  border-collapse: collapse;
  margin-top: 10px;
`;
const TableHeader = styled.th `
  text-align: left;
  padding: 12px 16px;
  color: #fff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  text-transform: uppercase;
  font-size: 12px;
  letter-spacing: 0.5px;
`;
const TableData = styled.td `
  padding: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  vertical-align: middle;
`;
const TableRow = styled.tr `
  &:hover {
    background: rgba(255, 255, 255, 0.02);
  }
`;
const StatusBadgeNormal = styled.span `
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  background: ${(props) => (props.active ? 'rgba(34, 197, 94, 0.2)' : 'rgba(234, 179, 8, 0.2)')};
  color: ${(props) => (props.active ? '#22c55e' : '#eab308')};
`;
const ItemRow = styled.div `
  display: flex;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
`;
const ItemName = styled.span `
  color: #fff;
  font-size: 14px;
`;
const ItemValue = styled.span `
  color: #94a3b8;
  font-size: 14px;
`;
const ActionButtons = styled.div `
  display: inline-flex;
  gap: 10px;
`;
const NavButton = styled.button `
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
const ChartContainer = styled.div `
  background: rgba(45, 55, 72, 0.5);
  backdrop-filter: blur(10px);
  border-radius: 16px;
  padding: 24px;
  margin-top: 20px;
  border: 1px solid rgba(255, 255, 255, 0.1);
`;
const OrganizationManagement = ({ path, label, description, page, icon, color, }) => {
    return _jsx("div", { style: { padding: 20, textAlign: 'center' }, children: page('Organization') });
};
const UsersManagement = ({ path, label, description, page, icon, color, }) => {
    return _jsx("div", { style: { padding: 20, textAlign: 'center' }, children: page('Users') });
};
const RidesManagement = ({ path, label, description, page, icon, color, }) => {
    return _jsx("div", { style: { padding: 20, textAlign: 'center' }, children: page('Rides') });
};
const BookingsManagement = ({ path, label, description, page, icon, color, }) => {
    return _jsx("div", { style: { padding: 20, textAlign: 'center' }, children: page('Bookings') });
};
const ReportsManagement = ({ path, label, description, page, icon, color, }) => {
    return _jsx("div", { style: { padding: 20, textAlign: 'center' }, children: page('Reports') });
};
const AnalyticsPage = () => {
    const [currentRange, setCurrentRange] = useState('7');
    const { org } = useParams();
    const { series, orgBars, loading } = useAnalytics(org);
    if (loading)
        return _jsx("div", { children: "Loading analytics..." });
    return (_jsxs(PageContainer, { children: [_jsxs("div", { style: {
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '20px',
                }, children: [_jsx("h1", { children: "Organization Analytics" }), _jsxs("div", { children: [_jsx("button", { style: { padding: '8px 16px', marginRight: '8px' }, children: "7 Days" }), _jsx("button", { style: { padding: '8px 16px', background: 'rgba(102, 126, 234, 0.3)' }, onClick: () => setCurrentRange('30'), children: "30 Days" })] })] }), _jsx(Grid, { style: { marginBottom: '30px' }, children: orgBars.map((bar) => (_jsxs(StatCard, { style: { cursor: 'default' }, children: [_jsx("h3", { children: bar.name }), _jsx("p", { style: { color: '#94a3b8', fontSize: '14px', marginBottom: '10px' }, children: "Performance Metrics" }), _jsxs(StatValue, { children: [bar.rides, " Rides"] }), _jsxs(StatValue, { children: [bar.bookings, " Bookings"] })] }, bar.name))) }), series.length > 0 ? (_jsxs(ChartContainer, { children: [_jsx("h2", { children: "Activity Dashboard" }), _jsxs(LineChart, { width: 1000, height: 350, data: series, children: [_jsx(XAxis, { dataKey: "d", stroke: "#94a3b8" }), _jsx(YAxis, { stroke: "#94a3b8" }), _jsx(Tooltip, { contentStyle: {
                                    backgroundColor: '#334155',
                                    borderColor: '#475569',
                                    borderRadius: '8px',
                                } }), _jsx(Legend, {}), _jsx(Line, { type: "monotone", dataKey: "users", stroke: "#667eea", strokeWidth: 2, name: "Users" }), _jsx(Line, { type: "monotone", dataKey: "rides", stroke: "#22c55e", strokeWidth: 2, name: "Rides" }), _jsx(Bar, { dataKey: "bookings", fill: "#764ba2", name: "Bookings" })] })] })) : (_jsx("div", { style: { textAlign: 'center', padding: '40px' }, children: "No data available" }))] }));
};
const Profile = ({ id, name, email, phone, role, status, onEdit, onDelete, }) => (_jsxs(TableRow, { children: [_jsxs(TableData, { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [_jsx("div", { style: {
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
                    }, children: name.charAt(0).toUpperCase() }), _jsxs("div", { children: [_jsx("div", { style: { color: '#fff' }, children: name }), _jsx("div", { style: { fontSize: '12px', color: '#94a3b8' }, children: email })] })] }), _jsx(TableData, { children: role }), _jsx(TableData, { children: phone }), _jsx(TableData, { children: _jsx(StatusBadgeNormal, { active: status === 'Active', children: status }) }), _jsxs(TableData, { children: [onEdit && _jsx(NavButton, { onClick: onEdit, children: "Edit" }), onDelete && (_jsx(NavButton, { onClick: onDelete, style: { marginLeft: '8px' }, children: "Delete" }))] })] }));
const Ride = ({ id, driver, org, start, dest, date, time, seats, booked, status, }) => (_jsxs(TableRow, { children: [_jsxs(TableData, { children: [_jsx("div", { style: { color: '#fff' }, children: driver }), _jsx("div", { style: { fontSize: '12px', color: '#94a3b8' }, children: org })] }), _jsxs(TableData, { children: [_jsx("div", { style: { color: '#fff' }, children: start }), _jsx("div", { style: { fontSize: '12px', color: '#94a3b8' }, children: "\u2192" }), _jsx("div", { style: { color: '#fff' }, children: dest })] }), _jsxs(TableData, { children: [date, " ", time] }), _jsxs(TableData, { children: [seats, " available \u2022 ", booked, " booked"] }), _jsx(TableData, { children: _jsx(StatusBadgeNormal, { active: status === 'Active', children: status }) })] }));
const Booking = ({ id, passenger, ride, org, driver, date, seats, status, created, }) => (_jsxs(TableRow, { children: [_jsx(TableData, { children: _jsx("div", { style: { color: '#fff' }, children: passenger }) }), _jsx(TableData, { children: _jsx("div", { style: { color: '#fff' }, children: ride }) }), _jsx(TableData, { children: _jsx("div", { style: { color: '#fff' }, children: driver }) }), _jsx(TableData, { children: date }), _jsxs(TableData, { children: [seats, " seat(s)"] }), _jsx(TableData, { children: _jsx(StatusBadgeNormal, { active: status === 'Confirmed', children: status }) }), _jsx(TableData, { children: new Date(created).toLocaleString() })] }));
const Report = ({ id, reporter, target, type, priority, status, created, assignedTo, org, description, }) => (_jsxs(TableRow, { children: [_jsxs(TableData, { children: [_jsx("div", { style: { color: '#fff' }, children: reporter }), _jsxs("div", { style: { fontSize: '12px', color: '#94a3b8' }, children: ["#", id] })] }), _jsx(TableData, { style: { maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }, children: target }), _jsx(TableData, { children: type }), _jsx(TableData, { children: _jsx("span", { style: {
                    padding: '4px 8px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    border: '1px solid #eab308',
                    color: '#eab308',
                }, children: priority }) }), _jsx(TableData, { children: _jsx(StatusBadgeNormal, { active: status === 'New', children: status }) }), _jsx(TableData, { children: new Date(created).toLocaleDateString() })] }));
const AdminRow = ({ id, name, email, org, role, status, lastLogin, created }) => (_jsxs(TableRow, { children: [_jsxs(TableData, { children: [_jsx("div", { style: { color: '#fff' }, children: name }), _jsx("div", { style: { fontSize: '12px', color: '#94a3b8' }, children: email })] }), _jsx(TableData, { children: org }), _jsx(TableData, { children: role }), _jsx(TableData, { children: _jsx(StatusBadgeNormal, { active: status === 'Active', children: status }) }), _jsx(TableData, { children: lastLogin }), _jsx(TableData, { children: new Date(created).toLocaleDateString() })] }));
const SidebarNav = ({ selected }) => (_jsxs("div", { style: { width: '250px', padding: '20px' }, children: [_jsxs(Link, { to: "/admin", style: { textDecoration: 'none', display: 'block', marginBottom: '25px' }, children: [_jsx("h1", { style: { margin: 0, color: '#fff', fontSize: '24px', fontFamily: 'inherit' }, children: "RideLoop" }), _jsx("h2", { style: { margin: 0, color: '#fff' }, children: "Platform Admin" })] }), _jsx("nav", { style: { display: 'flex', flexDirection: 'column' }, children: ['organizations', 'users', 'rides', 'bookings', 'reports', 'analytics', 'settings'].map((item) => (_jsx(Link, { to: `/admin/${item}`, style: {
                    padding: '12px 16px',
                    color: '#94a3b8',
                    textDecoration: 'none',
                    display: 'block',
                    borderRadius: '8px',
                    marginBottom: '5px',
                    transition: 'all 0.2s',
                    borderLeft: item === selected ? '3px solid #667eea' : '3px solid transparent',
                }, children: item.charAt(0).toUpperCase() + item.slice(1) }, item))) })] }));
const AdminSettings = () => {
    const { org } = useParams();
    const [settings, setSettings] = useState({
        maintenanceMode: false,
        maxRideAge: 10,
        requireLicense: true,
        requireInsurance: true,
    });
    const [auditLogs, setAuditLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch(`/api/platform/${org ? 'org-' + org + '/settings' : 'settings'}`)
            .then((res) => res.json())
            .then((data) => setSettings(data))
            .then(() => fetch('/api/platform/audit-logs'))
            .then((res) => res.json())
            .then((data) => setAuditLogs(data))
            .finally(() => setLoading(false));
    }, [org]);
    if (loading)
        return _jsx("div", { children: "Loading settings..." });
    return (_jsxs(PageContainer, { children: [_jsx("h1", { children: org ? 'Organization Settings' : 'Platform Settings' }), _jsxs(Grid, { style: { marginTop: '20px' }, children: [_jsxs(Card, { children: [_jsx(StatLabel, { children: "Maintenance Mode" }), _jsx(StatValue, { children: _jsx("input", { type: "checkbox", checked: settings.maintenanceMode, onChange: (e) => setSettings({ ...settings, maintenanceMode: e.target.checked }) }) })] }), _jsxs(Card, { children: [_jsx(StatLabel, { children: "Max Ride Duration (hrs)" }), _jsx(StatValue, { children: settings.maxRideAge })] }), _jsxs(Card, { children: [_jsx(StatLabel, { children: "Require Driver License" }), _jsx(StatValue, { children: settings.requireLicense ? 'Yes' : 'No' })] }), _jsxs(Card, { children: [_jsx(StatLabel, { children: "Require Insurance" }), _jsx(StatValue, { children: settings.requireInsurance ? 'Yes' : 'No' })] })] }), _jsx("h2", { children: "Audit Logs" }), _jsxs(Table, { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx(TableHeader, { children: "Timestamp" }), _jsx(TableHeader, { children: "Actor" }), _jsx(TableHeader, { children: "Action" }), _jsx(TableHeader, { children: "Status" })] }) }), _jsx("tbody", { children: auditLogs.map((log) => (_jsxs(TableRow, { children: [_jsx(TableData, { children: new Date(log.created_at).toLocaleString() }), _jsx(TableData, { children: log.actor?.full_name || log.actor_id }), _jsx(TableData, { children: log.action }), _jsx(TableData, { children: _jsx(StatusBadgeNormal, { active: log.status === 'Success', children: log.status }) })] }, log.id))) })] })] }));
};
const OrganizationManager = () => {
    const { org } = useParams();
    const { organizations, loading } = useOrganizations();
    const [showAddModal, setShowAddModal] = useState(false);
    if (loading)
        return _jsx("div", { children: "Loading organizations..." });
    return (_jsxs(PageContainer, { children: [_jsxs(Header, { children: [_jsxs("div", { children: [_jsx("h1", { children: "Organizations" }), org ? _jsx("h2", { children: org }) : _jsx("h2", { children: "Master Platform" })] }), !org && _jsx(Button, { onClick: () => setShowAddModal(true), children: "+ New Organization" })] }), _jsx(Grid, { children: organizations.map((org) => (_jsxs(StatCard, { style: {
                        background: `radial-gradient(circle at 30% 30%, ${org.status === 'Active' ? '#22c55e' : '#eab308'}22, ${org.status === 'Active' ? '#22c55e' : '#eab308'}11)`,
                        cursor: 'pointer',
                    }, onClick: () => (window.location.href = `/org/${org.id}`), children: [_jsx(StatLabel, { children: "Organization" }), _jsx(StatValue, { style: {
                                background: '#000',
                                padding: '10px 20px',
                                borderRadius: '8px',
                                display: 'inline-block',
                                marginBottom: '15px',
                            }, children: org.name }), _jsxs(ItemRow, { children: [_jsx(ItemName, { children: "Location" }), _jsx(ItemValue, { children: org.location })] }), _jsxs(ItemRow, { children: [_jsx(ItemName, { children: "Users" }), _jsx(ItemValue, { children: org.users })] }), _jsxs(ItemRow, { children: [_jsx(ItemName, { children: "Active Rides" }), _jsx(ItemValue, { children: org.activeRides })] }), _jsxs(ItemRow, { children: [_jsx(ItemName, { children: "Admins" }), _jsx(ItemValue, { children: org.admins })] }), _jsxs(ItemRow, { children: [_jsx(ItemName, { children: "Status" }), _jsx(ItemValue, { children: _jsx(StatusBadgeNormal, { active: org.status === 'Active', children: org.status }) })] })] }, org.id))) })] }));
};
const UserManager = () => {
    const { org } = useParams();
    const { profiles, loading } = useProfiles(org);
    if (loading)
        return _jsx("div", { children: "Loading users..." });
    return (_jsxs(PageContainer, { children: [_jsxs(Header, { children: [_jsx("h1", { children: "Users & Profiles" }), _jsx(Button, { children: "+ Invite User" })] }), _jsxs(Table, { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx(TableHeader, { children: "User" }), _jsx(TableHeader, { children: "Role" }), _jsx(TableHeader, { children: "Contact" }), _jsx(TableHeader, { children: "Status" }), _jsx(TableHeader, { children: "Actions" })] }) }), _jsx("tbody", { children: profiles.slice(0, 10).map((profile) => (_jsx(Profile, { id: profile.id, name: profile.name || 'Unknown', org: profile.org, email: profile.email || 'No email', phone: profile.phone || 'No phone', role: profile.role || 'Student', status: profile.status || 'Active' }, profile.id))) })] })] }));
};
const RideManager = () => {
    const { org } = useParams();
    const { rides, loading } = useRides(org);
    if (loading)
        return _jsx("div", { children: "Loading rides..." });
    return (_jsxs(PageContainer, { children: [_jsxs(Header, { children: [_jsx("h1", { children: "Rides Management" }), _jsx(Button, { children: "+ Create Ride" })] }), _jsxs(Table, { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx(TableHeader, { children: "Driver" }), _jsx(TableHeader, { children: "Route" }), _jsx(TableHeader, { children: "Time" }), _jsx(TableHeader, { children: "Availability" }), _jsx(TableHeader, { children: "Status" })] }) }), _jsx("tbody", { children: rides.slice(0, 10).map((ride) => (_jsx(Ride, { id: ride.id, driver: ride.driver || 'Unknown', org: ride.org || 'MIET Jammu', start: ride.start || 'Unknown', dest: ride.dest || 'Unknown', date: ride.date || 'Today', time: ride.time || '12:00', seats: ride.seats, booked: ride.booked, status: ride.status || 'Scheduled' }, ride.id))) })] })] }));
};
const BookingManager = () => {
    const { org } = useParams();
    const { bookings, loading } = useBookings(org);
    if (loading)
        return _jsx("div", { children: "Loading bookings..." });
    return (_jsxs(PageContainer, { children: [_jsxs(Header, { children: [_jsx("h1", { children: "Bookings Management" }), _jsx(Button, { children: "+ New Booking" })] }), _jsxs(Table, { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx(TableHeader, { children: "Passenger" }), _jsx(TableHeader, { children: "Ride" }), _jsx(TableHeader, { children: "Driver" }), _jsx(TableHeader, { children: "Date" }), _jsx(TableHeader, { children: "Seats" }), _jsx(TableHeader, { children: "Status" }), _jsx(TableHeader, { children: "Created At" })] }) }), _jsx("tbody", { children: bookings.slice(0, 10).map((booking) => (_jsx(Booking, { id: booking.id, passenger: booking.passenger || 'Unknown', ride: booking.ride || 'Unknown', org: booking.org || 'MIET Jammu', driver: booking.driver || 'Unknown', date: booking.date || new Date().toISOString(), seats: booking.seats, status: booking.status || 'Pending', created: booking.created || new Date().toISOString() }, booking.id))) })] })] }));
};
const ReportManager = () => {
    const { org } = useParams();
    const { reports, loading } = useReports(org);
    if (loading)
        return _jsx("div", { children: "Loading reports..." });
    return (_jsxs(PageContainer, { children: [_jsxs(Header, { children: [_jsx("h1", { children: "Reports & Safety" }), _jsx(Button, { children: "+ File Report" })] }), _jsxs(Table, { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx(TableHeader, { children: "Reporter" }), _jsx(TableHeader, { children: "Target" }), _jsx(TableHeader, { children: "Type" }), _jsx(TableHeader, { children: "Priority" }), _jsx(TableHeader, { children: "Status" }), _jsx(TableHeader, { children: "Created" })] }) }), _jsx("tbody", { children: reports.slice(0, 10).map((report) => (_jsx(Report, { id: report.id, reporter: report.reporter || 'Unknown', target: report.target || 'Unknown', type: report.type || 'Other', priority: report.priority || 'Low', status: report.status || 'New', created: report.created || new Date().toISOString(), assignedTo: report.assignedTo || 'Unassigned', org: report.org || 'MIET Jammu', description: report.description || '' }, report.id))) })] })] }));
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
export { AdminSettings, AnalyticsPage, BookingManager, OrganizationManager, ReportManager, RideManager, UserManager, };
