import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { useParams } from 'react-router-dom';

import { useAdmin } from '../auth';
import { InviteMemberForm } from './InviteMemberForm';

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
};

export function InviteMemberModal({ onInvited }: InviteMemberModalProps) {
  const { orgId } = useParams();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [existsNotice, setExistsNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function closeModal() {
    setOpen(false);
    setNotice(null);
    setExistsNotice(null);
    setError(null);
  }

  return (
    <>
      <button type="button" className="btn btn-p" onClick={() => setOpen(true)}>
        <UserPlus size={16} />
        Invite member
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
                  {orgId
                    ? 'Add someone to this organization. They choose rider or driver when they register.'
                    : 'Add a member, organization admin, or platform admin.'}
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
            <InviteMemberForm
              compact
              onSuccess={(result) => {
                setError(null);
                if (result.alreadyRegistered) {
                  setNotice(null);
                  setExistsNotice('User already exists.');
                } else {
                  setExistsNotice(null);
                  setNotice('Invite sent via email.');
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
