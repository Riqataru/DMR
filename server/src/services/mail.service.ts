import nodemailer, { type Transporter } from 'nodemailer';
import { getSettings } from './settings.service.js';

// ---------------------------------------------------------------------------
// Notification mail for DMR submissions, configurable at runtime from the
// admin Settings page (mail.* settings). Without an SMTP host, nodemailer's
// jsonTransport keeps development self-contained and messages land in the
// in-memory outbox (GET /api/dev/outbox, disabled in production).
// ---------------------------------------------------------------------------

export interface OutboxMail {
  to: string;
  subject: string;
  text: string;
  html: string;
  at: string;
}

export const outbox: OutboxMail[] = [];

async function transporter(): Promise<{ t: Transporter; configured: boolean; from: string }> {
  const s = await getSettings();
  const host = s['mail.host'];
  const from = s['mail.from'] || 'MIS Notification <mis-noreply@seid.sharp-world.com>';
  if (!host) return { t: nodemailer.createTransport({ jsonTransport: true }), configured: false, from };
  const port = Number(s['mail.port'] || 587);
  return {
    t: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: s['mail.user'] ? { user: s['mail.user'], pass: s['mail.pass'] } : undefined,
    }),
    configured: true,
    from,
  };
}

export async function mailConfigured(): Promise<boolean> {
  const s = await getSettings();
  return Boolean(s['mail.host']);
}

export async function sendMail(to: string, subject: string, html: string, text: string, replyTo?: string): Promise<boolean> {
  outbox.push({ to, subject, html, text, at: new Date().toISOString() });
  if (outbox.length > 50) outbox.shift();
  try {
    const { t, configured, from } = await transporter();
    await t.sendMail({ from, to, subject, html, text, replyTo });
    if (!configured) console.log(`[mail:dev] to=${to} subject="${subject}" (no SMTP host — kept in /api/dev/outbox)`);
    return true;
  } catch (err) {
    console.error('[mail] send failed', err);
    return false;
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Confirmation sent to whoever filled the DMR form. */
export async function sendDmrConfirmation(params: {
  to: string;
  requestNumber: string;
  requestType: string;
  filledByName: string;
  computerName: string;
  branchName: string;
  problem: string;
  specialRequest: string;
}): Promise<boolean> {
  const rows = [
    ['Request no.', params.requestNumber],
    ['Type', params.requestType],
    ['Filled by', params.filledByName],
    ['Computer name', params.computerName],
    ['Branch', params.branchName],
    ['Problem', params.problem],
    ['Special request', params.specialRequest],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#64748b;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`)
    .join('');

  const html = `
<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
  <div style="background:#0f172a;color:#fff;padding:14px 20px">
    <strong>MIS-FORM-006 · Data Maintenance Request received</strong>
  </div>
  <div style="padding:20px">
    <p>Dear ${esc(params.filledByName || 'colleague')},</p>
    <p>Your DMR <strong>${esc(params.requestNumber)}</strong> has been submitted and is now queued for the MIS team.</p>
    <table style="font-size:14px;border-collapse:collapse">${rows}</table>
    <p style="margin-top:16px;color:#64748b;font-size:13px">
      The MIS engineer will complete the hardware, network and software sections.
      Track progress any time with your request number.
    </p>
  </div>
</div>`;
  const text = `DMR ${params.requestNumber} received. Type: ${params.requestType}. Computer: ${params.computerName}. Branch: ${params.branchName}. Problem: ${params.problem}. Special request: ${params.specialRequest}`;
  return sendMail(params.to, `DMR ${params.requestNumber} received — ${params.requestType}`, html, text);
}

/**
 * Job-ticket mail to the MIS Helpdesk inbox (default helpdesk@sharp.co.id).
 * The helpdesk mail system picks this up and opens the ticket automatically;
 * Reply-To points at whoever filled the form so agents answer the requester.
 */
export async function sendHelpdeskTicket(params: {
  to: string;
  replyTo?: string;
  requestNumber: string;
  requestType: string;
  status: string;
  filledByName: string;
  userName: string;
  department: string;
  branchName: string;
  computerName: string;
  deviceType: string;
  ipAddress: string;
  printers: string;
  problem: string;
  specialRequest: string;
}): Promise<boolean> {
  const rows = [
    ['Ticket / request no.', params.requestNumber],
    ['Type', params.requestType],
    ['Status', params.status],
    ['Computer name', params.computerName],
    ['Device', params.deviceType],
    ['User', params.userName],
    ['Department', params.department],
    ['Branch', params.branchName],
    ['IP address', params.ipAddress],
    ['Printer(s)', params.printers],
    ['Filled by', params.filledByName],
    ['Requester e-mail', params.replyTo ?? '—'],
    ['Problem', params.problem],
    ['Special request', params.specialRequest],
  ]
    .filter(([, v]) => v && v !== '—')
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#64748b;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;vertical-align:top">${esc(v)}</td></tr>`)
    .join('');

  const html = `
<div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
  <div style="background:#7c2d12;color:#fff;padding:14px 20px">
    <strong>NEW JOB TICKET · ${esc(params.requestNumber)} · ${esc(params.requestType)}</strong>
  </div>
  <div style="padding:20px">
    <p>MIS Helpdesk,</p>
    <p>A Data Maintenance Request (MIS-FORM-006) was submitted through <strong>DMR Digitalized</strong>.
       This e-mail opens the job ticket — the details below are the user-filled section of the form.</p>
    <table style="font-size:14px;border-collapse:collapse">${rows}</table>
    <p style="margin-top:16px;color:#64748b;font-size:13px">
      Reply-To is the requester. The MIS engineer completes the hardware, network, OS, security and
      software sections in DMR Digitalized and progresses the ticket status there.
    </p>
  </div>
</div>`;
  const text = [
    `NEW JOB TICKET ${params.requestNumber} (${params.requestType}).`,
    `Computer ${params.computerName}.`,
    params.userName && `User ${params.userName}${params.department ? ` / ${params.department}` : ''}${params.branchName ? ` / ${params.branchName}` : ''}.`,
    params.ipAddress && `IP ${params.ipAddress}.`,
    params.printers && `Printers: ${params.printers}.`,
    params.problem && `Problem: ${params.problem}.`,
    params.specialRequest && `Special request: ${params.specialRequest}.`,
    `Filled by ${params.filledByName}.`,
    `Reply-To: ${params.replyTo ?? '—'}`,
  ].filter(Boolean).join(' ');
  return sendMail(params.to, `[MIS TICKET] ${params.requestNumber} · ${params.requestType} · ${params.computerName}`, html, text, params.replyTo);
}
