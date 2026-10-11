import express from 'express';
import supabase from './lib/supabase';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import cors from 'cors';

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Organizations endpoints
app.get('/api/organizations', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error('Error fetching organizations:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/organizations/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .eq('id', req.params.id)
      .single();
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const createOrganization = async (req, res) => {
  try {
    const { name, status = 'active', transport_hub, transport_hub_lat, transport_hub_lng } = req.body;
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof transport_hub !== 'string' ||
      !transport_hub.trim() ||
      typeof transport_hub_lat !== 'number' ||
      typeof transport_hub_lng !== 'number' ||
      transport_hub_lat < -90 ||
      transport_hub_lat > 90 ||
      transport_hub_lng < -180 ||
      transport_hub_lng > 180
    ) {
      return res.status(400).json({
        error: 'Name, location, latitude, and longitude are required.',
      };

      app.post('/api/organizations', createOrganization);
      app.post('/api/organizations/create', createOrganization);
    }
    const { data, error } = await supabase
      .from('organizations')
      .insert({
        name: name.trim(),
        status,
        transport_hub: transport_hub.trim(),
        transport_hub_lat,
        transport_hub_lng,
        config: { location: transport_hub.trim() },
      })
      .select()
      .single();
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/organizations/:id', async (req, res) => {
  try {
    const { status, config } = req.body;
    const { data, error } = await supabase
      .from('organizations')
      .update({ status, config })
      .eq('id', req.params.id)
      .select()
      .single();
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Profiles endpoints
app.get('/api/profiles', async (req, res) => {
  try {
    const orgFilter = req.query.org;
    let query = supabase.from('profiles').select('*');
    
    if (orgFilter) {
      query = query.eq('organization_id', orgFilter);
    }
    
    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/profiles', async (req, res) => {
  try {
    const { full_name, email, phone, organization_id } = req.body;
    const name = typeof full_name === 'string' ? full_name.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const organizationId = typeof organization_id === 'string' ? organization_id.trim() : '';
    if (!name || !normalizedEmail || !organizationId) {
      return res.status(400).json({ error: 'Name, email, and organization are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    const { data: organization, error: organizationError } = await supabase
      .from('organizations')
      .select('id')
      .eq('id', organizationId)
      .maybeSingle();
    if (organizationError) throw organizationError;
    if (!organization) {
      return res.status(404).json({ error: 'Organization not found.' });
    }

    const { data: existing, error: existingError } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const { data, error } = await supabase
      .from('profiles')
      .insert({
        full_name: name,
        email: normalizedEmail,
        phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
        organization_id: organizationId,
        role_hint: 'rider',
        account_status: 'invited',
      })
      .select('*')
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    console.error('Error creating profile:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/profiles/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', req.params.id)
      .single();
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rides endpoints
app.get('/api/rides', async (req, res) => {
  try {
    const orgFilter = req.query.org;
    let query = supabase.from('rides').select('*');
    
    if (orgFilter) {
      query = query.eq('organization_id', orgFilter);
    }
    
    const { data, error } = await query.order('departure_time', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Ride requests endpoints
app.get('/api/ride-requests', async (req, res) => {
  try {
    const orgFilter = req.query.org;
    let query = supabase.from('ride_requests').select('*, ride:rides(*)');
    
    if (orgFilter) {
      query = query.eq('organization_id', orgFilter);
    }
    
    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admins endpoints
app.get('/api/admins', async (req, res) => {
  try {
    const orgFilter = req.query.org;
    let query = supabase.from('profiles').select('*').eq('role_hint', 'admin');
    
    if (orgFilter) {
      query = query.eq('organization_id', orgFilter);
    }
    
    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reports endpoints
app.get('/api/reports', async (req, res) => {
  try {
    const orgFilter = req.query.org;
    let query = supabase.from('reports').select('*, reporter:profiles(*)');
    
    if (orgFilter) {
      query = query.eq('organization_id', orgFilter);
    }
    
    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Analytics endpoints
app.get('/api/analytics', async (req, res) => {
  try {
    const orgFilter = req.query.org;
    
    // Get organization stats
    let orgQuery = supabase.from('organizations').select('*');
    if (orgFilter) {
      orgQuery = orgQuery.eq('id', orgFilter);
    }
    
    const { data: orgs, error: orgError } = await orgQuery;
    
    if (orgError) throw orgError;
    
    // Get ride counts per organization
    let ridesQuery = supabase.from('rides').select('organization_id, status');
    if (orgFilter) {
      ridesQuery = ridesQuery.eq('organization_id', orgFilter);
    }
    
    const { data: rides, error: ridesError } = await ridesQuery;
    
    if (ridesError) throw ridesError;
    
    // Calculate stats
    const series = [];
    const orgBars = [];
    
    // Mock data calculation based on organizations
    const organizations = orgs || [];
    
    organizations.forEach((org, index) => {
      const orgRides = rides.filter(r => r.organization_id === org.id);
      const activeRides = orgRides.filter(r => r.status === 'active').length;
      const totalBookings = Math.floor(Math.random() * 5000) + 1000;
      
      series.push({
        d: new Date(Date.now() - index * 86400000).toISOString().split('T')[0],
        users: Math.floor(Math.random() * 1000) + 100,
        rides: activeRides,
        bookings: totalBookings,
        completed: Math.floor(Math.random() * activeRides),
        cancelled: Math.floor(Math.random() * activeRides / 2),
      });
      
      orgBars.push({
        name: org.name,
        rides: activeRides,
        bookings: totalBookings,
      });
    });
    
    res.json({ series, orgBars });
  } catch (err) {
    console.error('Error fetching analytics:', err);
    res.status(500).json({ error: err.message });
  }
});

// Bookings endpoints (using ride_requests)
app.get('/api/bookings', async (req, res) => {
  try {
    const orgFilter = req.query.org;
    let query = supabase.from('ride_requests').select('*, ride:rides(*)');
    
    if (orgFilter) {
      query = query.eq('organization_id', orgFilter);
    }
    
    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Super Admin: Platform-wide endpoints
app.get('/api/platform/audit-logs', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('admin_audit_logs')
      .select('*, actor:profiles!actor_id(full_name)')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/platform/settings', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('pilot_config')
      .select('*');
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/platform/settings', async (req, res) => {
  try {
    const { key, value } = req.body;
    const { data, error } = await supabase
      .from('pilot_config')
      .upsert({ key, value })
      .select()
      .single();
    
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start server
app.listen(port, () => {
  console.log(`RideLoop API server running at http://localhost:${port}`);
  console.log(`Environment: ${process.env.APP_ENV || 'development'}`);
});

export default app;