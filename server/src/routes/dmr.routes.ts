import { Router } from 'express';
import { z } from 'zod';
import { dmrInputSchema } from '../lib/validators.js';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import { createDmr, getDmr, listDmr, updateDmrStatus } from '../services/dmr.service.js';

export const dmrRouter = Router();

// POST /api/dmr - public portal submission of the "Filled By User" section;
// emails a confirmation to the requester and queues the request for MIS.
dmrRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = dmrInputSchema.parse(req.body);
    res.status(201).json(await createDmr(input));
  }),
);

// GET /api/dmr - MIS worklist (engineer + admin): the DMR history & progress page
dmrRouter.get(
  '/',
  requireAuth,
  requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 20));
    res.json(await listDmr(page, pageSize));
  }),
);

// GET /api/dmr/:id
dmrRouter.get(
  '/:id',
  requireAuth,
  requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    res.json(await getDmr(req.params.id));
  }),
);

// PATCH /api/dmr/:id/status - progress a request (engineer/admin);
// appends to the statusHistory timeline shown on the History page.
dmrRouter.patch(
  '/:id/status',
  requireAuth,
  requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { status, result, misEngineer } = z
      .object({
        status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED']),
        result: z.string().trim().nullish(),
        misEngineer: z.string().trim().nullish(),
      })
      .parse(req.body);
    const by = (req as AuthedRequest).account?.name ?? 'staff';
    res.json(await updateDmrStatus(req.params.id, status, by, { result: result ?? null, misEngineer: misEngineer ?? null }));
  }),
);
