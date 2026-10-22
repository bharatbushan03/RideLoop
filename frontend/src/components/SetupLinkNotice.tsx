import { useState } from 'react';

type SetupLinkNoticeProps = {
  message: string;
  url: string;
};

export function SetupLinkNotice({ message, url }: SetupLinkNoticeProps) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="mb-3 grid gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900">
      <p>{message}</p>
      <input className="inp" readOnly value={url} aria-label="One-time registration link" />
      <button
        type="button"
        className="btn"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => setCopied(true));
        }}
      >
        {copied ? 'Copied' : 'Copy link'}
      </button>
    </div>
  );
}
