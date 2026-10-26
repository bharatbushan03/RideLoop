import nodemailer from 'nodemailer';

export function webOrigin() {
  const configured = process.env.WEB_APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const firstCors = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .find(Boolean);
  return firstCors || 'http://localhost:5173';
}

export function joinUrl(code, email) {
  const params = new URLSearchParams({ code, email });
  return `${webOrigin()}/join?${params.toString()}`;
}

export function orgAdminRegisterUrl(email, token) {
  const params = new URLSearchParams({ email, token });
  return `${webOrigin()}/organization/register?${params.toString()}`;
}

export function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.MAIL_FROM?.trim());
}

/** Sends the invitation code in the message body. Returns false when SMTP is not configured. */
export async function sendInvitationEmail({ to, name, code, organizationName, phone }) {
  if (!smtpConfigured()) return false;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
      : undefined,
  });
  const lines = [
    `Hello ${name},`,
    '',
    `${organizationName} invited you to GreenCommute.`,
    `Your invitation code is ${code}. This code is only for ${to}.`,
    '',
    'Open the GreenCommute app and sign in with:',
    `Email: ${to}`,
    `Invitation code: ${code}`,
    '',
    'Your name and mobile number were entered by your administrator and cannot be changed in the app.',
  ];
  if (phone) lines.push(`Mobile: ${phone}`);
  await transport.sendMail({
    from: process.env.MAIL_FROM.trim(),
    to,
    subject: `${organizationName} invitation code`,
    text: lines.join('\n'),
  });
  return true;
}

/** One-time web link so an organization admin can choose a password. */
export async function sendOrgAdminSetupEmail({ to, name, organizationName, setupUrl }) {
  if (!smtpConfigured()) return false;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
      : undefined,
  });
  const lines = [
    `Hello ${name},`,
    '',
    `${organizationName} added you as an organization administrator on GreenCommute.`,
    'Open this link once to choose your password. Your email is already filled in.',
    setupUrl,
    '',
    'The link works only once and expires in 7 days.',
  ];
  await transport.sendMail({
    from: process.env.MAIL_FROM.trim(),
    to,
    subject: `Create your ${organizationName} administrator password`,
    text: lines.join('\n'),
  });
  return true;
}
