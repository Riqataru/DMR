import express from 'express';
import cors from 'cors';
import { asyncHandler, errorHandler } from './lib/errors.js';
import { assetsRouter } from './routes/assets.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { dmrRouter } from './routes/dmr.routes.js';
import { csvRouter } from './routes/csv.routes.js';
import { settingsRouter } from './routes/settings.routes.js';
import { usersRouter } from './routes/users.routes.js';
import { adRouter, branchesRouter, referenceRouter } from './routes/misc.routes.js';
import { hamRouter } from './routes/ham.routes.js';
import { labelProfilesRouter } from './routes/labelProfiles.routes.js';
import { procurementRouter } from './routes/procurement.routes.js';
import { mailConfigured, outbox } from './services/mail.service.js';
import { backfillAssetTags } from './services/assetEvents.service.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, service: 'dmr-digitalized', mail: (await mailConfigured()) ? 'smtp' : 'dev-outbox' });
  }),
);
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/assets', assetsRouter);
app.use('/api/dmr', dmrRouter);
app.use('/api/csv', csvRouter);
app.use('/api/branches', branchesRouter);
app.use('/api/reference', referenceRouter);
app.use('/api/ad', adRouter);
app.use('/api/ham', hamRouter);
app.use('/api/label-profiles', labelProfilesRouter);
app.use('/api/procurement', procurementRouter);

// Development-only mailbox inspector so the notification flow can be verified
// without an SMTP server. Never exposed in production.
if (process.env.NODE_ENV !== 'production') {
  app.get('/api/dev/outbox', (_req, res) => res.json(outbox));
}

app.use(errorHandler);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
  console.log(`[dmr-digitalized] listening on http://localhost:${port}`);
  backfillAssetTags().catch((e) => console.warn('[ham] tag backfill failed', e));
});
