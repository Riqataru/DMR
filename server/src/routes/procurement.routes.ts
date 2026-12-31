import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import { asyncHandler } from '../lib/errors.js';
import { deviceTypeEnum } from '../lib/validators.js';
import {
  createRecord, deleteRecord, getRecord, listRecords, updateRecord,
} from '../services/procurement.service.js';

// ---------------------------------------------------------------------------
// /api/procurement — goods-receipt register for the PROCUREMENT role.
// Reads: any logged-in account. Writes: PROCUREMENT or ADMIN.
// ---------------------------------------------------------------------------

const recordSchema = z.object({
  deviceType: deviceTypeEnum.nullish(),
  manufacturer: z.string().trim().max(120).nullish(),
  model: z.string().trim().max(160).nullish(),
  serialNumber: z.string().trim().max(120).nullish(),
  computerName: z.string().trim().max(120).nullish(),
  supplier: z.string().trim().max(160).nullish(),
  poNumber: z.string().trim().max(80).nullish(),
  invoiceNumber: z.string().trim().max(80).nullish(),
  purchaseDate: z.coerce.date().nullish(),
  purchaseCost: z.number().min(0).nullish(),
  warrantyExpiry: z.coerce.date().nullish(),
  warrantyProvider: z.string().trim().max(160).nullish(),
  usefulLifeYears: z.number().int().min(1).max(30).nullish(),
  salvageValue: z.number().min(0).nullish(),
  notes: z.string().trim().max(2000).nullish(),
});

export const procurementRouter = Router();
// Procurement ledger: the PROCUREMENT role and admins only — engineers and
// general users never see purchase data.
procurementRouter.use(requireAuth, requireRole('PROCUREMENT', 'ADMIN'));

const who = (req: AuthedRequest) => req.account?.name ?? req.account?.username ?? 'staff';
const write = requireRole('PROCUREMENT', 'ADMIN');

// GET /api/procurement?unlinked=1
procurementRouter.get(
  '/',
  asyncHandler(async (req, res) => res.json(await listRecords(req.query.unlinked === '1'))),
);

// GET /api/procurement/:id
procurementRouter.get(
  '/:id',
  asyncHandler(async (req, res) => res.json(await getRecord(req.params.id))),
);

// POST /api/procurement
procurementRouter.post(
  '/',
  write,
  asyncHandler(async (req, res) => {
    const input = recordSchema.parse(req.body);
    res.status(201).json(await createRecord(input, who(req as AuthedRequest)));
  }),
);

// PUT /api/procurement/:id
procurementRouter.put(
  '/:id',
  write,
  asyncHandler(async (req, res) => {
    const patch = recordSchema.partial().parse(req.body);
    res.json(await updateRecord(req.params.id, patch, who(req as AuthedRequest)));
  }),
);

// DELETE /api/procurement/:id — admin only (ledger hygiene)
procurementRouter.delete(
  '/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => res.json(await deleteRecord(req.params.id))),
);
