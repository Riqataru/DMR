import { useRef, useState } from 'react';
import type { LabelItem } from '../../types';
import {
  PX_PER_MM, lineHeightMm, qrPayload, type LabelProfile, type LineKey,
} from '../../lib/labelProfiles';
import { QrSvg } from './Barcode';
import { labelFontFamily, labelLines } from './LabelPreview';

// ---------------------------------------------------------------------------
// Free-position layout editor: the true-scale label face where the QR symbol
// and every text box can be dragged to its printed position, and the QR
// resized from its corner handle. Coordinates snap to 0.5 mm and are clamped
// to the stock so nothing can be dragged off the label.
// ---------------------------------------------------------------------------

const snap = (v: number) => Math.round(v * 2) / 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface DragState {
  kind: 'qr' | 'line';
  key?: LineKey;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  origSize: number;
  wMm: number;
  hMm: number;
}

export function LabelLayoutEditor({
  profile, item, origin, zoom, onQr, onLine,
}: {
  profile: LabelProfile;
  item: LabelItem;
  origin: string;
  zoom: number;
  onQr: (patch: Partial<LabelProfile['qr']>) => void;
  onLine: (key: LineKey, patch: { xMm: number; yMm: number }) => void;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const refs = useRef<Record<string, HTMLDivElement | null>>({});

  const mm = (px: number) => px / (PX_PER_MM * zoom);

  const capture = (el: HTMLElement, id: number) => {
    try { el.setPointerCapture(id); } catch { /* synthetic pointers may not be capturable */ }
  };

  const beginMove = (e: React.PointerEvent, kind: 'qr' | 'line', key: LineKey | undefined, orig: { x: number; y: number; w: number; h: number }) => {
    e.preventDefault();
    capture(e.currentTarget as HTMLElement, e.pointerId);
    setDrag({ kind, key, mode: 'move', startX: e.clientX, startY: e.clientY, origX: orig.x, origY: orig.y, origSize: 0, wMm: orig.w, hMm: orig.h });
  };

  const beginResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    capture(e.currentTarget as HTMLElement, e.pointerId);
    setDrag({
      kind: 'qr', mode: 'resize', startX: e.clientX, startY: e.clientY,
      origX: profile.qr.xMm, origY: profile.qr.yMm, origSize: profile.qr.sizeMm, wMm: 0, hMm: 0,
    });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const dx = mm(e.clientX - drag.startX);
    const dy = mm(e.clientY - drag.startY);
    if (drag.mode === 'resize') {
      const size = snap(clamp(drag.origSize + Math.max(dx, dy), 8, Math.min(60, profile.widthMm - drag.origX, profile.heightMm - drag.origY)));
      onQr({ sizeMm: size });
      return;
    }
    const x = snap(clamp(drag.origX + dx, 0, Math.max(0, profile.widthMm - drag.wMm)));
    const y = snap(clamp(drag.origY + dy, 0, Math.max(0, profile.heightMm - drag.hMm)));
    if (drag.kind === 'qr') onQr({ xMm: x, yMm: y });
    else if (drag.key) onLine(drag.key, { xMm: x, yMm: y });
  };

  const endDrag = () => setDrag(null);

  const lines = labelLines(profile, item);
  const activeId = drag ? (drag.kind === 'qr' ? 'qr' : drag.key ?? null) : null;

  // Coordinate chip lives outside the scaled layer so it stays crisp at any zoom.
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
              onPointerDown={(e) => beginMove(e, 'qr', undefined, { x: profile.qr.xMm, y: profile.qr.yMm, w: profile.qr.sizeMm, h: profile.qr.sizeMm })}
              onPointerEnter={() => setHover('qr')}
              onPointerLeave={() => setHover(null)}
              title="Drag to move the QR code"
            >
              <QrSvg
                text={qrPayload(profile, item, origin)}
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
            const wMm = (refs.current[l.key]?.offsetWidth ?? 0) / PX_PER_MM || 20;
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
                  fontSize: `${l.sizePt}pt`,
                  fontWeight: l.bold ? 700 : 500,
                  lineHeight: 1.32,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: '#000',
                  ...ring(l.key),
                }}
                onPointerDown={(e) => beginMove(e, 'line', l.key, { x: l.xMm, y: l.yMm, w: wMm, h: lineHeightMm(l) })}
                onPointerEnter={() => setHover(l.key)}
                onPointerLeave={() => setHover(null)}
                title="Drag to move this text box"
              >
                {text}
              </div>
            );
          })}
        </div>
      </div>

      {profile.qr.enabled &&
        chip('qr', profile.qr.xMm, profile.qr.yMm, drag?.mode === 'resize' ? `${profile.qr.sizeMm} mm` : `${profile.qr.xMm} · ${profile.qr.yMm} mm`)}
      {lines.map(({ l }) => chip(l.key, l.xMm, l.yMm, `${l.xMm} · ${l.yMm} mm`))}
    </div>
  );
}
