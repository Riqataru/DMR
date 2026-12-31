import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../lib/auth.js';
import { asyncHandler } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

// ---------------------------------------------------------------------------
// /api/label-profiles — printable label / barcode profiles (e.g. Intermec PD43
// on 60 × 35 mm die-cut stock). Stored as one JSON blob in SystemSetting so
// every workstation prints identically. GET: any staff. PUT: admin.
// ---------------------------------------------------------------------------

const SETTING_KEY = 'label.profiles';

const lineKey = z.enum(['tag', 'name', 'model', 'sn', 'branch', 'holder']);
const posMm = z.number().min(0).max(220);

const lineSchema = z.object({
  key: lineKey,
  show: z.boolean(),
  bold: z.boolean(),
  sizePt: z.number().min(4).max(24),
  xMm: posMm,
  yMm: posMm,
  rotation: z.number().min(-360).max(360).default(0),
  align: z.enum(['left', 'center', 'right']).default('left'),
});

const profileSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  printer: z.string().max(120),
  dpi: z.union([z.literal(203), z.literal(300)]),
  widthMm: z.number().min(20).max(220),
  heightMm: z.number().min(10).max(220),
  gapMm: z.number().min(0).max(10),
  font: z.enum(['sans', 'mono']),
  qr: z.object({
    enabled: z.boolean(),
    ecc: z.enum(['L', 'M', 'Q', 'H']),
    sizeMm: z.number().min(8).max(60),
    quietModules: z.number().int().min(0).max(8),
    data: z.enum(['url', 'name', 'custom']),
    custom: z.string().max(200),
    baseUrl: z.string().max(200),
    xMm: posMm,
    yMm: posMm,
  }),
  lines: z.array(lineSchema).min(1).max(8),
});

const storeSchema = z.object({
  profiles: z.array(profileSchema).min(1).max(20),
  activeId: z.string().min(1).max(40),
});

export type LabelProfileStore = z.infer<typeof storeSchema>;

/** Out-of-the-box profile for the MIS Intermec PD43 on 60 × 35 mm die-cut labels. */
export function defaultLabelProfiles(): LabelProfileStore {
  return {
    activeId: 'pd43-60x35',
    profiles: [
      {
        id: 'pd43-60x35',
        name: 'PD43 · 60 × 35 mm asset tag',
        printer: 'Intermec PD43 (203 dpi, die-cut 60 × 35 mm)',
        dpi: 203,
        widthMm: 60,
        heightMm: 35,
        gapMm: 3,
        font: 'sans',
        qr: { enabled: true, ecc: 'M', sizeMm: 18, quietModules: 2, data: 'url', custom: '', baseUrl: '', xMm: 2, yMm: 2 },
        lines: [
          { key: 'name', show: true, bold: true, sizePt: 10, xMm: 22, yMm: 2.5, rotation: 0, align: 'left' },
          { key: 'model', show: true, bold: false, sizePt: 7, xMm: 22, yMm: 7.5, rotation: 0, align: 'left' },
          { key: 'sn', show: true, bold: false, sizePt: 7, xMm: 22, yMm: 11, rotation: 0, align: 'left' },
          { key: 'branch', show: true, bold: false, sizePt: 6.5, xMm: 22, yMm: 14.5, rotation: 0, align: 'left' },
          { key: 'holder', show: true, bold: false, sizePt: 6.5, xMm: 22, yMm: 17.5, rotation: 0, align: 'left' },
        ],
      },
    ],
  };
}

export const labelProfilesRouter = Router();
labelProfilesRouter.use(requireAuth, requireRole('ADMIN'));

async function readStore(): Promise<LabelProfileStore> {
  const row = await prisma.systemSetting.findUnique({ where: { key: SETTING_KEY } });
  if (!row?.value) return defaultLabelProfiles();
  try {
    return storeSchema.parse(sanitizeRaw(JSON.parse(row.value)));
  } catch {
    // Corrupt or legacy blob: fall back to the built-in profile instead of 500.
    return defaultLabelProfiles();
  }
}

const LINE_KEYS = new Set(['name', 'model', 'sn', 'branch', 'holder']);

/**
 * Strip retired barcode features from stored JSON ("tag" lines / payloads)
 * and fill layout coordinates for profiles saved before the free-position
 * editor existed (QR top-left, text stacked in the column beside it).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeRaw(raw: any): any {
  if (!raw || !Array.isArray(raw.profiles)) return raw;
  return {
    ...raw,
    profiles: raw.profiles.map((p: any) => {
      const qr = p?.qr ? { ...p.qr, data: p.qr.data === 'tag' ? 'name' : p.qr.data } : p?.qr;
      if (qr) {
        if (typeof qr.baseUrl !== 'string') qr.baseUrl = '';
        if (typeof qr.xMm !== 'number') qr.xMm = 2;
        if (typeof qr.yMm !== 'number') qr.yMm = 2;
        // Clamp sizes into the schema range so one odd number in a saved blob
        // cannot fail validation and drop the whole store back to defaults.
        if (typeof qr.sizeMm !== 'number') qr.sizeMm = 18;
        qr.sizeMm = Math.min(60, Math.max(8, qr.sizeMm));
        if (typeof qr.quietModules !== 'number') qr.quietModules = 2;
      }
      const lines = Array.isArray(p?.lines) ? p.lines.filter((l: any) => LINE_KEYS.has(l?.key)) : p?.lines;
      if (Array.isArray(lines)) {
        const snap = (v: number) => Math.round(v * 2) / 2;
        const colX = snap(qr?.enabled ? Math.min(qr.xMm + (qr.sizeMm ?? 18) + 2, Math.max(2, (p?.widthMm ?? 60) - 20)) : 2);
        let y = 2;
        for (const l of lines) {
          if (typeof l.xMm !== 'number') l.xMm = colX;
          if (typeof l.yMm !== 'number') l.yMm = snap(y);
          if (typeof l.rotation !== 'number') l.rotation = 0;
          if (!['left', 'center', 'right'].includes(l.align)) l.align = 'left';
          if (typeof l.show !== 'boolean') l.show = true;
          if (typeof l.bold !== 'boolean') l.bold = false;
          if (typeof l.sizePt !== 'number') l.sizePt = 7;
          l.sizePt = Math.min(24, Math.max(4, l.sizePt));
          y = Math.max(y, l.yMm) + l.sizePt * 0.3528 * 1.32 + 0.8;
        }
      }
      return { ...p, qr, lines };
    }),
  };
}

// GET /api/label-profiles
labelProfilesRouter.get(
  '/',
  asyncHandler(async (_req, res) => res.json(await readStore())),
);

// PUT /api/label-profiles — replace the whole store (profiles + active id)
labelProfilesRouter.put(
  '/',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const store = storeSchema.parse(req.body);
    if (!store.profiles.some((p) => p.id === store.activeId)) store.activeId = store.profiles[0].id;
    await prisma.systemSetting.upsert({
      where: { key: SETTING_KEY },
      update: { value: JSON.stringify(store) },
      create: { key: SETTING_KEY, value: JSON.stringify(store) },
    });
    res.json(store);
  }),
);
