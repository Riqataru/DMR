import type { AssetEventType, AssetStatus, DeviceType, MaintenanceType } from '../types';

// Shared labels / formatters for the Hardware Asset Management screens.

/** `icon` is a 2-letter monogram rendered inside a tinted rounded square. */
export const CATEGORIES: { value: DeviceType; label: string; icon: string; color: string }[] = [
  { value: 'PC', label: 'PC', icon: 'PC', color: '#0071e3' },
  { value: 'NOTEBOOK', label: 'Notebook', icon: 'NB', color: '#5e5ce6' },
  { value: 'MONITOR', label: 'Monitor', icon: 'MN', color: '#30b0c7' },
  { value: 'PRINTER', label: 'Printer', icon: 'PR', color: '#ff9f0a' },
  { value: 'UPS', label: 'UPS', icon: 'UP', color: '#34c759' },
  { value: 'NETWORK', label: 'Network', icon: 'NW', color: '#af52de' },
  { value: 'SERVER', label: 'Server', icon: 'SV', color: '#1d1d1f' },
  { value: 'PERIPHERAL', label: 'Peripheral', icon: 'PH', color: '#ff375f' },
  { value: 'OTHER', label: 'Other', icon: 'OT', color: '#8e8e93' },
];
export const categoryMeta = (v: string | null | undefined) =>
  CATEGORIES.find((c) => c.value === v) ?? CATEGORIES[CATEGORIES.length - 1];

export const STATUSES: { value: AssetStatus; label: string; color: string }[] = [
  { value: 'IN_STOCK', label: 'In stock', color: '#8e8e93' },
  { value: 'ACTIVE', label: 'Deployed', color: '#34c759' },
  { value: 'IN_REPAIR', label: 'In repair', color: '#ff9f0a' },
  { value: 'REPLACED', label: 'Replaced', color: '#5e5ce6' },
  { value: 'RETIRED', label: 'Retired', color: '#af52de' },
  { value: 'DISPOSED', label: 'Disposed', color: '#ff3b30' },
  { value: 'LOST', label: 'Lost / stolen', color: '#c62828' },
];
export const statusMeta = (v: string) => STATUSES.find((s) => s.value === v) ?? { value: v, label: v, color: '#8e8e93' };

export const MAINTENANCE_TYPES: { value: MaintenanceType; label: string }[] = [
  { value: 'REPAIR', label: 'Repair' },
  { value: 'PREVENTIVE', label: 'Preventive' },
  { value: 'UPGRADE', label: 'Upgrade' },
  { value: 'INSPECTION', label: 'Inspection' },
  { value: 'CLEANING', label: 'Cleaning' },
];

export const EVENT_META: Record<AssetEventType, { label: string; color: string; glyph: string }> = {
  CREATED: { label: 'Registered', color: '#0071e3', glyph: '+' },
  IMPORTED: { label: 'Imported', color: '#0071e3', glyph: '⇣' },
  UPDATED: { label: 'Updated', color: '#8e8e93', glyph: '✎' },
  STATUS_CHANGE: { label: 'Status', color: '#ff9f0a', glyph: '◐' },
  CHECK_OUT: { label: 'Checked out', color: '#34c759', glyph: '→' },
  CHECK_IN: { label: 'Checked in', color: '#30b0c7', glyph: '←' },
  TRANSFER: { label: 'Transfer', color: '#5e5ce6', glyph: '⇄' },
  MAINTENANCE: { label: 'Maintenance', color: '#ff9f0a', glyph: '⚙' },
  DMR: { label: 'DMR', color: '#0071e3', glyph: '◇' },
  DISPOSED: { label: 'Disposed', color: '#ff3b30', glyph: '✕' },
  NOTE: { label: 'Note', color: '#6e6e73', glyph: '“' },
};

/** "Lenovo" + "ThinkPad T14" → "Lenovo ThinkPad T14", without doubling the brand. */
export function makeModel(manufacturer: string | null | undefined, model: string | null | undefined) {
  if (!model) return manufacturer ?? '';
  if (!manufacturer || model.toLowerCase().startsWith(manufacturer.toLowerCase())) return model;
  return `${manufacturer} ${model}`;
}

const idr = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
export const rupiah = (n: number | null | undefined) => (n == null ? '—' : idr.format(Math.round(n)));

/** Compact IDR for KPI tiles: Rp 471,4 jt / Rp 1,2 M */
export function rupiahShort(n: number | null | undefined) {
  if (n == null) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e12) return `Rp ${(n / 1e12).toLocaleString('id-ID', { maximumFractionDigits: 1 })} T`;
  if (abs >= 1e9) return `Rp ${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  if (abs >= 1e6) return `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  return rupiah(n);
}

export const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (d: string | null | undefined) =>
  d
    ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';

/** yyyy-mm-dd for <input type="date"> */
export const isoDay = (d: string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export function timeAgo(d: string) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(d);
}

export function ageLabel(purchaseDate: string | null | undefined) {
  if (!purchaseDate) return '—';
  const years = (Date.now() - new Date(purchaseDate).getTime()) / (365.25 * 86400000);
  if (years < 1) return `${Math.max(1, Math.round(years * 12))} mo`;
  return `${years.toLocaleString('en', { maximumFractionDigits: 1 })} yrs`;
}
