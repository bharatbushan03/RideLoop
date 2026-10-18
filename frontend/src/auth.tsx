import {
  createContext,
  useContext,
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { apiBase, apiJson } from './lib/api';
import { supabase } from './lib/supabase';

export type AdminSession = {
  id: string;
  role: string;
  organizationId: string | null;
  name: string;
  email: string;
  devOpen?: boolean;
};

const AdminContext = createContext<AdminSession | null>(null);

export function useAdmin() {
  return useContext(AdminContext);
}

/** Local only. Leave unset in production so the dashboard requires a real admin session. */
export const adminDevOpen = import.meta.env.VITE_ADMIN_DEV_OPEN === 'true';

export type SignInAudience = 'both' | 'platform' | 'organization';

type AdminLoginResponse = {
  session: {
    access_token: string;
    refresh_token: string;
  };
};

const openAdmin: AdminSession = {
  id: 'local',
  role: 'admin',
  organizationId: null,
  name: 'Platform admin',
  email: 'Local dashboard',
  devOpen: true,
};

export function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [admin, setAdmin] = useState<AdminSession | null>(adminDevOpen ? openAdmin : null);
  const [ready, setReady] = useState(adminDevOpen);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (adminDevOpen) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      if (!data.session) {
        setReady(true);
        return;
      }
      try {
        const me = await apiJson<AdminSession>('/api/me');
        if (active) setAdmin({ ...me, devOpen: false });
      } catch {
        if (active) setAdmin(null);
      } finally {
        if (active) setReady(true);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setAdmin(null);
        setReady(true);
      }
    });
    const onExpired = () => {
      setExpired(true);
      setAdmin(null);
      void supabase.auth.signOut();
    };
    window.addEventListener('rideloop-session-expired', onExpired);
    return () => {
      active = false;
      listener.subscription.unsubscribe();
      window.removeEventListener('rideloop-session-expired', onExpired);
    };
  }, []);

  if (!ready) {
    return <p style={{ padding: 24, color: '#94a3b8' }}>Checking your session…</p>;
  }
  if (!admin) {
    const audience: SignInAudience = location.pathname.startsWith('/org/')
      ? 'organization'
      : 'platform';
    const next = `${location.pathname}${location.search}`;
    const params = new URLSearchParams({ audience, next });
    if (expired) params.set('expired', '1');
    return <Navigate to={`/sign-in?${params.toString()}`} replace />;
  }
  if (!admin.devOpen && admin.role === 'moderator' && !admin.organizationId) {
    return (
      <p style={{ padding: 24 }}>
        This account is an organization admin, but it is not assigned to an organization yet.
      </p>
    );
  }
  if (!admin.devOpen && admin.role === 'moderator' && admin.organizationId) {
    const own = `/org/${admin.organizationId}`;
    const path = location.pathname;
    const allowed = path === own || path.startsWith(`${own}/`);
    if (!allowed) return <Navigate to={own} replace />;
  }
  return <AdminContext.Provider value={admin}>{children}</AdminContext.Provider>;
}

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/admin';
  if (value.startsWith('/sign-in') || value.startsWith('/login')) return '/admin';
  return value;
}

function destinationForAdmin(admin: AdminSession, next: string): string {
  if (admin.role === 'moderator' && admin.organizationId) {
    return `/org/${admin.organizationId}`;
  }
  return next;
}

export function SignInPage({ audience = 'both' }: { audience?: SignInAudience }) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const requestedAudience = params.get('audience');
  const displayAudience: SignInAudience =
    requestedAudience === 'platform' || requestedAudience === 'organization'
      ? requestedAudience
      : audience;
  const next = safeNext(params.get('next'));
  const expired = params.get('expired') === '1';
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    if (adminDevOpen) {
      navigate('/admin', { replace: true });
      return () => {
        active = false;
      };
    }

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        if (!data.session) {
          setChecking(false);
          return;
        }
        try {
          const admin = await apiJson<AdminSession>('/api/me');
          if (active) navigate(destinationForAdmin(admin, next), { replace: true });
        } catch {
          await supabase.auth.signOut();
          if (active) setChecking(false);
        }
      })
      .catch(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [navigate, next]);

  if (checking) {
    return <p style={{ padding: 24, color: '#94a3b8' }}>Checking your session…</p>;
  }

  return (
    <SignIn
      audience={displayAudience}
      expired={expired}
      onSignedIn={(admin) => navigate(destinationForAdmin(admin, next), { replace: true })}
    />
  );
}

function SignIn({
  audience,
  expired,
  onSignedIn,
}: {
  audience: SignInAudience;
  expired: boolean;
  onSignedIn: (admin: AdminSession) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await apiJson<AdminLoginResponse>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const { error: sessionError } = await supabase.auth.setSession(response.session);
      if (sessionError) throw sessionError;

      const admin = await apiJson<AdminSession>('/api/me');
      onSignedIn({ ...admin, devOpen: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  const title =
    audience === 'platform'
      ? 'Platform admin sign-in'
      : audience === 'organization'
        ? 'Organization admin sign-in'
        : 'Admin workspace sign-in';
  const description =
    audience === 'platform'
      ? 'Sign in to manage every organization and the full RideLoop platform.'
      : audience === 'organization'
        ? 'Sign in to manage members, rides, and bookings for your organization.'
        : 'Platform admins and organization admins use the same secure sign-in.';

  return (
    <form onSubmit={(event) => void submit(event)} style={card}>
      <p style={eyebrow}>RIDELOOP ADMIN</p>
      <h1 style={{ marginTop: 0, marginBottom: 8 }}>{title}</h1>
      <p style={{ color: '#94a3b8', lineHeight: 1.5 }}>{description}</p>
      <p style={notice}>
        Admin access is invitation-only. Use the email and password assigned to your authorized
        admin account.
      </p>
      {expired ? (
        <p style={{ color: '#fcd34d' }}>Your session expired. Request a new sign-in link.</p>
      ) : null}
      <input
        type="email"
        required
        placeholder="Email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        style={field}
      />
      <input
        type="password"
        required
        placeholder="Password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        style={field}
        autoComplete="current-password"
      />
      {error && <p style={{ color: '#fca5a5' }}>{error}</p>}
      <button type="submit" disabled={busy} style={button}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
      <p style={footerText}>
        There is no public admin registration. Platform and organization admins are created by
        invitation or platform bootstrap.
      </p>
    </form>
  );
}

async function redeemInvitation(email: string, code: string) {
  const response = await fetch(`${apiBase}/api/auth/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Could not redeem the invitation.');
  const { error } = await supabase.auth.verifyOtp({
    token_hash: payload.token_hash,
    type: payload.type || 'magiclink',
  });
  if (error) throw new Error(error.message);
}

export function JoinPage() {
  const params = new URLSearchParams(window.location.search);
  const [email, setEmail] = useState(params.get('email') || '');
  const [code, setCode] = useState(params.get('code') || '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await redeemInvitation(email.trim(), code.trim());
      window.location.assign('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={card}>
      <h1 style={{ marginTop: 0 }}>First sign-in</h1>
      <p style={{ color: '#94a3b8' }}>
        Enter the invitation code from your email. You only do this once. Later sign-ins use your
        email alone.
      </p>
      <input
        type="email"
        required
        placeholder="Email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        style={field}
      />
      <input
        required
        placeholder="Invitation code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        style={field}
      />
      {error && <p style={{ color: '#fca5a5' }}>{error}</p>}
      <button type="submit" disabled={busy} style={button}>
        {busy ? 'Please wait…' : 'Sign in'}
      </button>
    </form>
  );
}

const card: CSSProperties = {
  maxWidth: 420,
  margin: '12vh auto',
  padding: 24,
  borderRadius: 16,
  background: '#0f172a',
  color: '#e2e8f0',
  border: '1px solid rgba(255,255,255,0.08)',
};

const eyebrow: CSSProperties = {
  margin: 0,
  color: '#5eead4',
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: '0.12em',
};

const notice: CSSProperties = {
  margin: '16px 0',
  padding: '10px 12px',
  borderRadius: 8,
  background: 'rgba(13,148,136,0.12)',
  color: '#99f6e4',
  fontSize: 13,
  lineHeight: 1.45,
};

const footerText: CSSProperties = {
  margin: '16px 0 0',
  color: '#94a3b8',
  fontSize: 13,
  lineHeight: 1.45,
};

const field: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  marginBottom: 12,
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid rgba(255,255,255,0.12)',
  background: '#020617',
  color: '#e2e8f0',
};

const button: CSSProperties = {
  padding: '10px 14px',
  borderRadius: 8,
  border: 0,
  background: '#0d9488',
  color: 'white',
  fontWeight: 600,
  cursor: 'pointer',
};
