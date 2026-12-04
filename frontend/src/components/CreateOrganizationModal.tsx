import { FormEvent, useState } from 'react';
import { Building2, Plus, X } from 'lucide-react';

import type { InviteResult } from './InviteMemberForm';
import { HubLocationField, type MapPoint } from './HubLocationField';
import { SetupLinkNotice } from './SetupLinkNotice';
import { apiJson } from '../lib/api';
import { ORG_EMAIL_ERROR, isValidOrgEmail } from '../lib/demo-data';

type Org = {
  id: string;
  name: string;
};

type CreateOrganizationModalProps = {
  onCreated?: () => void;
  triggerLabel?: string;
  triggerClassName?: string;
};

export function CreateOrganizationModal({ onCreated, triggerLabel, triggerClassName }: CreateOrganizationModalProps) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [existsNotice, setExistsNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hub, setHub] = useState('');
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [locationKey, setLocationKey] = useState(0);
  const [setupUrl, setSetupUrl] = useState<string | null>(null);
  const [setupMessage, setSetupMessage] = useState('');

  function closeModal() {
    setOpen(false);
    setNotice(null);
    setExistsNotice(null);
    setError(null);
    setSetupUrl(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    if (!hub.trim() || !point) {
      setError('Click the map to choose the organization location.');
      return;
    }
    const adminEmail = String(form.get('admin_email') || '').trim().toLowerCase();
    if (!isValidOrgEmail(adminEmail)) {
      setError(ORG_EMAIL_ERROR);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setExistsNotice(null);
    setSetupUrl(null);
    try {
      const org = await apiJson<Org>('/api/organizations', {
        method: 'POST',
        body: JSON.stringify({
          name: form.get('name'),
          logo_url: form.get('logo_url'),
          transport_hub: hub.trim(),
          transport_hub_lat: point.latitude,
          transport_hub_lng: point.longitude,
          status: 'active',
        }),
      });
      const adminName = String(form.get('admin_name') || '').trim();
      const adminPhone = String(form.get('admin_phone') || '').trim();
      const member = await apiJson<InviteResult>('/api/profiles', {
        method: 'POST',
        body: JSON.stringify({
          full_name: adminName,
          email: adminEmail,
          phone: adminPhone,
          organization_id: org.id,
          staff_role: 'moderator',
        }),
      });
      if (member.alreadyRegistered) {
        setNotice('Organization created.');
        setExistsNotice('That email already has an account.');
      } else if (member.setupUrl) {
        setNotice(null);
        setSetupMessage(
          member.emailSent
            ? `Organization created. A one-time registration link was emailed to ${adminEmail}.`
            : `Organization created. The email could not be sent, so share this one-time link with ${adminEmail}.`,
        );
        setSetupUrl(member.setupUrl);
      } else {
        setNotice(`Organization created. A unique invitation code was emailed to ${adminEmail}.`);
      }
      formEl.reset();
      setHub('');
      setPoint(null);
      setLocationKey((current) => current + 1);
      onCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the organization.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={triggerClassName || "btn btn-p flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-4 py-2 rounded-xl transition-colors"}
        onClick={() => setOpen(true)}
      >
        <Plus size={16} />
        {triggerLabel || 'Create organization'}
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-organization-title"
        >
          <div className="card max-h-[90vh] w-full max-w-3xl overflow-y-auto p-5 shadow-lg">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="create-organization-title" className="text-lg font-semibold text-slate-900">
                  Create organization
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Search or click the map to place the campus, then add the organization
                  administrator. They receive a one-time link to choose a password.
                </p>
              </div>
              <button type="button" className="btn" aria-label="Close" onClick={closeModal}>
                <X size={16} />
              </button>
            </div>
            {setupUrl ? (
              <SetupLinkNotice message={setupMessage} url={setupUrl} />
            ) : null}
            {notice ? (
              <p className="mb-3 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900">
                {notice}
              </p>
            ) : null}
            {existsNotice ? (
              <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {existsNotice}
              </p>
            ) : null}
            {error ? (
              <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            ) : null}
            <form onSubmit={(event) => void submit(event)} className="grid gap-3">
              <input className="inp" name="name" required placeholder="Organization name" />
              <input
                className="inp"
                name="logo_url"
                type="url"
                placeholder="Organization logo URL (optional)"
              />
              <HubLocationField
                key={locationKey}
                hub={hub}
                onHubChange={setHub}
                point={point}
                onPointChange={setPoint}
              />
              <input
                className="inp"
                name="admin_name"
                required
                placeholder="Organization admin name"
              />
              <input
                className="inp"
                name="admin_phone"
                required
                placeholder="Organization admin mobile number"
              />
              <input
                className="inp"
                name="admin_email"
                type="email"
                required
                placeholder="firstname.lastname@orgname.in"
              />
              <button className="btn btn-p" type="submit" disabled={busy}>
                {busy ? 'Creating…' : 'Create organization'}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
