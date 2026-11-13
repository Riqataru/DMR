import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { categoryMeta } from '../../lib/ham';

// Lightweight, dependency-free SVG charts with Apple-style motion.

/** Animated number that eases up from 0 (expo-out), like apple.com stat tiles. */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('id-ID'), duration = 1100 }: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    // Hidden tabs throttle rAF and timers — skip the animation entirely.
    if (typeof document !== 'undefined' && document.hidden) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(2, -10 * p);
      const v = origin + (value - origin) * (p === 1 ? 1 : eased);
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    // rAF is paused in background tabs — guarantee the final value lands.
    const settle = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      from.current = value;
      setShown(value);
    }, duration + 150);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
    };
  }, [value, duration]);
  return <>{format(shown)}</>;
}

/** Donut chart; segments sweep in on mount. */
export function Donut({ data, size = 176, thickness = 22, center }: {
  data: { name: string; count: number; color: string }[];
  size?: number;
  thickness?: number;
  center?: React.ReactNode;
}) {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    // timer (not rAF) so the sweep also starts in background tabs
    const t = window.setTimeout(() => setDrawn(true), 40);
    return () => window.clearTimeout(t);
  }, []);
  const total = data.reduce((s, d) => s + d.count, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f0f0f2" strokeWidth={thickness} />
        {data.map((d, i) => {
          const len = (d.count / total) * c;
          const seg = (
            <circle
              key={d.name}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={thickness}
              strokeDasharray={`${drawn ? Math.max(0, len - 2) : 0} ${c}`}
              strokeDashoffset={-offset}
              style={{ transition: `stroke-dasharray 1.1s var(--ease-apple) ${i * 70}ms` }}
            >
              <title>{`${d.name}: ${d.count}`}</title>
            </circle>
          );
          offset += len;
          return seg;
        })}
      </svg>
      {center && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
    </div>
  );
}

/** Horizontal bar list (label · bar · value), bars grow on mount. */
export function BarList({ data, color = '#0071e3', format = (n) => String(n), onClick }: {
  data: { name: string; count: number; color?: string }[];
  color?: string;
  format?: (n: number) => string;
  onClick?: (name: string) => void;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <ul className="space-y-2.5">
      {data.map((d, i) => (
        <li key={d.name}>
          <button
            type="button"
            disabled={!onClick}
            onClick={() => onClick?.(d.name)}
            className={`group block w-full text-left ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
              <span className={`truncate text-[#1d1d1f] ${onClick ? 'group-hover:text-[#0071e3]' : ''}`}>{d.name}</span>
              <span className="shrink-0 font-semibold tabular-nums text-[#1d1d1f]">{format(d.count)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#f0f0f2]">
              <div
                className="bar-grow h-full rounded-full"
                style={{ width: `${(d.count / max) * 100}%`, background: d.color ?? color, animationDelay: `${i * 60}ms` }}
              />
            </div>
          </button>
        </li>
      ))}
      {data.length === 0 && <li className="text-[13px] text-[#86868b]">No data yet.</li>}
    </ul>
  );
}

/** Vertical column chart for monthly series. */
export function ColumnChart({ data, format, height = 160 }: {
  data: { label: string; value: number; hint?: string }[];
  format: (n: number) => string;
  height?: number;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div>
      <div className="flex items-end gap-1.5 sm:gap-2" style={{ height }}>
        {data.map((d, i) => (
          <div
            key={d.label + i}
            className="relative flex h-full flex-1 flex-col justify-end"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            {hover === i && (
              <div className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-[#1d1d1f] px-2 py-1 text-[11px] font-medium text-white shadow-lg">
                {format(d.value)}
                {d.hint && <span className="text-white/60"> · {d.hint}</span>}
              </div>
            )}
            <div
              className="col-grow w-full rounded-t-md transition-colors duration-200"
              style={{
                height: `${Math.max(d.value > 0 ? 4 : 1.5, (d.value / max) * 100)}%`,
                background: hover === i ? '#0071e3' : d.value > 0 ? 'linear-gradient(180deg,#2997ff,#0071e3)' : '#e8e8ed',
                animationDelay: `${i * 45}ms`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-2">
        {data.map((d, i) => (
          <span key={d.label + i} className="flex-1 text-center text-[10px] font-medium text-[#86868b]">{d.label}</span>
        ))}
      </div>
    </div>
  );
}

/** Thin progress ring/bar used for depreciation. */
export function ProgressBar({ percent, color = '#0071e3' }: { percent: number; color?: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-[#f0f0f2]">
      <div className="bar-grow h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, percent))}%`, background: color }} />
    </div>
  );
}

/** Tinted monogram tile for a device category. */
export function CategoryIcon({ type, size = 36 }: { type: string | null | undefined; size?: number }) {
  const m = categoryMeta(type);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[10px] font-bold tracking-tight"
      style={{ width: size, height: size, background: `${m.color}1a`, color: m.color, fontSize: size * 0.32 }}
      title={m.label}
    >
      {m.icon}
    </span>
  );
}

/** QR code rendered locally to a data URL (no external service). */
export function QrCode({ value, size = 120, className = '' }: { value: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { margin: 0, width: size * 2, errorCorrectionLevel: 'M', color: { dark: '#1d1d1f', light: '#ffffff' } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [value, size]);
  return src ? (
    <img src={src} width={size} height={size} alt={`QR ${value}`} className={className} />
  ) : (
    <span className={`inline-block animate-pulse rounded bg-[#f0f0f2] ${className}`} style={{ width: size, height: size }} />
  );
}

/** Small KPI tile. */
export function Kpi({ label, value, sub, tone = '#1d1d1f', onClick }: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`apple-card block w-full p-5 text-left ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <p className="text-[12px] font-medium text-[#6e6e73]">{label}</p>
      <p className="mt-1.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums" style={{ color: tone }}>{value}</p>
      {sub && <p className="mt-2 text-[12px] text-[#86868b]">{sub}</p>}
    </button>
  );
}
