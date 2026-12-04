import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { useParams } from 'react-router-dom';

import { useAdmin } from '../auth';
import { InviteMemberForm } from './InviteMemberForm';
import { SetupLinkNotice } from './SetupLinkNotice';

export function AdminRoleBadge() {
  const admin = useAdmin();

  const label =
    admin?.role === 'admin'
      ? 'Super admin'
      : admin?.role === 'moderator'
        ? 'Organization admin'
        : 'Member';

  const badgeClass =
    admin?.role === 'admin'
      ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
      : admin?.role === 'moderator'
        ? 'border-teal-200 bg-teal-50 text-teal-800'
        : 'border-slate-200 bg-slate-100 text-slate-700';

  return (
    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${badgeClass}`}>
      {label}
    </span>
  );
}

type InviteMemberModalProps = {
  onInvited?: () => void;
  triggerLabel?: string;
  triggerClassName?: string;
};

export function InviteMemberModal({ onInvited, triggerLabel, triggerClassName }: InviteMemberModalProps) {
  const { orgId } = useParams();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [existsNotice, setExistsNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setupUrl, setSetupUrl] = useState<string | null>(null);
  const [setupMessage, setSetupMessage] = useState('');

  function closeModal() {
    setOpen(false);
    setNotice(null);
    setExistsNotice(null);
    setError(null);
    setSetupUrl(null);
  }

  return (
    <>
      <button
        type="button"
        className={triggerClassName || "btn btn-p flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-4 py-2 rounded-xl transition-colors"}
        onClick={() => setOpen(true)}
      >
        <UserPlus size={16} />
        {triggerLabel || 'Invite member'}
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-member-title"
        >
          <div className="card w-full max-w-lg p-5 shadow-lg">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="invite-member-title" className="text-lg font-semibold text-slate-900">
                  Invite member
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {orgId === 'org-miet'
                    ? 'Enter their name, MIET email (firstname.lastname@mietjammu.in), and mobile number. An invitation code is emailed to them.'
                    : 'Enter their name, organization email (firstname.lastname@orgname.in), and mobile number. An invitation code is emailed to them.'}
                </p>
              </div>
              <button type="button" className="btn" aria-label="Close" onClick={closeModal}>
                <X size={16} />
              </button>
            </div>
            {setupUrl ? <SetupLinkNotice message={setupMessage} url={setupUrl} /> : null}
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
            <InviteMemberForm
              compact
              onSuccess={(result) => {
                setError(null);
                if (result.alreadyRegistered) {
                  setSetupUrl(null);
                  setNotice(null);
                  setExistsNotice('User already exists.');
                } else if (result.setupUrl) {
                  setExistsNotice(null);
                  setNotice(null);
                  setSetupMessage(
                    result.emailSent
                      ? `A one-time registration link was emailed to ${result.profile.email}.`
                      : `The email could not be sent. Share this one-time link with ${result.profile.email}.`,
                  );
                  setSetupUrl(result.setupUrl);
                } else {
                  setSetupUrl(null);
                  setExistsNotice(null);
                  setNotice(`A unique invitation code was emailed to ${result.profile.email}.`);
                }
                onInvited?.();
              }}
              onError={(message) => {
                setError(message);
                setNotice(null);
                setExistsNotice(null);
              }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
