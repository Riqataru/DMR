import { Router } from 'express';
import { assetInputSchema, assetQuerySchema } from '../lib/validators.js';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import { createAsset, deleteAsset, getAsset, listAssets, updateAsset } from '../services/asset.service.js';

export const assetsRouter = Router();

// The asset register is ADMIN-only: engineers work the service queues and DMR
// history, procurement works its own ledger.
assetsRouter.use(requireAuth, requireRole('ADMIN'));

// GET /api/assets?page&pageSize&search&branch&status - dashboard list
assetsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = assetQuerySchema.parse(req.query);
    res.json(await listAssets(query));
  }),
);

// GET /api/assets/:id - full detail incl. user, branch and DMR history
assetsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(await getAsset(req.params.id));
  }),
);

// POST /api/assets - asset creation
assetsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = assetInputSchema.parse(req.body);
    res.status(201).json(await createAsset(input, (req as AuthedRequest).account?.name));
  }),
);

// PUT /api/assets/:id - MIS completion / edit
assetsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const input = assetInputSchema.parse(req.body);
    res.json(await updateAsset(req.params.id, input, (req as AuthedRequest).account?.name));
  }),
);

// DELETE /api/assets/:id - detaches DMR history first
assetsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(await deleteAsset(req.params.id));
  }),
);
