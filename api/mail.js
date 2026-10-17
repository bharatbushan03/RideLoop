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

export function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.MAIL_FROM?.trim());
}

/** Sends the invitation code in the message body. Returns false when SMTP is not configured. */
export async function sendInvitationEmail({ to, name, code, organizationName, url }) {
  if (!smtpConfigured()) return false;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
      : undefined,
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM.trim(),
    to,
    subject: `${organizationName} invitation code`,
    text: [
      `Hello ${name},`,
      '',
      `Your RideLoop invitation code is ${code}.`,
      '',
      `Enter this code the first time you sign in with ${to}.`,
      'After that, sign in with your email only. You will not be asked for this code again.',
      '',
      url,
    ].join('\n'),
  });
  return true;
}
