import {
  createContext,
  useContext,
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';

import { supabase, supabaseConfigured } from './lib/supabase';

export type AdminSession = {
  id: string;
  role: string;
  organizationId: string | null;
  name: string;
  email: string;
};

const AdminContext = createContext<AdminSession | null>(null);

export function useAdmin() {
  return useContext(AdminContext);
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setAdmin(null);
      setError(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    Promise.all([
      supabase.rpc('user_role'),
      supabase
        .from('profiles')
        .select('full_name, email, organization_id')
        .eq('id', session.user.id)
        .maybeSingle(),
    ])
      .then(([roleResult, profileResult]) => {
        if (roleResult.error) throw new Error(roleResult.error.message);
        if (profileResult.error) throw new Error(profileResult.error.message);
        const role = String(roleResult.data || 'user');
        if (role !== 'admin' && role !== 'moderator') {
          throw new Error(
            'This account is not an admin. Add a user_roles row with role admin or moderator.',
          );
        }
        const profile = profileResult.data;
        return {
          id: session.user.id,
          role,
          organizationId: profile?.organization_id ?? null,
          name: profile?.full_name || profile?.email || session.user.email || 'Admin',
          email: profile?.email || session.user.email || '',
        } satisfies AdminSession;
      })
      .then((body) => {
        if (!cancelled) setAdmin(body);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not open the admin session.');
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (!supabaseConfigured) {
    return (
      <Gate
        title="Admin API is not configured"
        body="Copy frontend/.env.example to frontend/.env and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the same project the mobile app uses."
      />
    );
  }
  if (session === undefined) return <Gate title="Loading…" body="" />;
  if (!session) return <SignIn />;
  if (error) {
    return (
      <Gate
        title="Access denied"
        body={error}
        action="Sign out"
        onAction={() => supabase.auth.signOut()}
      />
    );
  }
  if (!admin) return <Gate title="Checking access…" body="" />;
  return <AdminContext.Provider value={admin}>{children}</AdminContext.Provider>;
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: otpError } = await supabase.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (otpError) {
      setError(otpError.message);
      return;
    }
    setSent(true);
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'email',
    });
    setBusy(false);
    if (verifyError) setError(verifyError.message);
  }

  return (
    <form onSubmit={sent ? verify : sendCode} style={card}>
      <h1 style={{ marginTop: 0 }}>RideLoop Admin</h1>
      <p style={{ color: '#94a3b8' }}>
        Sign in with the same email you use in the app. The account needs an admin or moderator
        role.
      </p>
      <input
        type="email"
        required
        placeholder="Email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        style={field}
      />
      {sent && (
        <input
          required
          inputMode="numeric"
          placeholder="Email code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          style={field}
        />
      )}
      {error && <p style={{ color: '#fca5a5' }}>{error}</p>}
      <button type="submit" disabled={busy} style={button}>
        {busy ? 'Please wait…' : sent ? 'Verify code' : 'Email me a code'}
      </button>
    </form>
  );
}

function Gate({
  title,
  body,
  action,
  onAction,
}: {
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div style={card}>
      <h1 style={{ marginTop: 0 }}>{title}</h1>
      {body && <p style={{ color: '#94a3b8' }}>{body}</p>}
      {action && onAction && (
        <button type="button" onClick={onAction} style={button}>
          {action}
        </button>
      )}
    </div>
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
