import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { applySettingsPatch, getSettings, publicView, SETTING_GROUPS, type SettingGroup } from '../services/settings.service.js';
import { syncFromAd, testAdConnection } from '../services/ad.service.js';
import { sendMail } from '../services/mail.service.js';
import { createOsTicket } from '../services/osticket.service.js';

// ---------------------------------------------------------------------------
// System settings (admin only): AD sync + SMTP configuration, editable at
// runtime so ops does not need a redeploy or .env access.
// ---------------------------------------------------------------------------

export const settingsRouter = Router();
settingsRouter.use(requireAuth, requireRole('ADMIN'));

const groupSchema = z.enum(SETTING_GROUPS as unknown as [SettingGroup, ...SettingGroup[]]);

// GET /api/settings - effective settings with secrets masked
settingsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(publicView(await getSettings()));
  }),
);

// PUT /api/settings/:group - persist a group (masked secrets are preserved)
settingsRouter.put(
  '/:group',
  asyncHandler(async (req, res) => {
    const group = groupSchema.parse(req.params.group);
    const submitted = z.record(z.string().nullable()).parse(req.body);
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(submitted)) clean[k] = v ?? '';
    const current = await getSettings();
    res.json(publicView(await applySettingsPatch(group, clean, current)));
  }),
);

// POST /api/settings/ad/test - live LDAP bind test
settingsRouter.post(
  '/ad/test',
  asyncHandler(async (_req, res) => {
    res.json(await testAdConnection());
  }),
);

// POST /api/settings/ad/sync - pull users from the directory now
settingsRouter.post(
  '/ad/sync',
  asyncHandler(async (_req, res) => {
    res.json(await syncFromAd());
  }),
);

// POST /api/settings/osticket/test - push a probe ticket through the saved
// URL + API key. Creates a real "[test]" ticket in the helpdesk queue.
settingsRouter.post(
  '/osticket/test',
  asyncHandler(async (req, res) => {
    const account = (req as unknown as { account?: { email?: string | null; name?: string } }).account;
    const result = await createOsTicket({
      name: account?.name ?? 'MIS INFRA FORM',
      email: account?.email || 'mis-noreply@seid.sharp-world.com',
      subject: 'MIS INFRA FORM — osTicket connection test',
      message: '<p>Connection test from Settings › osTicket. This ticket can be closed.</p>',
    });
    res.json({
      ok: result.created,
      message: !result.configured
        ? 'osTicket is not configured — set the helpdesk URL and API key first.'
        : result.created
          ? `Ticket #${result.ticketId} created in the helpdesk queue.`
          : `osTicket rejected the request: ${result.error ?? 'unknown error'}`,
      ticketId: result.ticketId,
    });
  }),
);

// POST /api/settings/mail/test - send a probe mail to the caller's address
settingsRouter.post(
  '/mail/test',
  asyncHandler(async (req, res) => {
    const { to } = z.object({ to: z.string().email() }).parse(req.body);
    const ok = await sendMail(to, 'MIS INFRA FORM — mail settings test', '<p>Mail configuration works.</p>', 'Mail configuration works.');
    res.json({ ok, message: ok ? `Test mail queued/sent to ${to}` : 'SMTP server rejected the message — check host/credentials' });
  }),
);
