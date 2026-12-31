import { Router, type Request } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import {
  checkInSchema,
  checkOutSchema,
  maintenanceSchema,
  noteSchema,
  registerAssetSchema,
  statusChangeSchema,
  transferSchema,
} from '../lib/validators.js';
import {
  addMaintenance,
  addNote,
  changeStatus,
  checkIn,
  checkOut,
  deleteMaintenance,
  getAssetProfile,
  labels,
  overview,
  registerAsset,
  setParent,
  transfer,
} from '../services/ham.service.js';
import { prisma } from '../lib/prisma.js';

// ---------------------------------------------------------------------------
// /api/ham — Hardware Asset Management. Reads: any staff. Writes: engineer/admin.
// ---------------------------------------------------------------------------

export const hamRouter = Router();
hamRouter.use(requireAuth, requireRole('ADMIN'));

const who = (req: Request) => (req as AuthedRequest).account?.name ?? 'staff';
const write = requireRole('ENGINEER', 'ADMIN');

// GET /api/ham/overview - KPIs, breakdowns, warranty alerts, spend trend
hamRouter.get('/overview', asyncHandler(async (_req, res) => res.json(await overview())));

// GET /api/ham/labels?ids=a,b - printable QR label data
hamRouter.get(
  '/labels',
  asyncHandler(async (req, res) => {
    const ids = String(req.query.ids ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    res.json(await labels(ids));
  }),
);

// GET /api/ham/holders?q= - user lookup for check-out
hamRouter.get(
  '/holders',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const users = await prisma.user.findMany({
      where: q
        ? {
            OR: [
              { userName: { contains: q, mode: 'insensitive' } },
              { globalId: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {},
      include: { branch: { select: { name: true } } },
      orderBy: { userName: 'asc' },
      take: 20,
    });
    res.json(users);
  }),
);

// POST /api/ham/assets - receive hardware into the register
hamRouter.post(
  '/assets',
  write,
  asyncHandler(async (req, res) => {
    res.status(201).json(await registerAsset(registerAssetSchema.parse(req.body), who(req)));
  }),
);

// GET /api/ham/assets/:id - asset 360° profile
hamRouter.get('/assets/:id', asyncHandler(async (req, res) => res.json(await getAssetProfile(req.params.id))));

hamRouter.post(
  '/assets/:id/check-out',
  write,
  asyncHandler(async (req, res) => res.json(await checkOut(req.params.id, checkOutSchema.parse(req.body), who(req)))),
);
hamRouter.post(
  '/assets/:id/check-in',
  write,
  asyncHandler(async (req, res) => res.json(await checkIn(req.params.id, checkInSchema.parse(req.body), who(req)))),
);
hamRouter.post(
  '/assets/:id/transfer',
  write,
  asyncHandler(async (req, res) => res.json(await transfer(req.params.id, transferSchema.parse(req.body), who(req)))),
);
hamRouter.post(
  '/assets/:id/status',
  write,
  asyncHandler(async (req, res) => {
    const input = statusChangeSchema.parse(req.body);
    // disposal / write-off is an admin decision
    if (['DISPOSED', 'LOST'].includes(input.status) && (req as AuthedRequest).account?.role !== 'ADMIN') {
      res.status(403).json({ error: 'Only an admin can dispose or write off an asset' });
      return;
    }
    res.json(await changeStatus(req.params.id, input, who(req)));
  }),
);
hamRouter.post(
  '/assets/:id/maintenance',
  write,
  asyncHandler(async (req, res) => res.status(201).json(await addMaintenance(req.params.id, maintenanceSchema.parse(req.body), who(req)))),
);
hamRouter.delete(
  '/assets/:id/maintenance/:logId',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => res.json(await deleteMaintenance(req.params.id, req.params.logId))),
);
hamRouter.post(
  '/assets/:id/notes',
  write,
  asyncHandler(async (req, res) => res.status(201).json(await addNote(req.params.id, noteSchema.parse(req.body).note, who(req)))),
);
hamRouter.put(
  '/assets/:id/parent',
  write,
  asyncHandler(async (req, res) => {
    const { parentId } = z.object({ parentId: z.string().nullable() }).parse(req.body);
    res.json(await setParent(req.params.id, parentId, who(req)));
  }),
);
