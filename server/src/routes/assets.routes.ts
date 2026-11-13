import { Router } from 'express';
import { assetInputSchema, assetQuerySchema } from '../lib/validators.js';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import { createAsset, deleteAsset, getAsset, listAssets, updateAsset } from '../services/asset.service.js';

export const assetsRouter = Router();

// GET /api/assets?page&pageSize&search&branch&status - staff dashboard list
assetsRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = assetQuerySchema.parse(req.query);
    res.json(await listAssets(query));
  }),
);

// GET /api/assets/:id - full detail incl. user, branch and DMR history
assetsRouter.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getAsset(req.params.id));
  }),
);

// POST /api/assets - staff-only asset creation
assetsRouter.post(
  '/',
  requireAuth,
  requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const input = assetInputSchema.parse(req.body);
    res.status(201).json(await createAsset(input, (req as AuthedRequest).account?.name));
  }),
);

// PUT /api/assets/:id - MIS completion / edit (engineer or admin)
assetsRouter.put(
  '/:id',
  requireAuth,
  requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const input = assetInputSchema.parse(req.body);
    res.json(await updateAsset(req.params.id, input, (req as AuthedRequest).account?.name));
  }),
);

// DELETE /api/assets/:id - admin only; detaches DMR history first
assetsRouter.delete(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    res.json(await deleteAsset(req.params.id));
  }),
);
