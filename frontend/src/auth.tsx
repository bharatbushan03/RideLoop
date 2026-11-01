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

import { AuthLayout, AuthLoading } from './components/AuthLayout';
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

/** Local Vite dev server only. A production build ignores this flag. */
export const adminDevOpen =
  import.meta.env.DEV && import.meta.env.VITE_ADMIN_DEV_OPEN === 'true';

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
    window.addEventListener('greencommute-session-expired', onExpired);
    return () => {
      active = false;
      listener.subscription.unsubscribe();
      window.removeEventListener('greencommute-session-expired', onExpired);
    };
  }, []);

  if (!ready) {
    return <AuthLoading message="Checking your session" />;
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
    return <AuthLoading message="Checking your session" />;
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

  const subtitle =
    audience === 'platform'
      ? 'Platform administrator'
      : audience === 'organization'
        ? 'Organization administrator'
        : undefined;

  return (
    <AuthLayout title="Sign in" subtitle={subtitle}>
      {expired ? (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Your session expired. Sign in again to continue.
        </p>
      ) : null}
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Email</span>
          <input
            className="inp"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Password</span>
          <input
            className="inp"
            type="password"
            required
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="btn btn-p w-full justify-center py-2.5 font-semibold disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-6 text-center text-xs text-slate-500">
        Access is by invitation only. Contact your administrator if you need an account.
      </p>
    </AuthLayout>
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

type RoleHint = 'rider' | 'driver' | 'both';

const ROLE_OPTIONS: { value: RoleHint; label: string; hint: string }[] = [
  { value: 'rider', label: 'Rider', hint: 'Find and book rides' },
  { value: 'driver', label: 'Driver', hint: 'Offer rides to others' },
  { value: 'both', label: 'Both', hint: 'Ride and drive when it suits you' },
];

function RoleHintPicker({
  roleHint,
  onChange,
}: {
  roleHint: RoleHint;
  onChange: (value: RoleHint) => void;
}) {
  return (
    <fieldset style={{ border: 0, margin: '0 0 12px', padding: 0 }}>
      <legend style={{ color: '#94a3b8', fontSize: 13, marginBottom: 8 }}>I want to</legend>
      <div style={{ display: 'grid', gap: 8 }}>
        {ROLE_OPTIONS.map((option) => {
          const selected = roleHint === option.value;
          return (
            <label
              key={option.value}
              style={{
                display: 'block',
                padding: '10px 12px',
                borderRadius: 8,
                border: `1px solid ${selected ? '#0d9488' : 'rgba(255,255,255,0.12)'}`,
                background: selected ? 'rgba(13,148,136,0.15)' : '#020617',
                cursor: 'pointer',
              }}
            >
              <input
                type="radio"
                name="roleHint"
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                style={{ marginRight: 8 }}
              />
              <span style={{ fontWeight: 600 }}>{option.label}</span>
              <span style={{ color: '#94a3b8', marginLeft: 6 }}>— {option.hint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function JoinPage() {
  const params = new URLSearchParams(window.location.search);
  const [step, setStep] = useState<'role' | 'code' | 'profile' | 'done'>('role');
  const [email, setEmail] = useState(params.get('email') || '');
  const [code, setCode] = useState(params.get('code') || '');
  const [fullName, setFullName] = useState('');
  const [roleHint, setRoleHint] = useState<RoleHint>('rider');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await redeemInvitation(email.trim(), code.trim());
      const { data } = await supabase.auth.getSession();
      const metaName = data.session?.user.user_metadata?.full_name;
      if (typeof metaName === 'string' && metaName.trim()) {
        setFullName(metaName.trim());
      }
      setStep('profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify the invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function submitProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson('/api/mobile/profile', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          roleHint,
        }),
      });
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finish registration.');
    } finally {
      setBusy(false);
    }
  }

  if (step === 'done') {
    return (
      <div style={card}>
        <h1 style={{ marginTop: 0 }}>You&apos;re all set</h1>
        <p style={{ color: '#94a3b8', lineHeight: 1.5 }}>
          Your profile is ready. Open the GreenCommute mobile app and sign in with{' '}
          <strong>{email}</strong> to start {roleHint === 'driver' ? 'offering' : 'finding'} rides.
        </p>
      </div>
    );
  }

  if (step === 'profile') {
    return (
      <form onSubmit={(event) => void submitProfile(event)} style={card}>
        <p style={eyebrow}>GREENCOMMUTE</p>
        <h1 style={{ marginTop: 0 }}>Complete registration</h1>
        <p style={{ color: '#94a3b8', lineHeight: 1.5 }}>
          Confirm your name to finish. You selected{' '}
          <strong>{ROLE_OPTIONS.find((option) => option.value === roleHint)?.label}</strong>.
        </p>
        <input
          required
          placeholder="Full name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          style={field}
        />
        <button
          type="button"
          style={{ ...button, background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', marginBottom: 12 }}
          onClick={() => setStep('role')}
        >
          Change rider / driver choice
        </button>
        {error && <p style={{ color: '#fca5a5' }}>{error}</p>}
        <button type="submit" disabled={busy} style={button}>
          {busy ? 'Saving…' : 'Finish registration'}
        </button>
      </form>
    );
  }

  if (step === 'code') {
    return (
      <form onSubmit={(event) => void submitCode(event)} style={card}>
        <p style={eyebrow}>GREENCOMMUTE</p>
        <h1 style={{ marginTop: 0 }}>Accept your invitation</h1>
        <p style={{ color: '#94a3b8', lineHeight: 1.5 }}>
          Enter the invitation code from your email, then confirm your name.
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
        <button
          type="button"
          style={{
            ...button,
            background: 'transparent',
            border: '1px solid rgba(255,255,255,0.2)',
            marginBottom: 12,
          }}
          onClick={() => setStep('role')}
        >
          Back
        </button>
        {error ? <p style={{ color: '#fca5a5' }}>{error}</p> : null}
        <button type="submit" disabled={busy} style={button}>
          {busy ? 'Please wait…' : 'Continue'}
        </button>
      </form>
    );
  }

  return (
    <div style={card}>
      <p style={eyebrow}>GREENCOMMUTE</p>
      <h1 style={{ marginTop: 0 }}>How will you use GreenCommute?</h1>
      <p style={{ color: '#94a3b8', lineHeight: 1.5 }}>
        Choose this first. You&apos;ll enter your invitation code on the next step.
      </p>
      <RoleHintPicker roleHint={roleHint} onChange={setRoleHint} />
      <button type="button" style={button} onClick={() => setStep('code')}>
        Continue
      </button>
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

const eyebrow: CSSProperties = {
  margin: 0,
  color: '#5eead4',
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: '0.12em',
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
