import { useRef, useState } from 'react';
import type { LabelItem } from '../../types';
import {
  PX_PER_MM, QR_SIZE_MAX, QR_SIZE_MIN, SIZE_PT_MAX, SIZE_PT_MIN,
  lineBox, lineRect, qrBox, qrPayload, snapMm, snapPt,
  type Box, type LabelLine, type LabelProfile, type LineKey,
} from '../../lib/labelProfiles';
import { QrSvg } from './Barcode';
import { labelFontFamily, labelLines, lineTransform } from './LabelPreview';

// ---------------------------------------------------------------------------
// Free-position layout editor: the true-scale label face where the QR symbol
// and every text box can be dragged to its printed position (rotation and
// alignment aware). Sizing is real: the QR grows from its corner handle and
// each text box carries a side sizer that scales the type (the handle stays
// glued to the edge it is pulled, honouring the line's alignment). While
// dragging, magnetic guides snap edges and centres to the other elements.
// Positions snap to 0.5 mm, type to 0.5 pt, everything clamps to the stock.
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const GUIDE_TOLERANCE_MM = 0.8;

interface DragState {
  kind: 'qr' | 'line';
  key?: LineKey;
  mode: 'move' | 'resize' | 'textsize';
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  origSize: number;
  /** Type size (pt) and printed width (mm) at the start of a textsize drag. */
  origPt: number;
  origW: number;
  /** Pointer-delta → width factor for the grabbed edge (centre grows ×2). */
  grow: number;
  /** Rotation of the grabbed box, to project pointer delta onto its axis. */
  cos: number;
  sin: number;
  /** Constant offset from anchor to the element's printed bounding box. */
  boxOx: number;
  boxOy: number;
  boxW: number;
  boxH: number;
}

const edgesX = (b: Box) => [b.x, b.x + b.w / 2, b.x + b.w];
const edgesY = (b: Box) => [b.y, b.y + b.h / 2, b.y + b.h];

export function LabelLayoutEditor({
  profile, item, origin, zoom, onQr, onLine, autoBase,
}: {
  profile: LabelProfile;
  item: LabelItem;
  origin: string;
  zoom: number;
  autoBase?: string | null;
  onQr: (patch: Partial<LabelProfile['qr']>) => void;
  onLine: (key: LineKey, patch: Partial<Pick<LabelLine, 'xMm' | 'yMm' | 'sizePt'>>) => void;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const refs = useRef<Record<string, HTMLDivElement | null>>({});

  const mm = (px: number) => px / (PX_PER_MM * zoom);
  const lines = labelLines(profile, item);

  const beginMove = (e: React.PointerEvent, kind: 'qr' | 'line', key: LineKey | undefined, box: Box, anchor: { x: number; y: number }) => {
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    setGuides({ v: [], h: [] });
    setDrag({
      kind, key, mode: 'move', startX: e.clientX, startY: e.clientY,
      origX: anchor.x, origY: anchor.y, origSize: 0,
      origPt: 0, origW: 0, grow: 0, cos: 1, sin: 0,
      boxOx: box.x - anchor.x, boxOy: box.y - anchor.y, boxW: box.w, boxH: box.h,
    });
  };

  const beginResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    setGuides({ v: [], h: [] });
    setDrag({
      kind: 'qr', mode: 'resize', startX: e.clientX, startY: e.clientY,
      origX: profile.qr.xMm, origY: profile.qr.yMm, origSize: profile.qr.sizeMm,
      origPt: 0, origW: 0, grow: 0, cos: 1, sin: 0,
      boxOx: 0, boxOy: 0, boxW: 0, boxH: 0,
    });
  };

  /**
   * Grab a text box's side sizer. The pulled edge stays under the pointer:
   * left-aligned type grows right (east edge, ×1), centred type grows both
   * ways (east edge moves half as far, ×2), right-aligned type grows left
   * (west edge, ×−1). Pointer deltas are projected onto the box's rotated
   * axis so sizers work at any rotation.
   */
  const beginTextSize = (e: React.PointerEvent, l: LabelLine, side: 'east' | 'west') => {
    e.preventDefault();
    e.stopPropagation();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    setGuides({ v: [], h: [] });
    const t = (l.rotation * Math.PI) / 180;
    setDrag({
      kind: 'line', key: l.key, mode: 'textsize', startX: e.clientX, startY: e.clientY,
      origX: l.xMm, origY: l.yMm, origSize: 0,
      origPt: l.sizePt, origW: lineRect(l, profile.font).w,
      grow: l.align === 'center' ? 2 : side === 'east' ? 1 : -1,
      cos: Math.cos(t), sin: Math.sin(t),
      boxOx: 0, boxOy: 0, boxW: 0, boxH: 0,
    });
  };

  /** Magnetic alignment: snap the dragged box's edges/centres to the others'. */
  const applyGuides = (cx: number, cy: number, draggedId: string) => {
    if (!drag) return { x: cx, y: cy };
    const dragged: Box = { x: cx + drag.boxOx, y: cy + drag.boxOy, w: drag.boxW, h: drag.boxH };
    const others: Box[] = [];
    if (profile.qr.enabled && draggedId !== 'qr') others.push(qrBox(profile));
    for (const l of profile.lines.filter((x) => x.show && x.key !== draggedId)) others.push(lineBox(l, profile.font));

    let x = cx;
    let y = cy;
    const v: number[] = [];
    const h: number[] = [];
    let bestV = GUIDE_TOLERANCE_MM;
    let bestH = GUIDE_TOLERANCE_MM;
    for (const o of others) {
      for (const oe of edgesX(o)) {
        for (const de of edgesX(dragged)) {
          const d = oe - de;
          if (Math.abs(d) < Math.abs(bestV)) { bestV = d; v.length = 0; v.push(oe); }
        }
      }
      for (const oe of edgesY(o)) {
        for (const de of edgesY(dragged)) {
          const d = oe - de;
          if (Math.abs(d) < Math.abs(bestH)) { bestH = d; h.length = 0; h.push(oe); }
        }
      }
    }
    if (v.length) x = snapMm(cx + bestV);
    if (h.length) y = snapMm(cy + bestH);
    setGuides({ v, h });
    return { x, y };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const dx = mm(e.clientX - drag.startX);
    const dy = mm(e.clientY - drag.startY);
    if (drag.mode === 'resize') {
      const size = snapMm(clamp(
        drag.origSize + Math.max(dx, dy),
        QR_SIZE_MIN,
        Math.min(QR_SIZE_MAX, profile.widthMm - drag.origX, profile.heightMm - drag.origY),
      ));
      onQr({ sizeMm: size });
      return;
    }
    if (drag.mode === 'textsize' && drag.key) {
      // Pointer travel along the box's own axis → new printed width → type size.
      const local = dx * drag.cos + dy * drag.sin;
      const newW = Math.max(3, drag.origW + local * drag.grow);
      const pt = clamp(snapPt((drag.origPt * newW) / drag.origW), SIZE_PT_MIN, SIZE_PT_MAX);
      onLine(drag.key, { sizePt: pt });
      return;
    }
    const rawX = snapMm(clamp(drag.origX + dx, 0, profile.widthMm));
    const rawY = snapMm(clamp(drag.origY + dy, 0, profile.heightMm));
    const id = drag.kind === 'qr' ? 'qr' : drag.key ?? '';
    const { x, y } = applyGuides(rawX, rawY, id);
    if (drag.kind === 'qr') onQr({ xMm: x, yMm: y });
    else if (drag.key) onLine(drag.key, { xMm: x, yMm: y });
  };

  const endDrag = () => {
    setDrag(null);
    setGuides({ v: [], h: [] });
  };

  const activeId = drag ? (drag.kind === 'qr' ? 'qr' : drag.key ?? null) : null;

  const chip = (id: string, x: number, y: number, text: string) =>
    activeId === id ? (
      <span
        className="pointer-events-none absolute z-10 rounded-md bg-[#0071e3] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white shadow-sm"
        style={{ left: `${x * zoom}mm`, top: `${Math.max(0, y - 4) * zoom}mm` }}
      >
        {text}
      </span>
    ) : null;

  const ring = (id: string) =>
    activeId === id || hover === id ? { boxShadow: '0 0 0 1px rgba(0,113,227,.65)', borderRadius: 2 } : undefined;

  return (
    <div
      className="relative select-none"
      style={{ width: `${profile.widthMm * zoom}mm`, height: `${profile.heightMm * zoom}mm`, touchAction: 'none' }}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="absolute left-0 top-0" style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}>
        <div
          className="label-face"
          style={{ width: `${profile.widthMm}mm`, height: `${profile.heightMm}mm`, fontFamily: labelFontFamily(profile.font) }}
        >
          {profile.qr.enabled && (
            <div
              ref={(el) => { refs.current.qr = el; }}
              className="cursor-move"
              style={{ position: 'absolute', left: `${profile.qr.xMm}mm`, top: `${profile.qr.yMm}mm`, lineHeight: 0, ...ring('qr') }}
              onPointerDown={(e) => beginMove(e, 'qr', undefined, qrBox(profile), { x: profile.qr.xMm, y: profile.qr.yMm })}
              onPointerEnter={() => setHover('qr')}
              onPointerLeave={() => setHover(null)}
              title="Drag to move the QR code"
            >
              <QrSvg
                text={qrPayload(profile, item, origin, autoBase)}
                sizeMm={profile.qr.sizeMm}
                dpi={profile.dpi}
                ecc={profile.qr.ecc}
                quietModules={profile.qr.quietModules}
              />
              <span
                className="absolute cursor-nwse-resize rounded-[2px] border border-white bg-[#0071e3]"
                style={{ right: '-1mm', bottom: '-1mm', width: '2.6mm', height: '2.6mm' }}
                onPointerDown={beginResize}
                title="Drag to resize the QR code"
              />
            </div>
          )}
          {lines.map(({ l, text }) => {
            const sizerSide = l.align === 'right' ? 'west' : 'east';
            const lit = hover === l.key || activeId === l.key;
            return (
              <div
                key={l.key}
                ref={(el) => { refs.current[l.key] = el; }}
                className="cursor-move"
                style={{
                  position: 'absolute',
                  left: `${l.xMm}mm`,
                  top: `${l.yMm}mm`,
                  maxWidth: `${Math.max(4, profile.widthMm - l.xMm - 1)}mm`,
                  transformOrigin: '0 0',
                  transform: lineTransform(l),
                  ...ring(l.key),
                }}
                onPointerDown={(e) => beginMove(e, 'line', l.key, lineBox(l, profile.font), { x: l.xMm, y: l.yMm })}
                onPointerEnter={() => setHover(l.key)}
                onPointerLeave={() => setHover(null)}
                title={`Drag to move · pull the side sizer to change the type size · ${l.rotation}° · ${l.align}`}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: `${l.sizePt}pt`,
                    fontWeight: l.bold ? 700 : 500,
                    lineHeight: 1.32,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    color: '#000',
                  }}
                >
                  {text}
                </span>
                <span
                  data-sizer={l.key}
                  className="cursor-ew-resize rounded-[1px] border border-white bg-[#0071e3] transition-opacity"
                  style={{
                    position: 'absolute',
                    top: '50%',
                    [sizerSide === 'east' ? 'right' : 'left']: '-1.1mm',
                    transform: 'translateY(-50%)',
                    width: '1.6mm',
                    height: `${Math.max(4, l.sizePt * 0.5)}mm`,
                    opacity: lit ? 1 : 0.45,
                  }}
                  onPointerDown={(e) => beginTextSize(e, l, sizerSide)}
                  title={`Drag to scale the type (${l.sizePt} pt)`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Magnetic alignment guides (screen space, crisp at any zoom) */}
      {guides.v.map((g) => (
        <span key={`v${g}`} className="pointer-events-none absolute top-0 h-full w-px bg-[#0071e3]/60" style={{ left: `${g * zoom}mm` }} />
      ))}
      {guides.h.map((g) => (
        <span key={`h${g}`} className="pointer-events-none absolute left-0 w-full h-px bg-[#0071e3]/60" style={{ top: `${g * zoom}mm` }} />
      ))}

      {profile.qr.enabled &&
        chip('qr', profile.qr.xMm, profile.qr.yMm, drag?.mode === 'resize' ? `${profile.qr.sizeMm} mm` : `${profile.qr.xMm} · ${profile.qr.yMm} mm`)}
      {lines.map(({ l }) =>
        chip(
          l.key, l.xMm, l.yMm,
          drag?.mode === 'textsize' && drag.key === l.key
            ? `${l.sizePt} pt`
            : `${l.xMm} · ${l.yMm} mm${l.rotation ? ` · ${l.rotation}°` : ''}`,
        ),
      )}
    </div>
  );
}
