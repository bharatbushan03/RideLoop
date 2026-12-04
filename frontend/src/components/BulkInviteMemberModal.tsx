import { useMemo, useState, type ChangeEvent } from 'react';
import { FileUp, Users, X } from 'lucide-react';
import * as XLSX from '@e965/xlsx';

import { apiJson } from '../lib/api';
import { getOrgEmailError, isValidOrgEmail } from '../lib/demo-data';

const MAX_BULK_MEMBERS = 100;

export type BulkInviteRow = {
  row: number;
  full_name: string;
  email: string;
  phone: string;
  role_hint: string;
  errors: string[];
};

type ParsedBulkInvite = {
  rows: BulkInviteRow[];
  errors: string[];
};

type BulkInviteResult = {
  row: number;
  full_name: string;
  email: string;
  status: 'invited' | 'alreadyRegistered' | 'failed';
  message: string;
};

type BulkInviteResponse = {
  total: number;
  invited: number;
  alreadyRegistered: number;
  failed: number;
  results: BulkInviteResult[];
};

type BulkInviteMemberModalProps = {
  organizationId: string;
  onCompleted?: () => void;
};

function validEmail(email: string, organizationId?: string) {
  return isValidOrgEmail(email, organizationId);
}

function validPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function normalizeHeader(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_.-]+/g, '');
}

const HEADER_ALIASES = {
  full_name: new Set(['name', 'fullname']),
  email: new Set(['email', 'emailaddress']),
  phone: new Set(['phone', 'phoneno', 'phonenumber', 'mobile', 'mobileno', 'mobilenumber']),
};

function csvRecords(text: string) {
  const records: string[][] = [];
  let record: string[] = [];
  let value = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];
    if (quoted) {
      if (character === '"' && next === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        value += character;
      }
    } else if (character === '"' && value.length === 0) {
      quoted = true;
    } else if (character === ',') {
      record.push(value.trim());
      value = '';
    } else if (character === '\n') {
      record.push(value.trim());
      if (record.some((cell) => cell.length > 0)) records.push(record);
      record = [];
      value = '';
    } else if (character !== '\r') {
      value += character;
    }
  }

  record.push(value.trim());
  if (record.some((cell) => cell.length > 0)) records.push(record);
  return records;
}

function parseBulkInviteRecords(records: string[][], organizationId?: string): ParsedBulkInvite {
  if (records.length === 0) return { rows: [], errors: ['Upload or paste a file first.'] };

  const headers = records[0].map((header) => normalizeHeader(header.replace(/^\uFEFF/, '')));
  const requiredHeaders = ['full_name', 'email', 'phone'] as const;
  const columns = Object.fromEntries(
    requiredHeaders.map((field) => [
      field,
      headers.findIndex((header) => HEADER_ALIASES[field].has(header)),
    ]),
  ) as Record<(typeof requiredHeaders)[number], number>;
  const missingHeaders = requiredHeaders.filter((header) => columns[header] < 0);
  if (missingHeaders.length > 0) {
    return {
      rows: [],
      errors: ['The file must include name, email, and phone columns in the first row.'],
    };
  }

  const emailCounts = new Map<string, number>();
  for (const record of records.slice(1)) {
    const email = (record[columns.email] || '').trim().toLowerCase();
    if (email) emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
  }

  const rows = records.slice(1).map((record, index) => {
    const fullName = (record[columns.full_name] || '').trim();
    const email = (record[columns.email] || '').trim().toLowerCase();
    const phone = (record[columns.phone] || '').trim();
    const errors: string[] = [];
    if (!fullName) errors.push('Name is required.');
    if (!validEmail(email, organizationId)) errors.push(getOrgEmailError(organizationId));
    if (!validPhone(phone)) errors.push('A valid mobile number is required.');
    if (email && emailCounts.get(email) && emailCounts.get(email)! > 1) {
      errors.push('Email appears more than once in this batch.');
    }
    return {
      row: index + 2,
      full_name: fullName,
      email,
      phone,
      role_hint: 'rider',
      errors,
    };
  });

  if (rows.length > MAX_BULK_MEMBERS) {
    return {
      rows,
      errors: [`You can invite up to ${MAX_BULK_MEMBERS} members at a time.`],
    };
  }
  return { rows, errors: [] };
}

export function parseBulkInviteCsv(text: string, organizationId?: string): ParsedBulkInvite {
  return parseBulkInviteRecords(csvRecords(text), organizationId);
}

export function parseBulkInviteExcel(data: ArrayBuffer, organizationId?: string): ParsedBulkInvite {
  try {
    const workbook = XLSX.read(data, { type: 'array', raw: false });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) return { rows: [], errors: ['The Excel file does not contain a worksheet.'] };
    const sheet = workbook.Sheets[sheetName];
    const records = XLSX.utils.sheet_to_json<string[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });
    return parseBulkInviteRecords(records, organizationId);
  } catch {
    return { rows: [], errors: ['Could not read that Excel file.'] };
  }
}

async function parseBulkInviteFile(file: File, organizationId?: string): Promise<ParsedBulkInvite> {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') {
    return parseBulkInviteCsv(await file.text(), organizationId);
  }
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    return parseBulkInviteExcel(await file.arrayBuffer(), organizationId);
  }
  return { rows: [], errors: ['Choose an Excel (.xlsx or .xls) or CSV (.csv) file.'] };
}

function statusClass(status: BulkInviteResult['status']) {
  if (status === 'invited') return 'text-teal-700';
  if (status === 'alreadyRegistered') return 'text-amber-700';
  return 'text-red-700';
}

function statusLabel(status: BulkInviteResult['status']) {
  if (status === 'alreadyRegistered') return 'Already registered';
  if (status === 'invited') return 'Invited';
  return 'Failed';
}

export function BulkInviteMemberModal({ organizationId, onCompleted }: BulkInviteMemberModalProps) {
  const [open, setOpen] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [fileParsed, setFileParsed] = useState<ParsedBulkInvite | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkInviteResponse | null>(null);
  const pasted = useMemo(() => parseBulkInviteCsv(pastedText, organizationId), [pastedText, organizationId]);
  const parsed = fileParsed ?? pasted;
  const invalidRows = parsed.rows.filter((row) => row.errors.length > 0);
  const canSubmit =
    parsed.rows.length > 0 &&
    parsed.errors.length === 0 &&
    invalidRows.length === 0 &&
    !busy &&
    !result;

  function reset() {
    setPastedText('');
    setFileParsed(null);
    setFileName('');
    setBusy(false);
    setError(null);
    setResult(null);
  }

  function close() {
    setOpen(false);
    reset();
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      setFileParsed(await parseBulkInviteFile(file, organizationId));
      setFileName(file.name);
      setPastedText('');
    } catch {
      setFileParsed({ rows: [], errors: ['Could not read that file.'] });
      setFileName(file.name);
    }
    event.target.value = '';
  }

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const response = await apiJson<BulkInviteResponse>('/api/profiles/bulk', {
        method: 'POST',
        body: JSON.stringify({
          organization_id: organizationId,
          members: parsed.rows.map(({ full_name, email, phone, role_hint }) => ({
            full_name,
            email,
            phone,
            role_hint: role_hint || 'rider',
          })),
        }),
      });
      setResult(response);
      onCompleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the invitations.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <Users size={16} />
        Bulk invite
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[8vh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-invite-title"
        >
          <div className="card w-full max-w-3xl p-5 shadow-lg">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="bulk-invite-title" className="text-lg font-semibold text-slate-900">
                  Bulk invite members
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Upload an Excel or CSV file for this organization. Up to {MAX_BULK_MEMBERS}{' '}
                  members can be invited at once.
                </p>
              </div>
              <button type="button" className="btn" aria-label="Close" onClick={close}>
                <X size={16} />
              </button>
            </div>

            <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              <p>
                Required columns in the first row:{' '}
                <code className="font-mono text-slate-800">name,email,phone</code>
              </p>
              <p className="mt-1">
                Every row is invited as a regular member of this organization.{' '}
                {organizationId === 'org-miet'
                  ? 'Emails must follow firstname.lastname@mietjammu.in.'
                  : 'Emails must follow firstname.lastname@orgname.in.'}{' '}
                Organization admins and super admins cannot be created through this upload.
              </p>
            </div>

            <label className="btn mb-3 w-fit cursor-pointer">
              <FileUp size={16} />
              Choose Excel or CSV file
              <input
                className="hidden"
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={(event) => void readFile(event)}
              />
            </label>
            {fileName ? <p className="mb-3 text-sm text-slate-500">Selected: {fileName}</p> : null}
            <textarea
              className="inp min-h-40 font-mono text-xs"
              value={pastedText}
              onChange={(event) => {
                setPastedText(event.target.value);
                setFileParsed(null);
                setFileName('');
                setError(null);
                setResult(null);
              }}
              placeholder={'name,email,phone\nAarav Sharma,aarav.sharma@mietjammu.in,+919876511101'}
              aria-label="Bulk invite CSV rows"
            />

            {parsed.errors.length > 0 ? (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {parsed.errors.map((message) => (
                  <p key={message}>{message}</p>
                ))}
              </div>
            ) : null}
            {invalidRows.length > 0 ? (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <p className="font-medium">Fix these rows before sending:</p>
                <ul className="mt-1 list-disc pl-5">
                  {invalidRows.map((row) => (
                    <li key={row.row}>
                      Row {row.row}: {row.errors.join(' ')}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {error ? (
              <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            ) : null}

            {parsed.rows.length > 0 && !result ? (
              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.map((row) => (
                      <tr key={row.row} className="border-t border-slate-100">
                        <td className="px-3 py-2">{row.row}</td>
                        <td>{row.full_name || '—'}</td>
                        <td>{row.email || '—'}</td>
                        <td>{row.phone || '—'}</td>
                        <td className={row.errors.length > 0 ? 'text-red-700' : 'text-teal-700'}>
                          {row.errors.length > 0 ? row.errors.join(' ') : 'Ready'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {result ? (
              <div className="mt-4">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">
                    <p>Invited</p>
                    <p className="mt-1 text-2xl font-semibold">{result.invited}</p>
                  </div>
                  <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    <p>Already registered</p>
                    <p className="mt-1 text-2xl font-semibold">{result.alreadyRegistered}</p>
                  </div>
                  <div className="rounded-lg bg-red-50 p-3 text-sm text-red-900">
                    <p>Failed</p>
                    <p className="mt-1 text-2xl font-semibold">{result.failed}</p>
                  </div>
                </div>
                <ul className="mt-3 max-h-52 overflow-y-auto rounded-lg border border-slate-200 p-3 text-sm">
                  {result.results.map((row) => (
                    <li key={row.row} className="border-b border-slate-100 py-2 last:border-0">
                      <span className="mr-2 text-slate-500">Row {row.row}</span>
                      <span className="font-medium">{row.email}</span>{' '}
                      <span className={statusClass(row.status)}>{statusLabel(row.status)}</span>
                      <span className="ml-2 text-slate-500">{row.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn" onClick={close}>
                {result ? 'Close' : 'Cancel'}
              </button>
              {result ? null : (
                <button
                  type="button"
                  className="btn btn-p"
                  disabled={!canSubmit}
                  onClick={() => void submit()}
                >
                  {busy ? 'Sending…' : `Send ${parsed.rows.length || ''} invitations`}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
