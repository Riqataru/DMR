import type { LabelItem } from '../../types';
import { categoryMeta, makeModel } from '../../lib/ham';
import { lineText, qrPayload, type LabelLine, type LabelProfile } from '../../lib/labelProfiles';
import { QrSvg } from './Barcode';

// ---------------------------------------------------------------------------
// One label rendered at its true physical size (CSS millimetres). The same
// component is used by the zoomable preview on the settings page and by the
// print sheet, so what you tune is exactly what prints. QR only — no linear
// barcode — with the text block filling the remaining width.
// ---------------------------------------------------------------------------

export const SAMPLE_ITEM: LabelItem = {
  id: 'sample',
  computerName: 'SEID-81MIS86254',
  deviceType: 'PC',
  model: 'ThinkCentre M70q',
  manufacturer: 'Lenovo',
  serialNumber: 'PF3K9Q2L',
  purchaseDate: null,
  branch: { name: 'Karawang Office' },
  user: { userName: 'Rina Kartika' },
};

export function modelLine(i: LabelItem): string {
  const m = makeModel(i.manufacturer, i.model);
  return `${categoryMeta(i.deviceType).label}${m ? ` · ${m}` : ''}`;
}

/** Visible text lines with their resolved content (shared by face + editor). */
export function labelLines(profile: LabelProfile, item: LabelItem) {
  return profile.lines
    .filter((l) => l.show)
    .map((l) => ({ l, text: lineText(l.key, item, modelLine) }))
    .filter((x) => x.text);
}

export const labelFontFamily = (font: 'sans' | 'mono') =>
  font === 'mono'
    ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
    : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Rotation + alignment transform for a text box: the box rotates around its
 * anchor (top-left of the unrotated rect), then shifts along its own baseline
 * so centred / right-aligned text grows around the anchor instead of past it.
 */
export function lineTransform(l: LabelLine): string | undefined {
  const rot = l.rotation ? `rotate(${l.rotation}deg) ` : '';
  const shift = l.align === 'center' ? 'translateX(-50%)' : l.align === 'right' ? 'translateX(-100%)' : '';
  const t = `${rot}${shift}`.trim();
  return t || undefined;
}

/**
 * The label with every element absolutely placed at its saved millimetre
 * coordinates — the layout editor on /labels/settings positions these boxes
 * and what is placed here is exactly what prints.
 */
export function LabelFace({ profile, item, origin, autoBase }: {
  profile: LabelProfile; item: LabelItem; origin: string; autoBase?: string | null;
}) {
  const lines = labelLines(profile, item);

  return (
    <div
      className="label-face"
      style={{ width: `${profile.widthMm}mm`, height: `${profile.heightMm}mm`, fontFamily: labelFontFamily(profile.font) }}
    >
      {profile.qr.enabled && (
        <div style={{ position: 'absolute', left: `${profile.qr.xMm}mm`, top: `${profile.qr.yMm}mm`, lineHeight: 0 }}>
          <QrSvg
            text={qrPayload(profile, item, origin, autoBase)}
            sizeMm={profile.qr.sizeMm}
            dpi={profile.dpi}
            ecc={profile.qr.ecc}
            quietModules={profile.qr.quietModules}
          />
        </div>
      )}
      {lines.map(({ l, text }) => (
        <div
          key={l.key}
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
            transformOrigin: '0 0',
            transform: lineTransform(l),
          }}
        >
          {text}
        </div>
      ))}
    </div>
  );
}

/** Zoomable wrapper: reserves the scaled footprint so layout stays stable. */
export function LabelPreview({ profile, item, origin, zoom = 1, autoBase }: {
  profile: LabelProfile;
  item: LabelItem;
  origin: string;
  zoom?: number;
  autoBase?: string | null;
}) {
  return (
    <div className="relative" style={{ width: `${profile.widthMm * zoom}mm`, height: `${profile.heightMm * zoom}mm` }}>
      <div className="absolute left-0 top-0" style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}>
        <LabelFace profile={profile} item={item} origin={origin} autoBase={autoBase} />
      </div>
    </div>
  );
}
