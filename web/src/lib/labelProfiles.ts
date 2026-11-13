import type { LabelItem } from '../types';

// ---------------------------------------------------------------------------
// Label / barcode profiles — the browser-side twin of the server schema in
// server/src/routes/labelProfiles.routes.ts. Everything is expressed in
// millimetres and printer dots so what the preview shows is what the PD43
// prints (1 mm = dpi / 25.4 dots).
// ---------------------------------------------------------------------------

export type LineKey = 'name' | 'model' | 'sn' | 'branch' | 'holder';

export interface LabelLine {
  key: LineKey;
  show: boolean;
  bold: boolean;
  sizePt: number;
  /** Top-left of the text box on the label, in millimetres (free layout). */
  xMm: number;
  yMm: number;
}

export interface LabelProfile {
  id: string;
  name: string;
  printer: string;
  dpi: 203 | 300;
  widthMm: number;
  heightMm: number;
  gapMm: number;
  font: 'sans' | 'mono';
  qr: {
    enabled: boolean;
    ecc: 'L' | 'M' | 'Q' | 'H';
    sizeMm: number;
    quietModules: number;
    data: 'url' | 'name' | 'custom';
    custom: string;
    /** Top-left of the QR symbol on the label, in millimetres (free layout). */
    xMm: number;
    yMm: number;
  };
  lines: LabelLine[];
}

export interface LabelProfileStore {
  profiles: LabelProfile[];
  activeId: string;
}

export const LINE_LABELS: Record<LineKey, string> = {
  name: 'Computer / display name',
  model: 'Category · model',
  sn: 'Serial number',
  branch: 'Branch · room',
  holder: 'Holder',
};

export const LINE_SPACING = 1.32; // leading multiplier used by the fit check
export const PX_PER_MM = 96 / 25.4; // CSS millimetre in screen pixels at zoom 1

export const mmToDots = (mm: number, dpi: number) => Math.round((mm / 25.4) * dpi);
export const ptToMm = (pt: number) => pt * 0.3528;

const LINE_KEYS: LineKey[] = ['name', 'model', 'sn', 'branch', 'holder'];

/** Typical character count per line kind — used for width estimates. */
export const TYPICAL_CHARS: Record<LineKey, number> = { name: 16, model: 26, sn: 14, branch: 18, holder: 14 };

/** Estimated printed width (mm) of a text line holding a typical value. */
export function estTextWidthMm(l: LabelLine, font: 'sans' | 'mono'): number {
  return TYPICAL_CHARS[l.key] * ptToMm(l.sizePt) * (font === 'mono' ? 0.62 : 0.55);
}

/** Estimated printed height (mm) of one text line incl. leading. */
export const lineHeightMm = (l: LabelLine) => ptToMm(l.sizePt) * LINE_SPACING;

/** Layout grid: positions snap to half a millimetre. */
export const snapMm = (v: number) => Math.round(v * 2) / 2;

/**
 * Fill in missing layout coordinates (profiles saved before the free-layout
 * editor): QR top-left, then the text lines stacked in the column beside it.
 */
export function ensureLayout(p: LabelProfile): LabelProfile {
  const qr = { ...p.qr };
  if (typeof qr.xMm !== 'number' || Number.isNaN(qr.xMm)) qr.xMm = 2;
  if (typeof qr.yMm !== 'number' || Number.isNaN(qr.yMm)) qr.yMm = 2;
  const colX = snapMm(Math.min(Math.max(2, qr.xMm + qr.sizeMm + 2), Math.max(2, p.widthMm - 20)));
  let y = 2;
  const lines = p.lines.map((l) => {
    const nl = { ...l };
    if (typeof nl.xMm !== 'number' || Number.isNaN(nl.xMm)) nl.xMm = qr.enabled ? colX : 2;
    if (typeof nl.yMm !== 'number' || Number.isNaN(nl.yMm)) nl.yMm = snapMm(y);
    y = Math.max(y, nl.yMm) + lineHeightMm(nl) + 0.8;
    return nl;
  });
  return { ...p, qr, lines };
}

/** Shipped defaults for the PD43 stock profile: big QR, big legible type. */
export function pd43Default(): { qrSizeMm: number; qrPos: { xMm: number; yMm: number }; lines: LabelLine[] } {
  return {
    qrSizeMm: 18,
    qrPos: { xMm: 2, yMm: 2 },
    lines: [
      { key: 'name', show: true, bold: true, sizePt: 10, xMm: 22, yMm: 2.5 },
      { key: 'model', show: true, bold: false, sizePt: 7, xMm: 22, yMm: 7.5 },
      { key: 'sn', show: true, bold: false, sizePt: 7, xMm: 22, yMm: 11 },
      { key: 'branch', show: true, bold: false, sizePt: 6.5, xMm: 22, yMm: 14.5 },
      { key: 'holder', show: true, bold: false, sizePt: 6.5, xMm: 22, yMm: 17.5 },
    ],
  };
}

/** Fallback used while the store is loading or if the API is unreachable. */
export function fallbackStore(): LabelProfileStore {
  const d = pd43Default();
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
        qr: { enabled: true, ecc: 'M', sizeMm: d.qrSizeMm, quietModules: 2, data: 'url', custom: '', ...d.qrPos },
        lines: structuredClone(d.lines),
      },
    ],
  };
}

export function newProfileId() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Migrate profiles saved under older schemas: drop retired "tag" text lines
 * and payloads, drop the retired Code 128 section, and lift the shipped PD43
 * stock profile to the current bigger-type defaults. The object is rebuilt
 * explicitly so unknown legacy keys are ignored by construction.
 */
export function migrateProfile(raw: LabelProfile & { code128?: unknown }): LabelProfile {
  const qrData = (raw.qr?.data as string) === 'tag' ? 'name' : raw.qr?.data;
  const lines = ((raw.lines ?? []) as { key: string }[])
    .filter((l) => (LINE_KEYS as string[]).includes(l.key)) as LabelLine[];
  const have = new Set(lines.map((l) => l.key));
  for (const key of LINE_KEYS) {
    // Coordinates are filled in by ensureLayout below (omitted → undefined).
    if (!have.has(key)) lines.push({ key, show: false, bold: false, sizePt: 7 } as LabelLine);
  }
  const p: LabelProfile = {
    id: raw.id,
    name: raw.name,
    printer: raw.printer,
    dpi: raw.dpi,
    widthMm: raw.widthMm,
    heightMm: raw.heightMm,
    gapMm: raw.gapMm,
    font: raw.font,
    qr: { ...raw.qr, data: (qrData ?? 'url') as LabelProfile['qr']['data'] },
    lines,
  };
  if (p.id === 'pd43-60x35') {
    const d = pd43Default();
    p.qr.sizeMm = d.qrSizeMm;
    // Keep the user's show/hide choices and dragged positions, refresh sizes
    // to the bigger defaults.
    p.lines = d.lines.map((l) => {
      const saved = lines.find((x) => x.key === l.key);
      return {
        ...l,
        show: saved?.show ?? l.show,
        xMm: typeof saved?.xMm === 'number' ? saved.xMm : l.xMm,
        yMm: typeof saved?.yMm === 'number' ? saved.yMm : l.yMm,
      };
    });
  }
  const laid = ensureLayout(p);
  // Normalise every coordinate to the 0.5 mm grid the editor snaps to.
  laid.qr.xMm = snapMm(laid.qr.xMm);
  laid.qr.yMm = snapMm(laid.qr.yMm);
  laid.lines = laid.lines.map((l) => ({ ...l, xMm: snapMm(l.xMm), yMm: snapMm(l.yMm) }));
  return laid;
}

export function cloneProfile(p: LabelProfile, name?: string): LabelProfile {
  return structuredClone({ ...p, id: newProfileId(), name: name ?? `${p.name} copy` });
}

/** Resolve a `{sn} {name} {id} {computer} {url}` template against an asset. */
export function fillTemplate(tpl: string, item: LabelItem, origin: string): string {
  return tpl
    .replaceAll('{sn}', item.serialNumber ?? '')
    .replaceAll('{name}', item.computerName)
    .replaceAll('{computer}', item.computerName)
    .replaceAll('{id}', item.id)
    .replaceAll('{url}', `${origin}/assets/${item.id}`);
}

export function qrPayload(p: LabelProfile, item: LabelItem, origin: string): string {
  switch (p.qr.data) {
    case 'url': return `${origin}/assets/${item.id}`;
    case 'name': return item.computerName;
    default: return fillTemplate(p.qr.custom || '{name}', item, origin);
  }
}

export function lineText(key: LineKey, item: LabelItem, makeModelText: (i: LabelItem) => string): string {
  switch (key) {
    case 'name': return item.computerName;
    case 'model': return makeModelText(item);
    case 'sn': return item.serialNumber ? `S/N ${item.serialNumber}` : '';
    case 'branch': return item.branch?.name ?? '';
    case 'holder': return item.user?.userName ?? '';
  }
}

interface Box { name: string; x: number; y: number; w: number; h: number }

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Fit audit for the free-position layout: every element must stay on the
 * stock and text must not sit on top of the QR (scan reliability). Returns
 * human-readable warnings; an empty array means the profile should print
 * without clipping.
 */
export function fitWarnings(p: LabelProfile): string[] {
  const out: string[] = [];
  const boxes: Box[] = [];
  if (p.qr.enabled) boxes.push({ name: 'QR', x: p.qr.xMm, y: p.qr.yMm, w: p.qr.sizeMm, h: p.qr.sizeMm });
  for (const l of p.lines.filter((x) => x.show)) {
    boxes.push({ name: LINE_LABELS[l.key], x: l.xMm, y: l.yMm, w: estTextWidthMm(l, p.font), h: lineHeightMm(l) });
  }

  for (const b of boxes) {
    if (b.x < 0 || b.y < 0) out.push(`${b.name} sits off the label (negative position).`);
    if (b.x + b.w > p.widthMm) out.push(`${b.name} runs off the right edge by ${(b.x + b.w - p.widthMm).toFixed(1)} mm.`);
    if (b.y + b.h > p.heightMm) out.push(`${b.name} runs off the bottom edge by ${(b.y + b.h - p.heightMm).toFixed(1)} mm.`);
  }

  const qr = boxes[0];
  if (p.qr.enabled) {
    for (const b of boxes.slice(1)) {
      if (overlaps(qr, b)) out.push(`“${b.name}” overlaps the QR code — keep ≈2 mm clear so scans stay reliable.`);
    }
  }
  return out;
}
