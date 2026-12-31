import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { asyncHandler, errorHandler } from './lib/errors.js';
import { assetsRouter } from './routes/assets.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { dmrRouter } from './routes/dmr.routes.js';
import { csvRouter } from './routes/csv.routes.js';
import { settingsRouter } from './routes/settings.routes.js';
import { usersRouter } from './routes/users.routes.js';
import { adRouter, branchesRouter, netRouter, referenceRouter } from './routes/misc.routes.js';
import { lanAddresses } from './lib/net.js';
import { hamRouter } from './routes/ham.routes.js';
import { labelProfilesRouter } from './routes/labelProfiles.routes.js';
import { procurementRouter } from './routes/procurement.routes.js';
import { syncRouter } from './routes/sync.routes.js';
import { formsRouter } from './routes/forms.routes.js';
import { mailConfigured, outbox } from './services/mail.service.js';
import { backfillAssetTags } from './services/assetEvents.service.js';
import { AD_SYNC_INTERVAL_MINUTES, adStatus, syncFromAd } from './services/ad.service.js';

const app = express();

// CORS: same-origin in practice (the web app always calls /api relatively —
// Vite proxies it in dev, Express serves the built web in production). The
// allow-list only matters if a separate front-end host is introduced:
// CORS_ORIGIN="https://dmr.sharp.co.id,https://intranet.sharp.co.id"
const corsOrigins = (process.env.CORS_ORIGIN ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
app.use(corsOrigins.length ? cors({ origin: corsOrigins }) : cors());
app.use(express.json({ limit: '2mb' }));

app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, service: 'mis-infra-form', mail: (await mailConfigured()) ? 'smtp' : 'dev-outbox' });
  }),
);
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/assets', assetsRouter);
app.use('/api/dmr', dmrRouter);
app.use('/api/csv', csvRouter);
app.use('/api/branches', branchesRouter);
app.use('/api/net', netRouter);
app.use('/api/reference', referenceRouter);
app.use('/api/ad', adRouter);
app.use('/api/ham', hamRouter);
app.use('/api/label-profiles', labelProfilesRouter);
app.use('/api/procurement', procurementRouter);
app.use('/api/sync', syncRouter);
app.use('/api/forms', formsRouter);

// Development-only mailbox inspector so the notification flow can be verified
// without an SMTP server. Never exposed in production.
if (process.env.NODE_ENV !== 'production') {
  app.get('/api/dev/outbox', (_req, res) => res.json(outbox));
}

// ---------------------------------------------------------------------------
// Production web serving: with NODE_ENV=production (or SERVE_WEB=true) and a
// built web/dist present, Express serves the SPA itself — one port for UI +
// API (reverse-proxy it with nginx/IIS on the real server). In development
// the Vite dev server owns the UI and proxies /api here, so this stays off.
// ---------------------------------------------------------------------------
const serveWeb = process.env.NODE_ENV === 'production' || process.env.SERVE_WEB === 'true';
const webDistCandidates = [
  process.env.WEB_DIST,
  path.resolve(process.cwd(), 'web/dist'),
  path.resolve(process.cwd(), '../web/dist'),
  path.resolve(process.cwd(), '../../web/dist'),
].filter((p): p is string => Boolean(p));
const webDist = serveWeb
  ? webDistCandidates.find((p) => fs.existsSync(path.join(p, 'index.html'))) ?? null
  : null;

if (webDist) {
  app.use(express.static(webDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(webDist, 'index.html'));
  });
  console.log(`[mis-infra-form] serving built web from ${webDist}`);
}

app.use(errorHandler);

// ---------------------------------------------------------------------------
// Directory refresh: every 5 minutes the server re-pulls AD user objects and
// upserts them by Global ID (GAY, sAMAccountName), so Admin › AD users always
// shows a fresh binding list. Skipped silently while AD is not configured, and
// never runs twice in parallel with a manual "Sync now".
// ---------------------------------------------------------------------------
let adSyncRunning = false;
async function scheduledAdSync(origin: string) {
  if (adSyncRunning) return;
  adSyncRunning = true;
  try {
    const status = await adStatus();
    if (!status.configured) return;
    const result = await syncFromAd();
    console.log(`[ad] ${origin} sync · ${result.message}`);
  } catch (err) {
    console.warn(`[ad] ${origin} sync failed:`, err instanceof Error ? err.message : err);
  } finally {
    adSyncRunning = false;
  }
}

const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '0.0.0.0'; // 0.0.0.0 = every network interface
app.listen(port, host, () => {
  console.log(`[mis-infra-form] listening on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
  for (const ip of lanAddresses()) console.log(`[mis-infra-form]   network: http://${ip}:${port}`);
  backfillAssetTags().catch((e) => console.warn('[ham] tag backfill failed', e));
  // First pass shortly after boot, then every AD_SYNC_INTERVAL_MINUTES.
  setTimeout(() => scheduledAdSync('startup'), 15000);
  setInterval(() => scheduledAdSync('scheduled'), AD_SYNC_INTERVAL_MINUTES * 60 * 1000);
});
