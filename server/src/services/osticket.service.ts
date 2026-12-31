import { getSettings } from './settings.service.js';

// ---------------------------------------------------------------------------
// osTicket 1.17.x API client. Every form submission (DMR, Wi-Fi, Share Folder,
// Network Connection, FortiClient, Accident Report) pushes a ticket to the
// company helpdesk so agents work from one queue. Configuration lives in
// Settings › osTicket (SystemSetting keys osticket.url / osticket.apiKey) with
// the OSTICKET_URL / OSTICKET_API_KEY env values as fallback. When either is
// missing the integration is skipped gracefully (the e-mail helpdesk path
// still runs), exactly like SMTP before a host is configured.
// ---------------------------------------------------------------------------

export interface OsTicketResult {
  configured: boolean;
  created: boolean;
  ticketId: string | null;
  error?: string;
}

export interface OsTicketInput {
  name: string;
  email: string;
  subject: string;
  message: string;
  ip?: string;
  priority?: 'Low' | 'Normal' | 'High';
}

const TIMEOUT_MS = 10_000;

export async function osTicketConfig(): Promise<{ url: string; key: string }> {
  const s = await getSettings();
  return { url: (s['osticket.url'] ?? '').trim(), key: (s['osticket.apiKey'] ?? '').trim() };
}

/**
 * POST {OSTICKET_URL}/api/tickets.json with the X-API-Key header.
 * osTicket answers 201 with the new ticket number in the body (plain text on
 * 1.17, sometimes JSON) — both shapes are handled. Failures never throw: a
 * down helpdesk must not roll back the form submission.
 */
export async function createOsTicket(input: OsTicketInput): Promise<OsTicketResult> {
  const { url: base, key } = await osTicketConfig();
  if (!base || !key) return { configured: false, created: false, ticketId: null };

  const endpoint = `${base.replace(/\/+$/, '')}/api/tickets.json`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name || 'MIS INFRA FORM',
        email: input.email,
        subject: input.subject,
        message: input.message,
        ip: input.ip,
        priority: input.priority ?? 'Normal',
        source: 'API',
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      return { configured: true, created: false, ticketId: null, error: `osTicket HTTP ${res.status}: ${text.slice(0, 240)}` };
    }
    let ticketId = text.trim();
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      if (json && typeof json === 'object') {
        ticketId = String(json.id ?? json.ticket_id ?? json.number ?? ticketId);
      }
    } catch { /* plain-text ticket number */ }
    return { configured: true, created: true, ticketId: ticketId || null };
  } catch (err) {
    return {
      configured: true,
      created: false,
      ticketId: null,
      error: err instanceof Error ? (err.name === 'AbortError' ? 'osTicket timeout (10s)' : err.message) : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Formatted HTML block with every submitted field, for the ticket thread. */
export function ticketMessage(title: string, rows: [string, string | number | null | undefined][]): string {
  const body = rows
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    .map(([k, v]) => `<tr><th style="text-align:left;padding:4px 10px;border:1px solid #ddd;background:#f6f6f7;white-space:nowrap">${k}</th><td style="padding:4px 10px;border:1px solid #ddd">${v}</td></tr>`)
    .join('');
  const plain = rows
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  return (
    `<p><strong>${title}</strong> — submitted through MIS INFRA FORM.</p>` +
    `<table cellspacing="0" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px">${body}</table>` +
    `<!-- plain\n${plain}\n-->`
  );
}
