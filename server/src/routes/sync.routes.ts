import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, ApiError } from '../lib/errors.js';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import { buildTemplateCsv } from '../services/csvExport.service.js';
import { syncFromCsv } from '../services/sync.service.js';

// ---------------------------------------------------------------------------
// /api/sync/csv — Active Directory preparation sync (admin only).
// One uploaded CSV upserts both sides: rows with Computer Name / Serial Number
// land on Assets (identity columns inside them upsert Users by Global ID or
// e-mail), identity-only rows upsert Users alone. Existing → UPDATE,
// missing → INSERT; the response reports created/updated/failed per side.
// ---------------------------------------------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

export const syncRouter = Router();
syncRouter.use(requireAuth, requireRole('ADMIN'));

// GET /api/sync/csv/template — column reference for the sync file
syncRouter.get('/csv/template', (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ad-sync-template.csv"');
  res.send('' + buildTemplateCsv());
});

// POST /api/sync/csv — multipart field "file"
syncRouter.post(
  '/csv',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'Attach a CSV file as multipart field "file"');
    const report = await syncFromCsv(req.file.buffer, (req as AuthedRequest).account?.name ?? 'CSV sync');
    res.json(report);
  }),
);
