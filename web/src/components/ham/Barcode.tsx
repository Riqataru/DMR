import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { mmToDots } from '../../lib/labelProfiles';

// ---------------------------------------------------------------------------
// Vector QR renderer. The artwork is generated in *printer dot space*
// (1 mm = dpi / 25.4 dots) and displayed at exact millimetre CSS sizes, so the
// browser hands the driver crisp vectors instead of a rasterized bitmap —
// this is what makes small QR codes print sharply on a thermal-transfer head
// like the Intermec PD43. QR is the only symbology on the label.
// ---------------------------------------------------------------------------

/** QR code as inline SVG, scaled to `sizeMm` millimetres square. */
export function QrSvg({
  text, sizeMm, dpi, ecc, quietModules,
}: {
  text: string;
  sizeMm: number;
  dpi: number;
  ecc: 'L' | 'M' | 'Q' | 'H';
  quietModules: number;
}) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toString(text || ' ', {
      type: 'svg',
      errorCorrectionLevel: ecc,
      margin: quietModules,
      width: mmToDots(sizeMm, dpi),
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(''));
    return () => { alive = false; };
  }, [text, sizeMm, dpi, ecc, quietModules]);

  return (
    <span
      className="qr-svg"
      style={{ width: `${sizeMm}mm`, height: `${sizeMm}mm` }}
      dangerouslySetInnerHTML={{ __html: svg }}
      aria-label={`QR ${text}`}
    />
  );
}
