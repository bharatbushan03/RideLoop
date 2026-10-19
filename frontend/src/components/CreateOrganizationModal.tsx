import { FormEvent, useState } from 'react';
import { Building2, X } from 'lucide-react';

import type { InviteResult } from './InviteMemberForm';
import { apiJson } from '../lib/api';

type Org = {
  id: string;
  name: string;
};

type CreateOrganizationModalProps = {
  onCreated?: () => void;
};

export function CreateOrganizationModal({ onCreated }: CreateOrganizationModalProps) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [existsNotice, setExistsNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function closeModal() {
    setOpen(false);
    setNotice(null);
    setExistsNotice(null);
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError(null);
    setNotice(null);
    setExistsNotice(null);
    try {
      const org = await apiJson<Org>('/api/organizations', {
        method: 'POST',
        body: JSON.stringify({
          name: form.get('name'),
          transport_hub: form.get('transport_hub'),
          transport_hub_lat: form.get('transport_hub_lat'),
          transport_hub_lng: form.get('transport_hub_lng'),
          status: 'active',
        }),
      });
      const adminEmail = String(form.get('admin_email') || '').trim();
      const adminName = String(form.get('admin_name') || '').trim();
      if (adminEmail && adminName) {
        const member = await apiJson<InviteResult>('/api/profiles', {
          method: 'POST',
          body: JSON.stringify({
            full_name: adminName,
            email: adminEmail,
            organization_id: org.id,
            staff_role: 'moderator',
          }),
        });
        if (member.alreadyRegistered) {
          setNotice('Organization created.');
          setExistsNotice('User already exists.');
        } else {
          setNotice('Organization created. Invite sent via email.');
        }
      } else {
        setNotice('Organization created.');
      }
      formEl.reset();
      onCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the organization.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-p" onClick={() => setOpen(true)}>
        <Building2 size={16} />
        Create organization
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-organization-title"
        >
          <div className="card w-full max-w-lg p-5 shadow-lg">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="create-organization-title" className="text-lg font-semibold text-slate-900">
                  Create organization
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Add a campus or company. Optionally invite its first organization admin by email.
                </p>
              </div>
              <button type="button" className="btn" aria-label="Close" onClick={closeModal}>
                <X size={16} />
              </button>
            </div>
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
              <input className="inp" name="transport_hub" required placeholder="Campus or hub" />
              <input className="inp" name="transport_hub_lat" required placeholder="Latitude" />
              <input className="inp" name="transport_hub_lng" required placeholder="Longitude" />
              <input className="inp" name="admin_name" placeholder="First organization admin name (optional)" />
              <input
                className="inp"
                name="admin_email"
                type="email"
                placeholder="First organization admin email (optional)"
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
