import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { DEPT_CODES, DEPT_PRIMARY_CODE } from '../lib/deptCodes.js';
import { AD_SYNC_INTERVAL_MINUTES, adStatus } from '../services/ad.service.js';
import { lanInfo } from '../lib/net.js';

export const netRouter = Router();

// GET /api/net/host - the server's CURRENT network addresses, resolved live so
// clients can build URLs (QR labels, share links) that follow the host across
// networks. `preferred` matches the caller's subnet when possible.
netRouter.get('/host', (req, res) => {
  res.json(lanInfo(req.socket.remoteAddress));
});

export const branchesRouter = Router();

// GET /api/branches - dropdown source (form's "Support" sheet reference data)
branchesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.branch.findMany({ orderBy: { name: 'asc' } }));
  }),
);

export const referenceRouter = Router();

// GET /api/reference/dept-codes - official dept name -> section codes
// (MIS master list); drives the generator's dept-code autocomplete.
referenceRouter.get('/dept-codes', (_req, res) => {
  res.json({ departments: DEPT_CODES, primary: DEPT_PRIMARY_CODE });
});

export const adRouter = Router();

// GET /api/ad/status - configuration probe for the UI badge (staff)
adRouter.get(
  '/status',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    res.json(await adStatus());
  }),
);

// GET /api/ad/users - the directory list as it stands in our DB (matched by
// Global ID / sAMAccountName), each user with the assets bound to them. This
// is what the Admin › AD users section shows; the server re-syncs the list
// from AD every 5 minutes (see index.ts).
adRouter.get(
  '/users',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      orderBy: [{ globalId: 'asc' }, { userName: 'asc' }],
      include: {
        branch: { select: { id: true, name: true, lc: true } },
        assets: {
          select: { id: true, computerName: true, deviceType: true, status: true },
          orderBy: { computerName: 'asc' },
        },
      },
    });
    const lastSync = users.reduce<Date | null>(
      (latest, u) => (u.adLastSyncedAt && (!latest || u.adLastSyncedAt > latest) ? u.adLastSyncedAt : latest),
      null,
    );
    res.json({
      users: users.map((u) => ({
        id: u.id,
        globalId: u.globalId,
        userName: u.userName,
        email: u.email,
        department: u.department,
        site: u.branch?.name ?? null,
        adDistinguishedName: u.adDistinguishedName,
        adLastSyncedAt: u.adLastSyncedAt,
        assets: u.assets,
      })),
      counts: {
        total: users.length,
        adSynced: users.filter((u) => u.adLastSyncedAt).length,
        bound: users.filter((u) => u.assets.length > 0).length,
      },
      lastSync,
      autoRefreshMinutes: AD_SYNC_INTERVAL_MINUTES,
    });
  }),
);
