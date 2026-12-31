import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, ApiError } from '../lib/errors.js';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import { findAssetsForExport } from '../services/asset.service.js';
import { buildAssetsCsv, buildTemplateCsv } from '../services/csvExport.service.js';
import { importAssetsFromCsv, type ImportMode } from '../services/csvImport.service.js';

export const csvRouter = Router();

// In-memory upload: CSV files are small and never touch disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// GET /api/csv/template - downloadable CSV template matching import columns
csvRouter.get('/template', requireAuth, requireRole('ADMIN'), (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="dmr-import-template.csv"');
  res.send('' + buildTemplateCsv());
});

// GET /api/csv/export?ids=a,b,c - staff-only export (may contain product keys)
csvRouter.get(
  '/export',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const idsParam = typeof req.query.ids === 'string' ? req.query.ids : '';
    const ids = idsParam.split(',').map((s) => s.trim()).filter(Boolean);
    const assets = await findAssetsForExport(ids.length ? ids : undefined);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="assets-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send('' + buildAssetsCsv(assets));
  }),
);

// POST /api/csv/import - admin-only bulk upsert; mode = upsert | update | create
csvRouter.post(
  '/import',
  requireAuth,
  requireRole('ADMIN'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'Attach a CSV file as multipart field "file"');
    const mode = (req.body.mode as ImportMode) || 'upsert';
    if (!['upsert', 'update', 'create'].includes(mode)) throw new ApiError(400, `Unknown import mode "${mode}"`);
    const report = await importAssetsFromCsv(req.file.buffer, mode, (req as AuthedRequest).account?.name ?? 'CSV import');
    res.json(report);
  }),
);
