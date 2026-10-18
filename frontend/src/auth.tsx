import {
  createContext,
  useContext,
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Navigate, useLocation } from 'react-router-dom';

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
    return (
      <SignIn
        expired={expired}
        onSignedIn={(session) => {
          setExpired(false);
          setAdmin(session);
        }}
      />
    );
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

function SignIn({
  expired,
  onSignedIn,
}: {
  expired: boolean;
  onSignedIn: (admin: AdminSession) => void;
}) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (signInError) {
      setError(signInError.message);
      return;
    }
    setSent(true);
  }

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!session) return;
      try {
        const me = await apiJson<AdminSession>('/api/me');
        onSignedIn({ ...me, devOpen: false });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'This account is not an admin.');
        await supabase.auth.signOut();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [onSignedIn]);

  return (
    <form onSubmit={(event) => void submit(event)} style={card}>
      <h1 style={{ marginTop: 0 }}>RideLoop Admin</h1>
      <p style={{ color: '#94a3b8' }}>
        Sign in with the email that has a platform or organization admin role. RideLoop uses an
        email link, not a password. First-time members still use the invitation link.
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
      {error && <p style={{ color: '#fca5a5' }}>{error}</p>}
      {sent && <p style={{ color: '#99f6e4' }}>Check your email and open the sign-in link.</p>}
      <button type="submit" disabled={busy} style={button}>
        {busy ? 'Sending…' : 'Email me a sign-in link'}
      </button>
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
