import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth } from '../lib/auth.js';
import { DEPT_CODES, DEPT_PRIMARY_CODE } from '../lib/deptCodes.js';
import { adStatus } from '../services/ad.service.js';

export const branchesRouter = Router();

// GET /api/branches - dropdown source (form's "Support" sheet reference data)
branchesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.branch.findMany({ orderBy: { name: 'asc' } }));
  }),
);

export const referenceRouter = Router();

// GET /api/reference/dept-codes - dept name -> ranked 3/4-letter codes observed
// in real SEID computer names; drives the generator's dept-code autocomplete.
referenceRouter.get('/dept-codes', (_req, res) => {
  res.json({ departments: DEPT_CODES, primary: DEPT_PRIMARY_CODE });
});

export const adRouter = Router();

// GET /api/ad/status - configuration probe for the UI badge (staff)
adRouter.get(
  '/status',
  requireAuth,
  asyncHandler(async (_req, res) => {
    res.json(await adStatus());
  }),
);
