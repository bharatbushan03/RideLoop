import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

import { useAdmin } from '../auth';
import { apiJson } from '../lib/api';
import { getOrgEmailError, isValidOrgEmail } from '../lib/demo-data';

type Org = { id: string; name: string };

export type InviteResult = {
  alreadyRegistered: boolean;
  emailSent: boolean;
  code?: string;
  setupUrl?: string;
  profile: { email: string };
};

type InviteMemberFormProps = {
  onSuccess?: (result: InviteResult) => void;
  onError?: (message: string) => void;
  compact?: boolean;
};

export function InviteMemberForm({ onSuccess, onError, compact }: InviteMemberFormProps) {
  const admin = useAdmin();
  const { orgId: routeOrgId } = useParams();
  const platformAdmin = admin?.role === 'admin';
  const scopedOrgId = routeOrgId || admin?.organizationId || '';
  const [staffRole, setStaffRole] = useState<'user' | 'moderator' | 'admin'>('user');
  const [selectedOrgId, setSelectedOrgId] = useState(scopedOrgId);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [busy, setBusy] = useState(false);

  const needsOrganization = staffRole !== 'admin';
  const showOrganizationPicker = needsOrganization && platformAdmin && !routeOrgId;
  const activeOrgId = routeOrgId || (showOrganizationPicker ? selectedOrgId : scopedOrgId);

  useEffect(() => {
    if (!showOrganizationPicker) return;
    let cancelled = false;
    apiJson<Org[] | { rows: Org[] }>('/api/organizations')
      .then((payload) => {
        if (cancelled) return;
        setOrgs(Array.isArray(payload) ? payload : payload.rows);
      })
      .catch(() => {
        if (!cancelled) setOrgs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [showOrganizationPicker]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    try {
      const organizationId = needsOrganization
        ? String(form.get('organization_id') || scopedOrgId || '').trim()
        : '';
      if (needsOrganization && !organizationId) {
        throw new Error('Choose an organization for this member.');
      }
      const email = String(form.get('email') || '').trim().toLowerCase();
      if (!isValidOrgEmail(email, organizationId || undefined)) {
        throw new Error(getOrgEmailError(organizationId || undefined));
      }
      const result = await apiJson<InviteResult>('/api/profiles', {
        method: 'POST',
        body: JSON.stringify({
          full_name: form.get('full_name'),
          email,
          phone: form.get('phone'),
          staff_role: staffRole,
          organization_id: organizationId || undefined,
        }),
      });
      onSuccess?.(result);
      formEl.reset();
      setStaffRole('user');
      setSelectedOrgId(scopedOrgId);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not add the member.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`grid gap-3 ${compact ? '' : 'md:grid-cols-2'}`}>
      <label className={`text-sm font-medium text-slate-700 ${compact ? '' : 'md:col-span-2'}`}>
        User type
        <select
          className="inp mt-1"
          value={staffRole}
          onChange={(event) => setStaffRole(event.target.value as typeof staffRole)}
        >
          <option value="user">Member</option>
          <option value="moderator">Organization admin</option>
          {platformAdmin && !routeOrgId ? <option value="admin">Super admin (platform)</option> : null}
        </select>
      </label>
      {showOrganizationPicker ? (
        <label className={`text-sm font-medium text-slate-700 ${compact ? '' : 'md:col-span-2'}`}>
          Organization
          <select
            className="inp mt-1"
            name="organization_id"
            required
            value={selectedOrgId}
            onChange={(event) => setSelectedOrgId(event.target.value)}
          >
            <option value="" disabled>
              Choose organization
            </option>
            {orgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {!showOrganizationPicker && needsOrganization && scopedOrgId ? (
        <p className="text-sm text-slate-500 md:col-span-2">
          Organization is set to this workspace. Rider or driver is chosen when they complete
          registration.
        </p>
      ) : null}
      {staffRole === 'admin' ? (
        <p className="text-sm text-slate-500 md:col-span-2">
          Platform admins are not tied to a single organization.
        </p>
      ) : null}
      <input className="inp" name="full_name" required placeholder="Full name" />
      <input
        className="inp"
        name="email"
        type="email"
        required
        placeholder={activeOrgId === 'org-miet' ? 'firstname.lastname@mietjammu.in' : 'firstname.lastname@orgname.in'}
      />
      <input className="inp" name="phone" required placeholder="Mobile number" />
      <button
        className={`btn btn-p ${compact ? '' : 'md:col-span-2'}`}
        type="submit"
        disabled={busy}
      >
        {busy ? 'Sending…' : 'Send invitation'}
      </button>
    </form>
  );
}
