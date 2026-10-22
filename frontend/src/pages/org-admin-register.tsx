import { FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { AuthLayout } from '../components/AuthLayout';
import { apiJson } from '../lib/api';
import { supabase } from '../lib/supabase';

type AdminLoginResponse = {
  session: {
    access_token: string;
    refresh_token: string;
  };
};

type AdminSession = {
  role: string;
  organizationId: string | null;
};

export function OrgAdminRegisterPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const email = params.get('email')?.trim() ?? '';
  const token = params.get('token')?.trim() ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const linkReady = email.includes('@') && token.length >= 20;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setError('Choose a password of at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Those passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiJson('/api/auth/org-admin/password', {
        method: 'POST',
        body: JSON.stringify({ email, token, password }),
      });
      const response = await apiJson<AdminLoginResponse>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const { error: sessionError } = await supabase.auth.setSession(response.session);
      if (sessionError) throw sessionError;
      const admin = await apiJson<AdminSession>('/api/me');
      const destination =
        admin.role === 'moderator' && admin.organizationId
          ? `/org/${admin.organizationId}`
          : '/admin';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Create your password"
      subtitle="This link works once. Your email is already filled in."
    >
      {linkReady ? (
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Email</span>
            <input className="inp" type="email" value={email} readOnly aria-readonly="true" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Password</span>
            <input
              className="inp"
              type="password"
              required
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Confirm password</span>
            <input
              className="inp"
              type="password"
              required
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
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
            {busy ? 'Saving…' : 'Create password'}
          </button>
        </form>
      ) : (
        <p className="text-sm text-slate-600">
          This registration link is incomplete. Open the link from your invitation email.
        </p>
      )}
    </AuthLayout>
  );
}
