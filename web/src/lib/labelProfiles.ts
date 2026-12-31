import type { LabelItem } from '../types';

// ---------------------------------------------------------------------------
// Label / barcode profiles — the browser-side twin of the server schema in
// server/src/routes/labelProfiles.routes.ts. Everything is expressed in
// millimetres and printer dots so what the preview shows is what the PD43
// prints (1 mm = dpi / 25.4 dots).
// ---------------------------------------------------------------------------

export type LineKey = 'name' | 'model' | 'sn' | 'branch' | 'holder';

export type TextAlign = 'left' | 'center' | 'right';

export interface LabelLine {
  key: LineKey;
  show: boolean;
  bold: boolean;
  sizePt: number;
  /** Anchor of the text box on the label, in millimetres (free layout). */
  xMm: number;
  yMm: number;
  /** Clockwise rotation in degrees, applied around the anchor. */
  rotation: number;
  /** How the text sits on the anchor: grows right / centred / grows left. */
  align: TextAlign;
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
    /**
     * Stable public address encoded into link payloads (e.g. the server's LAN
     * IP or production hostname). Blank = use this browser's address — which
     * is wrong for printed labels whenever someone browses via localhost.
     */
    baseUrl: string;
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

/** Type-size grid: font sizes snap to half a point while dragging a sizer. */
export const snapPt = (v: number) => Math.round(v * 2) / 2;

/** Printable type-size range (pt) shared by the editor sizers and the schema. */
export const SIZE_PT_MIN = 4;
export const SIZE_PT_MAX = 24;

/** QR symbol size range (mm) shared by the editor sizers and the schema. */
export const QR_SIZE_MIN = 8;
export const QR_SIZE_MAX = 60;

export interface Box { x: number; y: number; w: number; h: number }

/** Unrotated rect a text line occupies, honouring its alignment anchor. */
export function lineRect(l: LabelLine, font: 'sans' | 'mono'): Box {
  const w = estTextWidthMm(l, font);
  const h = lineHeightMm(l);
  const x = l.align === 'left' ? l.xMm : l.align === 'center' ? l.xMm - w / 2 : l.xMm - w;
  return { x, y: l.yMm, w, h };
}

/** Rotate a rect's corners around an anchor point and return the bounding box. */
export function rotatedBBox(r: Box, deg: number, ax: number, ay: number): Box {
  if (!deg) return r;
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [px, py] of [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]) {
    const dx = px - ax;
    const dy = py - ay;
    xs.push(ax + dx * c - dy * s);
    ys.push(ay + dx * s + dy * c);
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** The printed footprint (rotated bounding box) of a text line. */
export const lineBox = (l: LabelLine, font: 'sans' | 'mono'): Box =>
  rotatedBBox(lineRect(l, font), l.rotation, l.xMm, l.yMm);

/** The printed footprint of the QR symbol. */
export const qrBox = (p: LabelProfile): Box => ({ x: p.qr.xMm, y: p.qr.yMm, w: p.qr.sizeMm, h: p.qr.sizeMm });

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'middleY' | 'bottom' | 'distributeY';

/**
 * Alignment helpers over the visible lines: shift anchors so the printed
 * bounding boxes line up (edges, centres, or an even vertical spread).
 */
export function alignLines(lines: LabelLine[], mode: AlignMode, font: 'sans' | 'mono'): LabelLine[] {
  const shown = lines.filter((l) => l.show);
  if (shown.length < 2 && mode !== 'distributeY') return lines;
  const boxes = new Map(shown.map((l) => [l.key, lineBox(l, font)]));
  const edge = (b: Box, m: AlignMode) =>
    m === 'left' ? b.x : m === 'right' ? b.x + b.w : m === 'centerX' ? b.x + b.w / 2
    : m === 'top' ? b.y : m === 'bottom' ? b.y + b.h : m === 'middleY' ? b.y + b.h / 2 : b.y;

  const targets = shown.map((l) => edge(boxes.get(l.key)!, mode));
  let target: number;
  if (mode === 'distributeY') {
    const sorted = [...shown].sort((a, b) => edge(boxes.get(a.key)!, mode) - edge(boxes.get(b.key)!, mode));
    const first = edge(boxes.get(sorted[0].key)!, mode);
    const last = edge(boxes.get(sorted[sorted.length - 1].key)!, mode);
    const step = sorted.length > 1 ? (last - first) / (sorted.length - 1) : 0;
    const want = new Map(sorted.map((l, i) => [l.key, first + i * step]));
    return lines.map((l) => (want.has(l.key) ? { ...l, yMm: snapMm(l.yMm + (want.get(l.key)! - edge(boxes.get(l.key)!, mode))) } : l));
  }
  if (mode === 'centerX' || mode === 'middleY') target = targets.reduce((a, b) => a + b, 0) / targets.length;
  else if (mode === 'left' || mode === 'top') target = Math.min(...targets);
  else target = Math.max(...targets);

  const horiz = mode === 'left' || mode === 'centerX' || mode === 'right';
  return lines.map((l) => {
    const b = boxes.get(l.key);
    if (!b) return l;
    const delta = target - edge(b, mode);
    return horiz ? { ...l, xMm: snapMm(l.xMm + delta) } : { ...l, yMm: snapMm(l.yMm + delta) };
  });
}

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
    // Legacy rows may lack the newer fields at runtime, hence the Partial cast.
    const src = l as Partial<LabelLine> & Pick<LabelLine, 'key' | 'show' | 'bold' | 'sizePt' | 'xMm' | 'yMm'>;
    const nl: LabelLine = { rotation: 0, align: 'left', ...src };
    if (typeof nl.xMm !== 'number' || Number.isNaN(nl.xMm)) nl.xMm = qr.enabled ? colX : 2;
    if (typeof nl.yMm !== 'number' || Number.isNaN(nl.yMm)) nl.yMm = snapMm(y);
    if (typeof nl.rotation !== 'number' || Number.isNaN(nl.rotation)) nl.rotation = 0;
    if (nl.align !== 'left' && nl.align !== 'center' && nl.align !== 'right') nl.align = 'left';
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
      { key: 'name', show: true, bold: true, sizePt: 10, xMm: 22, yMm: 2.5, rotation: 0, align: 'left' },
      { key: 'model', show: true, bold: false, sizePt: 7, xMm: 22, yMm: 7.5, rotation: 0, align: 'left' },
      { key: 'sn', show: true, bold: false, sizePt: 7, xMm: 22, yMm: 11, rotation: 0, align: 'left' },
      { key: 'branch', show: true, bold: false, sizePt: 6.5, xMm: 22, yMm: 14.5, rotation: 0, align: 'left' },
      { key: 'holder', show: true, bold: false, sizePt: 6.5, xMm: 22, yMm: 17.5, rotation: 0, align: 'left' },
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
        qr: { enabled: true, ecc: 'M', sizeMm: d.qrSizeMm, quietModules: 2, data: 'url', custom: '', baseUrl: '', ...d.qrPos },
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
    qr: {
      ...raw.qr,
      data: (qrData ?? 'url') as LabelProfile['qr']['data'],
      baseUrl: typeof raw.qr?.baseUrl === 'string' ? raw.qr.baseUrl : '',
    },
    lines,
  };
  if (p.id === 'pd43-60x35') {
    const d = pd43Default();
    // Sizes are user-owned: a saved value wins whenever it is a sane number,
    // the shipped default only fills gaps (older blobs predating sizing).
    const num = (v: unknown, lo: number, hi: number, fb: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : fb;
    p.qr.sizeMm = num(raw.qr?.sizeMm, QR_SIZE_MIN, QR_SIZE_MAX, d.qrSizeMm);
    p.lines = d.lines.map((l) => {
      const saved = lines.find((x) => x.key === l.key);
      return {
        ...l,
        show: typeof saved?.show === 'boolean' ? saved.show : l.show,
        bold: typeof saved?.bold === 'boolean' ? saved.bold : l.bold,
        sizePt: num(saved?.sizePt, SIZE_PT_MIN, SIZE_PT_MAX, l.sizePt),
        xMm: typeof saved?.xMm === 'number' ? saved.xMm : l.xMm,
        yMm: typeof saved?.yMm === 'number' ? saved.yMm : l.yMm,
        rotation: typeof saved?.rotation === 'number' ? saved.rotation : l.rotation,
        align: saved?.align ?? l.align,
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

/** QR base mode: follow this host's current network address (see /api/net/host). */
export const AUTO_BASE = 'auto';

/**
 * Base address encoded into QR link payloads:
 * - `auto`  → the server's CURRENT LAN address (`autoBase`), so a host that
 *   roams networks never prints stale IPs into its labels;
 * - a literal URL → used verbatim (fixed hostname / reverse proxy);
 * - blank → the browser's own origin.
 * Trailing slashes are trimmed so `${base}/assets/…` never doubles up.
 */
export function publicBase(p: LabelProfile, origin: string, autoBase?: string | null): string {
  const b = (p.qr.baseUrl ?? '').trim();
  if (b === AUTO_BASE) return (autoBase?.trim() || origin).replace(/\/+$/, '');
  return (b || origin).replace(/\/+$/, '');
}

/**
 * Compose the auto base: the server's preferred LAN IP with the port the
 * browser is already using for the web app (5173 in dev, 4000 single-port
 * prod, 80/443 behind a proxy). Returns null when the server reports no
 * LAN address (loopback-only).
 */
export function autoBaseUrl(preferred: string | null, origin: string): string | null {
  if (!preferred) return null;
  try {
    const u = new URL(origin);
    u.hostname = preferred;
    return u.toString().replace(/\/$/, '');
  } catch {
    return `http://${preferred}`;
  }
}

/** Resolve a `{sn} {name} {id} {computer} {url}` template against an asset. */
export function fillTemplate(tpl: string, item: LabelItem, base: string): string {
  return tpl
    .replaceAll('{sn}', item.serialNumber ?? '')
    .replaceAll('{name}', item.computerName)
    .replaceAll('{computer}', item.computerName)
    .replaceAll('{id}', item.id)
    .replaceAll('{url}', `${base}/assets/${item.id}`);
}

export function qrPayload(p: LabelProfile, item: LabelItem, origin: string, autoBase?: string | null): string {
  const base = publicBase(p, origin, autoBase);
  switch (p.qr.data) {
    case 'url': return `${base}/assets/${item.id}`;
    case 'name': return item.computerName;
    default: return fillTemplate(p.qr.custom || '{name}', item, base);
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

interface NamedBox extends Box { name: string }

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Fit audit for the free-position layout (rotation-aware bounding boxes):
 * every element must stay on the stock and text must not sit on top of the
 * QR (scan reliability). Returns human-readable warnings; an empty array
 * means the profile should print without clipping.
 */
export function fitWarnings(p: LabelProfile): string[] {
  const out: string[] = [];
  const boxes: NamedBox[] = [];
  if (p.qr.enabled) boxes.push({ name: 'QR', ...qrBox(p) });
  for (const l of p.lines.filter((x) => x.show)) {
    boxes.push({ name: LINE_LABELS[l.key], ...lineBox(l, p.font) });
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
