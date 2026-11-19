import { env } from '../env.js';
import { log } from './log.js';

export type Mail = { to: string; subject: string; text: string; kind: string };

/** Mails sent in this process. Kept in memory outside production so tests and the owner can see them without a mail server. */
export const outbox: Mail[] = [];

/** Sends through Resend when RESEND_API_KEY is set, otherwise prints a one-line note and keeps the mail in the outbox (console mailer). */
export async function sendMail(mail: Mail): Promise<void> {
  if (!env.isProd) { outbox.push(mail); if (outbox.length > 100) outbox.shift(); }
  if (!env.resendKey) {
    log.warn({ kind: mail.kind }, 'mail not sent: no RESEND_API_KEY (console mailer)'); // no address, no body
    return;
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.mailFrom, to: [mail.to], subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) log.error({ status: r.status }, 'mail provider refused the message');
  } catch {
    log.error('could not reach the mail provider');
  }
}

export const siteLink = (path: string) => `${env.siteOrigin}${path}`;
