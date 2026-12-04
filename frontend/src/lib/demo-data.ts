export const ORG_EMAIL_REGEX =
  /^[a-z0-9][a-z0-9_-]*\.[a-z0-9_-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.in$/i;

export const ORG_REQUIRED_DOMAINS: Record<string, string> = {
  'org-miet': 'mietjammu.in',
};

export const ORG_EMAIL_ERROR =
  'Email must follow firstname.lastname@orgname.in (e.g. aarav.sharma@mietjammu.in). Domains like @greencommute.demo are rejected.';

export function getOrgEmailError(organizationId?: string | null): string {
  const requiredDomain = organizationId ? ORG_REQUIRED_DOMAINS[organizationId] : undefined;
  if (requiredDomain) {
    return `MIET email must follow firstname.lastname@${requiredDomain} (e.g. aarav.sharma@${requiredDomain}). Domains like @greencommute.demo are rejected.`;
  }
  return ORG_EMAIL_ERROR;
}

export function isValidOrgEmail(email: string, organizationId?: string | null): boolean {
  const normalized = email.trim().toLowerCase();
  if (
    !normalized ||
    normalized.endsWith('.demo') ||
    normalized.includes('greencommute.demo') ||
    normalized.includes('@example.') ||
    normalized.includes('@email.')
  ) {
    return false;
  }
  if (!ORG_EMAIL_REGEX.test(normalized)) {
    return false;
  }
  const requiredDomain = organizationId ? ORG_REQUIRED_DOMAINS[organizationId] : undefined;
  if (requiredDomain && !normalized.endsWith(`@${requiredDomain}`)) {
    return false;
  }
  return true;
}

export const DEMO_ORGANIZATIONS = [
  {
    id: 'org-miet',
    name: 'MIET Campus',
    location: 'Jammu',
    transport_hub: 'MIET, Jammu',
    status: 'active',
    logoUrl: '/organizations/miet.png',
    users: 220,
    rides: 74,
    activeRides: 16,
    admins: 4,
    bookings: 58,
  },
  {
    id: 'org-jammu',
    name: 'Jammu University',
    location: 'Jammu',
    transport_hub: 'Jammu University',
    status: 'active',
    logoUrl: '/organizations/jammu-university.png',
    users: 195,
    rides: 59,
    activeRides: 13,
    admins: 3,
    bookings: 46,
  },
  {
    id: 'org-gcet',
    name: 'GCET Jammu',
    location: 'Jammu',
    transport_hub: 'GCET, Jammu',
    status: 'active',
    logoUrl: '/organizations/gcet.jpg',
    users: 150,
    rides: 44,
    activeRides: 10,
    admins: 2,
    bookings: 34,
  },
  {
    id: 'org-niet',
    name: 'NIET Jammu',
    location: 'Jammu',
    transport_hub: 'NIET, Jammu',
    status: 'active',
    logoUrl: '/organizations/niet.svg',
    users: 125,
    rides: 33,
    activeRides: 7,
    admins: 2,
    bookings: 26,
  },
  {
    id: 'org-gmc',
    name: 'GMC Jammu',
    location: 'Jammu',
    transport_hub: 'GMC Jammu',
    status: 'inactive',
    logoUrl: '/organizations/gmc-jammu.gif',
    users: 92,
    rides: 22,
    activeRides: 4,
    admins: 1,
    bookings: 18,
  },
];

export type DemoMember = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  org: string;
  organization_id: string | null;
  avatar_url: string;
};

export const DEMO_MEMBERS: DemoMember[] = [
  { id: 'user-aarav', name: 'Aarav Sharma', email: 'aarav.sharma@mietjammu.in', phone: '+91 98765 11101', role: 'Rider', status: 'Active', org: 'MIET Campus', organization_id: 'org-miet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-priya', name: 'Priya Verma', email: 'priya.verma@niet.in', phone: '+91 98765 11102', role: 'Driver', status: 'Active', org: 'NIET Jammu', organization_id: 'org-niet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682089810582-f7b200217b67?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-rahul', name: 'Rahul Singh', email: 'rahul.singh@mietjammu.in', phone: '+91 98765 11103', role: 'Driver', status: 'Active', org: 'MIET Campus', organization_id: 'org-miet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682430700877-d85b273bc253?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-neha', name: 'Neha Gupta', email: 'neha.gupta@mietjammu.in', phone: '+91 98765 11104', role: 'Rider', status: 'Active', org: 'MIET Campus', organization_id: 'org-miet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682092016074-b136e1acb26e?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-kunal', name: 'Kunal Mehta', email: 'kunal.mehta@gcet.in', phone: '+91 98765 11105', role: 'Driver', status: 'Active', org: 'GCET Jammu', organization_id: 'org-gcet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682096592504-5bc960bea6d7?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-simran', name: 'Simran Kaur', email: 'simran.kaur@jammuuniversity.in', phone: '+91 98765 11106', role: 'Rider', status: 'Active', org: 'Jammu University', organization_id: 'org-jammu', avatar_url: 'https://plus.unsplash.com/premium_photo-1683140908202-a8741a87045a?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-rohit', name: 'Rohit Kumar', email: 'rohit.kumar@gmc.in', phone: '+91 98765 11107', role: 'Driver', status: 'Inactive', org: 'GMC Jammu', organization_id: 'org-gmc', avatar_url: 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-ananya', name: 'Ananya Sharma', email: 'ananya.sharma@niet.in', phone: '+91 98765 11108', role: 'Rider', status: 'Active', org: 'NIET Jammu', organization_id: 'org-niet', avatar_url: 'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-vishal', name: 'Vishal Bhat', email: 'vishal.bhat@mietjammu.in', phone: '+91 98765 11109', role: 'Driver', status: 'Active', org: 'MIET Campus', organization_id: 'org-miet', avatar_url: 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-mehak', name: 'Mehak Choudhary', email: 'mehak.choudhary@gcet.in', phone: '+91 98765 11110', role: 'Rider', status: 'Active', org: 'GCET Jammu', organization_id: 'org-gcet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-aditya', name: 'Aditya Raina', email: 'aditya.raina@jammuuniversity.in', phone: '+91 98765 11111', role: 'Driver', status: 'Active', org: 'Jammu University', organization_id: 'org-jammu', avatar_url: 'https://plus.unsplash.com/premium_photo-1682096592504-5bc960bea6d7?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-diya', name: 'Diya Kapoor', email: 'diya.kapoor@jammuuniversity.in', phone: '+91 98765 11112', role: 'Rider', status: 'Active', org: 'Jammu University', organization_id: 'org-jammu', avatar_url: 'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-akash', name: 'Akash Dogra', email: 'akash.dogra@gmc.in', phone: '+91 98765 11113', role: 'Driver', status: 'Active', org: 'GMC Jammu', organization_id: 'org-gmc', avatar_url: 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-nisha', name: 'Nisha Wani', email: 'nisha.wani@mietjammu.in', phone: '+91 98765 11114', role: 'Rider', status: 'Active', org: 'MIET Campus', organization_id: 'org-miet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682089810582-f7b200217b67?auto=format&fit=crop&w=256&q=80' },
  { id: 'user-manav', name: 'Manav Sharma', email: 'manav.sharma@gcet.in', phone: '+91 98765 11115', role: 'Driver', status: 'Active', org: 'GCET Jammu', organization_id: 'org-gcet', avatar_url: 'https://plus.unsplash.com/premium_photo-1682430700877-d85b273bc253?auto=format&fit=crop&w=256&q=80' },
];

export const DEMO_RIDES = [
  { id: 'ride-1', driver: 'Aarav Sharma', org: 'MIET Campus', organization_id: 'org-miet', start: 'Jammu City', dest: 'MIET Campus', date: '2026-11-25', time: '08:30 AM', seats: 4, booked: 3, status: 'Active' },
  { id: 'ride-2', driver: 'Priya Verma', org: 'NIET Jammu', organization_id: 'org-niet', start: 'Bahu Plaza', dest: 'NIET Jammu', date: '2026-11-25', time: '09:15 AM', seats: 3, booked: 2, status: 'Scheduled' },
  { id: 'ride-3', driver: 'Rahul Singh', org: 'MIET Campus', organization_id: 'org-miet', start: 'Janipur', dest: 'MIET Campus', date: '2026-11-25', time: '09:00 AM', seats: 3, booked: 2, status: 'In Progress' },
  { id: 'ride-4', driver: 'Kunal Mehta', org: 'GCET Jammu', organization_id: 'org-gcet', start: 'Bantalab', dest: 'GCET College', date: '2026-11-25', time: '08:45 AM', seats: 3, booked: 2, status: 'Active' },
  { id: 'ride-5', driver: 'Simran Kaur', org: 'Jammu University', organization_id: 'org-jammu', start: 'Janipur', dest: 'Jammu University', date: '2026-11-26', time: '09:30 AM', seats: 4, booked: 1, status: 'Scheduled' },
  { id: 'ride-6', driver: 'Vishal Bhat', org: 'MIET Campus', organization_id: 'org-miet', start: 'MIET Campus', dest: 'Kathua', date: '2026-11-24', time: '05:30 PM', seats: 4, booked: 3, status: 'Completed' },
  { id: 'ride-7', driver: 'Rohit Kumar', org: 'GMC Jammu', organization_id: 'org-gmc', start: 'Gandhi Nagar', dest: 'GMC Jammu', date: '2026-11-25', time: '08:15 AM', seats: 3, booked: 2, status: 'Active' },
  { id: 'ride-8', driver: 'Aditya Raina', org: 'Jammu University', organization_id: 'org-jammu', start: 'Trikuta Nagar', dest: 'Jammu University', date: '2026-11-24', time: '04:45 PM', seats: 4, booked: 4, status: 'Completed' },
];

export const DEMO_BOOKINGS = [
  { id: 'booking-1', passenger: 'Neha Gupta', ride: 'Jammu City → MIET Campus', org: 'MIET Campus', organization_id: 'org-miet', driver: 'Aarav Sharma', date: 'Nov 25, 08:20 AM', seats: 1, status: 'Accepted', created: '2026-11-25T08:00:00Z' },
  { id: 'booking-2', passenger: 'Ananya Sharma', ride: 'Bahu Plaza → NIET Jammu', org: 'NIET Jammu', organization_id: 'org-niet', driver: 'Priya Verma', date: 'Nov 25, 09:05 AM', seats: 1, status: 'Pending', created: '2026-11-25T09:00:00Z' },
  { id: 'booking-3', passenger: 'Diya Kapoor', ride: 'Trikuta Nagar → Jammu University', org: 'Jammu University', organization_id: 'org-jammu', driver: 'Aditya Raina', date: 'Nov 24, 04:30 PM', seats: 1, status: 'Completed', created: '2026-11-24T10:00:00Z' },
  { id: 'booking-4', passenger: 'Mehak Choudhary', ride: 'Bantalab → GCET College', org: 'GCET Jammu', organization_id: 'org-gcet', driver: 'Kunal Mehta', date: 'Nov 25, 08:30 AM', seats: 1, status: 'Accepted', created: '2026-11-25T08:15:00Z' },
  { id: 'booking-5', passenger: 'Nisha Wani', ride: 'Janipur → MIET Campus', org: 'MIET Campus', organization_id: 'org-miet', driver: 'Rahul Singh', date: 'Nov 25, 08:45 AM', seats: 2, status: 'Accepted', created: '2026-11-25T08:30:00Z' },
  { id: 'booking-6', passenger: 'Neha Gupta', ride: 'MIET Campus → Kathua', org: 'MIET Campus', organization_id: 'org-miet', driver: 'Vishal Bhat', date: 'Nov 24, 05:15 PM', seats: 1, status: 'Completed', created: '2026-11-24T12:00:00Z' },
  { id: 'booking-7', passenger: 'Akash Dogra', ride: 'Gandhi Nagar → GMC Jammu', org: 'GMC Jammu', organization_id: 'org-gmc', driver: 'Rohit Kumar', date: 'Nov 25, 08:05 AM', seats: 1, status: 'Accepted', created: '2026-11-25T07:50:00Z' },
];

export const DEMO_INVITATIONS = [
  { id: 'invite-1', code: 'MIET-AB12', email: 'sumit.verma@mietjammu.in', role_hint: 'rider', status: 'pending', created_at: '2026-11-23T08:00:00Z', expires_at: '2026-12-07T08:00:00Z', organization_id: 'org-miet' },
  { id: 'invite-2', code: 'GCET-CD34', email: 'tanvi.sharma@gcet.in', role_hint: 'driver', status: 'pending', created_at: '2026-11-22T09:00:00Z', expires_at: '2026-12-06T09:00:00Z', organization_id: 'org-gcet' },
  { id: 'invite-3', code: 'NIET-EF56', email: 'rakesh.kumar@niet.in', role_hint: 'rider', status: 'pending', created_at: '2026-11-24T10:00:00Z', expires_at: '2026-12-08T10:00:00Z', organization_id: 'org-niet' },
  { id: 'invite-4', code: 'JU-GH78', email: 'rohan.kapoor@jammuuniversity.in', role_hint: 'driver', status: 'pending', created_at: '2026-11-24T11:30:00Z', expires_at: '2026-12-08T11:30:00Z', organization_id: 'org-jammu' },
];

export const DEMO_REPORTS = [
  { id: 'report-1', reporter: 'Neha Gupta', target: 'Rahul Singh', org: 'MIET Campus', organization_id: 'org-miet', type: 'Safety', description: 'Late arrival at MIET North Gate pickup point', priority: 'Medium', status: 'open', created_at: '2026-11-23T10:15:00Z', created: '2026-11-23T10:15:00Z' },
  { id: 'report-2', reporter: 'Ananya Sharma', target: 'Priya Verma', org: 'NIET Jammu', organization_id: 'org-niet', type: 'Ride issue', description: 'Route deviation reported near Bahu Plaza', priority: 'Low', status: 'dismissed', created_at: '2026-11-22T14:30:00Z', created: '2026-11-22T14:30:00Z' },
  { id: 'report-3', reporter: 'Mehak Choudhary', target: 'Kunal Mehta', org: 'GCET Jammu', organization_id: 'org-gcet', type: 'Schedule', description: 'Pickup delayed by 15 minutes at Bantalab', priority: 'Low', status: 'open', created_at: '2026-11-24T09:10:00Z', created: '2026-11-24T09:10:00Z' },
];

const POTHOLE_AREAS = [
  { name: 'Bahu Plaza', latitude: 32.729, longitude: 74.872 },
  { name: 'Gandhi Nagar', latitude: 32.704, longitude: 74.865 },
  { name: 'Channi Himmat', latitude: 32.683, longitude: 74.91 },
  { name: 'Trikuta Nagar', latitude: 32.678, longitude: 74.87 },
  { name: 'Janipur', latitude: 32.758, longitude: 74.85 },
  { name: 'Talab Tillo', latitude: 32.75, longitude: 74.85 },
  { name: 'Roop Nagar', latitude: 32.787, longitude: 74.84 },
  { name: 'Bantalab', latitude: 32.804, longitude: 74.84 },
  { name: 'Sidhra', latitude: 32.704, longitude: 74.9 },
  { name: 'Akhnoor Road', latitude: 32.75, longitude: 74.82 },
  { name: 'Canal Road', latitude: 32.735, longitude: 74.86 },
  { name: 'Gujjar Nagar', latitude: 32.72, longitude: 74.86 },
];
const POTHOLE_ROADS = ['Main Road', 'Market Road', 'Bypass Road', 'Link Road', 'Chowk Road'];
const POTHOLE_COORDINATE_OFFSETS: Array<[number, number]> = [
  [-0.0015, -0.001],
  [-0.0015, 0.001],
  [0, -0.001],
  [0, 0.001],
  [0.0015, 0],
];
const POTHOLE_DRIVERS = [
  'Aarav Sharma',
  'Priya Verma',
  'Rahul Singh',
  'Kunal Mehta',
  'Aditya Raina',
  'Mehak Choudhary',
];

export const DEMO_POTHOLE_DETECTIONS = POTHOLE_AREAS.flatMap((area, areaIndex) =>
  POTHOLE_ROADS.map((road, roadIndex) => {
    const index = areaIndex * POTHOLE_ROADS.length + roadIndex;
    const organization = DEMO_ORGANIZATIONS[index % DEMO_ORGANIZATIONS.length];
    const detectedAt = new Date(Date.UTC(2026, 10, 26 - (index % 14), 5 + (index % 12), (index * 7) % 60));
    const statuses = ['Open', 'In Review', 'Resolved'];
    const severities = ['High', 'Medium', 'Low'];
    const [latitudeOffset, longitudeOffset] = POTHOLE_COORDINATE_OFFSETS[roadIndex];

    return {
      id: `pothole-${String(index + 1).padStart(3, '0')}`,
      location: `${road}, ${area.name}, Jammu`,
      organization: organization.name,
      organization_id: organization.id,
      driver: POTHOLE_DRIVERS[index % POTHOLE_DRIVERS.length],
      severity: severities[index % severities.length],
      status: statuses[index % statuses.length],
      detected_at: detectedAt.toISOString(),
      latitude: area.latitude + latitudeOffset,
      longitude: area.longitude + longitudeOffset,
    };
  }),
);

export const DEMO_AUDIT = [
  { id: 'audit-1', action: 'Organization created: GMC Jammu', actor: { full_name: 'Platform Admin' }, target: 'GMC Jammu', outcome: 'success', created_at: '2026-11-23T09:20:00Z' },
  { id: 'audit-2', action: 'Member invited: sumit.verma@mietjammu.in', actor: { full_name: 'MIET Admin' }, target: 'sumit.verma@mietjammu.in', outcome: 'success', created_at: '2026-11-23T08:30:00Z' },
];

export const DEMO_ANNOUNCEMENTS = [
  { id: 'announcement-1', title: 'Winter commute schedule', body: 'Ride schedules may change during severe weather.', org: 'All organizations', organization_id: null as string | null, status: 'Published', created: '2026-11-23T07:00:00Z' },
  { id: 'announcement-2', title: 'MIET Kot Bhalwal Gate B Pickup', body: 'Morning shuttle and carpool pickups at MIET now board at Gate B.', org: 'MIET Campus', organization_id: 'org-miet', status: 'Published', created: '2026-11-24T08:30:00Z' },
  { id: 'announcement-3', title: 'GCET Parking Pass Renewal', body: 'Verified carpool drivers at GCET Jammu receive priority parking permits.', org: 'GCET Jammu', organization_id: 'org-gcet', status: 'Published', created: '2026-11-24T11:00:00Z' },
];

export const DEMO_VERIFICATIONS = [
  { id: 'verification-1', userId: 'user-aarav', fullName: 'Aarav Sharma', email: 'aarav.sharma@mietjammu.in', organizationName: 'MIET Campus', organizationId: 'org-miet', verificationType: 'vehicle' as const, status: 'pending' as const, isDevMock: true, documentUrl: null, documentUrlBack: null, metadata: { registrationNumber: 'JK02-CP-4120', vehicleModel: 'Hyundai i20' }, notes: null as string | null, verifiedAt: null as string | null, expiresAt: null as string | null, updatedAt: '2026-11-24T09:00:00Z' },
  { id: 'verification-2', userId: 'user-rahul', fullName: 'Rahul Singh', email: 'rahul.singh@mietjammu.in', organizationName: 'MIET Campus', organizationId: 'org-miet', verificationType: 'insurance' as const, status: 'verified' as const, isDevMock: true, documentUrl: null, documentUrlBack: null, metadata: { policyNumber: 'POL-MIET-8821' }, notes: 'Approved for MIET campus carpool.', verifiedAt: '2026-11-22T14:00:00Z', expiresAt: '2027-11-22T14:00:00Z', updatedAt: '2026-11-22T14:00:00Z' },
  { id: 'verification-3', userId: 'user-kunal', fullName: 'Kunal Mehta', email: 'kunal.mehta@gcet.in', organizationName: 'GCET Jammu', organizationId: 'org-gcet', verificationType: 'vehicle' as const, status: 'pending' as const, isDevMock: true, documentUrl: null, documentUrlBack: null, metadata: { registrationNumber: 'JK02-GC-2291', vehicleModel: 'Maruti Swift' }, notes: null as string | null, verifiedAt: null as string | null, expiresAt: null as string | null, updatedAt: '2026-11-23T09:00:00Z' },
  { id: 'verification-4', userId: 'user-priya', fullName: 'Priya Verma', email: 'priya.verma@niet.in', organizationName: 'NIET Jammu', organizationId: 'org-niet', verificationType: 'insurance' as const, status: 'verified' as const, isDevMock: true, documentUrl: null, documentUrlBack: null, metadata: { policyNumber: 'POL-NIET-1140' }, notes: 'Approved for demo.', verifiedAt: '2026-11-22T12:00:00Z', expiresAt: '2027-11-22T12:00:00Z', updatedAt: '2026-11-22T12:00:00Z' },
  { id: 'verification-5', userId: 'user-aditya', fullName: 'Aditya Raina', email: 'aditya.raina@jammuuniversity.in', organizationName: 'Jammu University', organizationId: 'org-jammu', verificationType: 'vehicle' as const, status: 'pending' as const, isDevMock: true, documentUrl: null, documentUrlBack: null, metadata: { registrationNumber: 'JK02-JU-7745', vehicleModel: 'Tata Nexon' }, notes: null as string | null, verifiedAt: null as string | null, expiresAt: null as string | null, updatedAt: '2026-11-24T10:30:00Z' },
];

/**
 * Per-org summary counts (members, rides = activeRides + bookings, activeRides, bookings).
 * Platform admin totals equal the exact sum of all organizations.
 */
export const ORG_SUMMARY_COUNTS: Record<string, { members: number; rides: number; activeRides: number; bookings: number }> = {
  'org-miet':  { members: 220, rides: 74, activeRides: 16, bookings: 58 },
  'org-jammu': { members: 195, rides: 59, activeRides: 13, bookings: 46 },
  'org-gcet':  { members: 150, rides: 44, activeRides: 10, bookings: 34 },
  'org-niet':  { members: 125, rides: 33, activeRides: 7,  bookings: 26 },
  'org-gmc':   { members: 92,  rides: 22, activeRides: 4,  bookings: 18 },
};

/**
 * Per-org environmental impact. Platform totals equal the exact sum across all organizations.
 */
export const ORG_GREEN_IMPACT: Record<string, { trips: number; netFuelSavedLitres: number; netAvoidedCo2eKg: number; vehicleTripsAvoided: number; treesEquivalent: number; energySavedKwh: number }> = {
  'org-miet':  { trips: 58, netFuelSavedLitres: 58.0, netAvoidedCo2eKg: 139.2, vehicleTripsAvoided: 46, treesEquivalent: 6.4, energySavedKwh: 208 },
  'org-jammu': { trips: 46, netFuelSavedLitres: 46.0, netAvoidedCo2eKg: 110.4, vehicleTripsAvoided: 37, treesEquivalent: 5.1, energySavedKwh: 165 },
  'org-gcet':  { trips: 34, netFuelSavedLitres: 34.0, netAvoidedCo2eKg: 81.6,  vehicleTripsAvoided: 27, treesEquivalent: 3.8, energySavedKwh: 122 },
  'org-niet':  { trips: 26, netFuelSavedLitres: 26.0, netAvoidedCo2eKg: 62.4,  vehicleTripsAvoided: 21, treesEquivalent: 2.9, energySavedKwh: 94 },
  'org-gmc':   { trips: 18, netFuelSavedLitres: 18.0, netAvoidedCo2eKg: 43.2,  vehicleTripsAvoided: 14, treesEquivalent: 2.0, energySavedKwh: 65 },
};

/**
 * Daily ride activity series per organization. Platform series sums the values across all orgs on each day.
 */
export const ORG_ANALYTICS_SERIES: Record<string, Array<{ d: string; users: number; rides: number; bookings: number }>> = {
  'org-miet': [
    { d: '2026-11-17', users: 28, rides: 9, bookings: 7 },
    { d: '2026-11-18', users: 31, rides: 11, bookings: 8 },
    { d: '2026-11-19', users: 26, rides: 8, bookings: 6 },
    { d: '2026-11-20', users: 34, rides: 12, bookings: 9 },
    { d: '2026-11-21', users: 30, rides: 10, bookings: 8 },
    { d: '2026-11-22', users: 35, rides: 11, bookings: 9 },
    { d: '2026-11-23', users: 36, rides: 13, bookings: 11 },
  ],
  'org-jammu': [
    { d: '2026-11-17', users: 24, rides: 7, bookings: 5 },
    { d: '2026-11-18', users: 27, rides: 9, bookings: 7 },
    { d: '2026-11-19', users: 23, rides: 7, bookings: 5 },
    { d: '2026-11-20', users: 30, rides: 9, bookings: 7 },
    { d: '2026-11-21', users: 27, rides: 8, bookings: 6 },
    { d: '2026-11-22', users: 31, rides: 9, bookings: 7 },
    { d: '2026-11-23', users: 33, rides: 10, bookings: 9 },
  ],
  'org-gcet': [
    { d: '2026-11-17', users: 19, rides: 5, bookings: 4 },
    { d: '2026-11-18', users: 21, rides: 6, bookings: 5 },
    { d: '2026-11-19', users: 18, rides: 5, bookings: 4 },
    { d: '2026-11-20', users: 23, rides: 7, bookings: 5 },
    { d: '2026-11-21', users: 20, rides: 6, bookings: 5 },
    { d: '2026-11-22', users: 24, rides: 7, bookings: 5 },
    { d: '2026-11-23', users: 25, rides: 8, bookings: 6 },
  ],
  'org-niet': [
    { d: '2026-11-17', users: 15, rides: 4, bookings: 3 },
    { d: '2026-11-18', users: 18, rides: 5, bookings: 4 },
    { d: '2026-11-19', users: 15, rides: 4, bookings: 3 },
    { d: '2026-11-20', users: 19, rides: 5, bookings: 4 },
    { d: '2026-11-21', users: 17, rides: 4, bookings: 3 },
    { d: '2026-11-22', users: 20, rides: 5, bookings: 4 },
    { d: '2026-11-23', users: 21, rides: 6, bookings: 5 },
  ],
  'org-gmc': [
    { d: '2026-11-17', users: 11, rides: 3, bookings: 2 },
    { d: '2026-11-18', users: 13, rides: 3, bookings: 2 },
    { d: '2026-11-19', users: 11, rides: 2, bookings: 2 },
    { d: '2026-11-20', users: 14, rides: 3, bookings: 3 },
    { d: '2026-11-21', users: 13, rides: 3, bookings: 2 },
    { d: '2026-11-22', users: 15, rides: 4, bookings: 3 },
    { d: '2026-11-23', users: 15, rides: 4, bookings: 4 },
  ],
};

export function sumPlatformSummary() {
  const values = Object.values(ORG_SUMMARY_COUNTS);
  return {
    organizations: DEMO_ORGANIZATIONS.length,
    members: values.reduce((sum, item) => sum + item.members, 0),
    rides: values.reduce((sum, item) => sum + item.rides, 0),
    activeRides: values.reduce((sum, item) => sum + item.activeRides, 0),
    bookings: values.reduce((sum, item) => sum + item.bookings, 0),
  };
}

export function sumPlatformGreenImpact() {
  const values = Object.values(ORG_GREEN_IMPACT);
  return {
    trips: values.reduce((sum, item) => sum + item.trips, 0),
    netFuelSavedLitres: Number(values.reduce((sum, item) => sum + item.netFuelSavedLitres, 0).toFixed(1)),
    netAvoidedCo2eKg: Number(values.reduce((sum, item) => sum + item.netAvoidedCo2eKg, 0).toFixed(1)),
    vehicleTripsAvoided: values.reduce((sum, item) => sum + item.vehicleTripsAvoided, 0),
    treesEquivalent: Number(values.reduce((sum, item) => sum + item.treesEquivalent, 0).toFixed(1)),
    energySavedKwh: values.reduce((sum, item) => sum + item.energySavedKwh, 0),
  };
}

export const ORGANIZATION_LEADERBOARD_METRICS = [
  { id: 'org-miet', ridesOffered: 42, ridesCompleted: 35, ratingAvg: 4.9, ratingCount: 140, netFuelSavedLitres: 94.2, netAvoidedCo2eKg: 226.1, costSavedInr: 9891 },
  { id: 'org-jammu', ridesOffered: 36, ridesCompleted: 30, ratingAvg: 4.8, ratingCount: 112, netFuelSavedLitres: 81.5, netAvoidedCo2eKg: 195.6, costSavedInr: 8558 },
  { id: 'org-gcet', ridesOffered: 30, ridesCompleted: 25, ratingAvg: 4.7, ratingCount: 92, netFuelSavedLitres: 68.4, netAvoidedCo2eKg: 164.2, costSavedInr: 7182 },
  { id: 'org-niet', ridesOffered: 24, ridesCompleted: 20, ratingAvg: 4.6, ratingCount: 78, netFuelSavedLitres: 54.3, netAvoidedCo2eKg: 130.3, costSavedInr: 5702 },
  { id: 'org-gmc', ridesOffered: 18, ridesCompleted: 15, ratingAvg: 4.3, ratingCount: 51, netFuelSavedLitres: 41.3, netAvoidedCo2eKg: 99.1, costSavedInr: 4337 },
] as const;

export const COMMUTER_LEADERBOARD_METRICS = [
  ['user-aarav', 16, 14, 4.9, 42, 38.6, 92.6, 4053],
  ['user-priya', 14, 12, 4.8, 36, 34.2, 82.1, 3591],
  ['user-rahul', 12, 10, 4.7, 31, 29.8, 71.5, 3129],
  ['user-neha', 11, 9, 4.6, 28, 27.1, 65.0, 2846],
  ['user-kunal', 10, 9, 4.8, 30, 25.8, 61.9, 2709],
  ['user-simran', 9, 8, 4.5, 24, 22.4, 53.8, 2352],
  ['user-rohit', 8, 7, 4.4, 21, 19.7, 47.3, 2069],
  ['user-ananya', 7, 6, 4.3, 18, 17.2, 41.3, 1806],
  ['user-vishal', 7, 6, 4.7, 23, 16.8, 40.3, 1764],
  ['user-mehak', 6, 5, 4.6, 19, 15.4, 36.9, 1617],
  ['user-aditya', 6, 5, 4.5, 17, 14.9, 35.7, 1565],
  ['user-diya', 5, 4, 4.4, 16, 13.2, 31.7, 1386],
  ['user-akash', 5, 4, 4.3, 15, 12.6, 30.2, 1323],
  ['user-nisha', 4, 3, 4.8, 12, 10.8, 25.9, 1134],
  ['user-manav', 4, 3, 4.2, 11, 9.7, 23.3, 1019],
] as const;

export function emptyOrgAnalyticsSeries() {
  const base = ORG_ANALYTICS_SERIES['org-miet'] || [];
  return base.map((day) => ({ d: day.d, users: 0, rides: 0, bookings: 0 }));
}

export function sumPlatformAnalyticsSeries() {
  const allSeries = Object.values(ORG_ANALYTICS_SERIES);
  const length = allSeries[0]?.length ?? 0;
  return Array.from({ length }, (_, idx) => ({
    d: allSeries[0][idx].d,
    users: allSeries.reduce((sum, s) => sum + (s[idx]?.users ?? 0), 0),
    rides: allSeries.reduce((sum, s) => sum + (s[idx]?.rides ?? 0), 0),
    bookings: allSeries.reduce((sum, s) => sum + (s[idx]?.bookings ?? 0), 0),
  }));
}
