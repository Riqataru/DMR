import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { CategoryIcon, Kpi } from '../components/ham/charts';
import { Badge, Button, Field, Modal, PageHero, Select, TextArea, TextInput } from '../components/ui';
import { CATEGORIES, categoryMeta, fmtDate, isoDay, rupiah } from '../lib/ham';
import type { DeviceType, ProcurementRecord } from '../types';

// ---------------------------------------------------------------------------
// Procurement register — the goods-receipt ledger operated by the PROCUREMENT
// role. When IT equipment arrives, procurement records it here (PO, invoice,
// supplier, cost, warranty). MIS later keys only computer name + serial; the
// receipt then links automatically and the purchase data copies to the asset.
// ---------------------------------------------------------------------------

type Form = {
  deviceType: DeviceType | '';
  manufacturer: string;
  model: string;
  serialNumber: string;
  computerName: string;
  supplier: string;
  poNumber: string;
  invoiceNumber: string;
  purchaseDate: string;
  purchaseCost: string;
  warrantyExpiry: string;
  warrantyProvider: string;
  usefulLifeYears: string;
  salvageValue: string;
  notes: string;
};

const blank: Form = {
  deviceType: '', manufacturer: '', model: '', serialNumber: '', computerName: '',
  supplier: '', poNumber: '', invoiceNumber: '', purchaseDate: '', purchaseCost: '',
  warrantyExpiry: '', warrantyProvider: '', usefulLifeYears: '4', salvageValue: '', notes: '',
};

const fromRecord = (r: ProcurementRecord): Form => ({
  deviceType: r.deviceType ?? '',
  manufacturer: r.manufacturer ?? '',
  model: r.model ?? '',
  serialNumber: r.serialNumber ?? '',
  computerName: r.computerName ?? '',
  supplier: r.supplier ?? '',
  poNumber: r.poNumber ?? '',
  invoiceNumber: r.invoiceNumber ?? '',
  purchaseDate: isoDay(r.purchaseDate),
  purchaseCost: r.purchaseCost != null ? String(r.purchaseCost) : '',
  warrantyExpiry: isoDay(r.warrantyExpiry),
  warrantyProvider: r.warrantyProvider ?? '',
  usefulLifeYears: r.usefulLifeYears != null ? String(r.usefulLifeYears) : '4',
  salvageValue: r.salvageValue != null ? String(r.salvageValue) : '',
  notes: r.notes ?? '',
});

const s = (v: string) => (v.trim() === '' ? null : v.trim());
const n = (v: string) => (v.trim() === '' ? null : Number(v.replace(/[^\d.]/g, '')));

/** Warranty state chip: expired / expiring soon / valid until date. */
function warrantyInfo(expiry: string | null): { label: string; tone: 'green' | 'amber' | 'red' | 'slate' } {
  if (!expiry) return { label: 'no warranty', tone: 'slate' };
  const days = Math.ceil((new Date(expiry).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { label: 'warranty expired', tone: 'red' };
  if (days <= 90) return { label: `${days} d warranty left`, tone: 'amber' };
  return { label: `warranty to ${fmtDate(expiry)}`, tone: 'green' };
}

export default function ProcurementPage() {
  const { isProcurement, isAdmin } = useAuth();
  const canEdit = isProcurement || isAdmin;
  const [rows, setRows] = useState<ProcurementRecord[] | null>(null);
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [view, setView] = useState<'list' | 'cards'>('list');
  const [modal, setModal] = useState<{ record: ProcurementRecord | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api.procurement.list().then(setRows).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    if (!rows) return null;
    const t = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (unlinkedOnly && r.asset) return false;
      if (cat && r.deviceType !== cat) return false;
      if (!t) return true;
      return [r.poNumber, r.invoiceNumber, r.serialNumber, r.computerName, r.supplier, r.model, r.manufacturer]
        .some((v) => (v ?? '').toLowerCase().includes(t));
    });
  }, [rows, q, cat, unlinkedOnly]);

  const stats = useMemo(() => {
    const all = rows ?? [];
    const linked = all.filter((r) => r.asset).length;
    const spend = all.reduce((sum, r) => sum + (r.purchaseCost ?? 0), 0);
    const expiring = all.filter((r) => {
      if (!r.warrantyExpiry) return false;
      const days = (new Date(r.warrantyExpiry).getTime() - Date.now()) / 86_400_000;
      return days >= 0 && days <= 90;
    }).length;
    return { total: all.length, linked, awaiting: all.length - linked, spend, expiring };
  }, [rows]);

  return (
    <div className="space-y-5 pt-8 sm:pt-10">
      <PageHero
        eyebrow="Procurement"
        title="Goods receipt."
        highlight="Procurement register."
        subtitle="Record every PC, laptop, printer or IT equipment arrival with its purchase data. When MIS registers the unit by serial number, the receipt links automatically — PO, invoice and warranty flow onto the asset without retyping."
      >
        {canEdit && <Button onClick={() => setModal({ record: null })}>New receipt</Button>}
      </PageHero>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      {/* Received-goods overview */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Goods received" value={stats.total} sub={`${filtered?.length ?? 0} shown after filters`} />
        <Kpi label="Purchase value" value={rupiah(stats.spend)} sub="sum of recorded costs" tone="#0071e3" />
        <Kpi label="Linked to MIS assets" value={stats.linked} sub="serial matched automatically" tone="#1b7e3b" />
        <Kpi
          label="Awaiting MIS link"
          value={stats.awaiting}
          sub={stats.expiring ? `${stats.expiring} warranty expiring ≤ 90 d` : 'goods in, asset not registered yet'}
          tone={stats.awaiting ? '#b25000' : '#1d1d1f'}
          onClick={stats.awaiting ? () => { setUnlinkedOnly(true); setView('cards'); } : undefined}
        />
      </div>

      {/* Toolbar: search · category · link filter · view switch */}
      <div className="apple-card flex flex-wrap items-center gap-3 px-5 py-4">
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search PO, S/N, supplier, computer…" className="!w-72" />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="!w-44">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-[13px] font-medium text-[#48484a]">
          <input type="checkbox" className="h-4 w-4 accent-[#0071e3]" checked={unlinkedOnly} onChange={(e) => setUnlinkedOnly(e.target.checked)} />
          Awaiting MIS link only
        </label>
        <div className="ml-auto flex rounded-full bg-[#f5f5f7] p-1">
          {(['list', 'cards'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-full px-4 py-1.5 text-[12px] font-semibold capitalize transition ${
                view === v ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73] hover:text-[#1d1d1f]'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === 'list' ? (
      <div className="apple-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#f0f0f2] text-[11px] uppercase tracking-[0.08em] text-[#86868b]">
                <th className="px-5 py-3 font-semibold">Received</th>
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 font-semibold">Serial number</th>
                <th className="px-4 py-3 font-semibold">PO / Invoice</th>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 text-right font-semibold">Cost</th>
                <th className="px-4 py-3 font-semibold">Warranty</th>
                <th className="px-4 py-3 font-semibold">Linked asset</th>
                {canEdit && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {(filtered ?? []).map((r) => {
                const w = warrantyInfo(r.warrantyExpiry);
                return (
                <tr key={r.id} className="border-b border-[#f5f5f7] last:border-0 hover:bg-[#fbfbfd]">
                  <td className="whitespace-nowrap px-5 py-3 text-[#6e6e73]">{fmtDate(r.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <CategoryIcon type={r.deviceType} size={26} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-[#1d1d1f]">{r.model || categoryMeta(r.deviceType).label}</span>
                        <span className="block truncate text-[11px] text-[#86868b]">{r.manufacturer ?? categoryMeta(r.deviceType).label}</span>
                      </span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#48484a]">{r.serialNumber ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#48484a]">
                    {r.poNumber ?? '—'}{r.invoiceNumber ? ` / ${r.invoiceNumber}` : ''}
                  </td>
                  <td className="max-w-[160px] truncate px-4 py-3 text-[#48484a]">{r.supplier ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-[#1d1d1f]">
                    {r.purchaseCost != null ? rupiah(r.purchaseCost) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3"><Badge tone={w.tone}>{w.label}</Badge></td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {r.asset ? (
                      <Link to={`/assets/${r.asset.id}`} className="font-semibold text-[#0071e3] hover:underline">{r.asset.computerName}</Link>
                    ) : (
                      <Badge tone="amber">awaiting MIS link</Badge>
                    )}
                  </td>
                  {canEdit && (
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button onClick={() => setModal({ record: r })} className="text-[12px] font-medium text-[#0071e3] hover:underline">Edit</button>
                      {isAdmin && (
                        <button
                          onClick={() => { if (confirm('Delete this receipt? Linked assets keep the copied values.')) api.procurement.remove(r.id).then(load); }}
                          className="ml-3 text-[12px] font-medium text-[#c62828] hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
                );
              })}
              {filtered?.length === 0 && (
                <tr><td colSpan={9} className="px-5 py-10 text-center text-[#86868b]">No receipts match the current filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(filtered ?? []).map((r) => {
            const w = warrantyInfo(r.warrantyExpiry);
            return (
              <div key={r.id} className="apple-card lift flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <CategoryIcon type={r.deviceType} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold tracking-tight text-[#1d1d1f]">
                      {r.model || categoryMeta(r.deviceType).label}
                    </p>
                    <p className="truncate text-[12px] text-[#86868b]">{r.manufacturer ?? categoryMeta(r.deviceType).label}</p>
                  </div>
                  {r.asset ? <Badge tone="green">linked</Badge> : <Badge tone="amber">awaiting link</Badge>}
                </div>

                <dl className="mt-4 space-y-1.5 text-[13px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#86868b]">Serial</dt>
                    <dd className="truncate font-mono text-[12px] font-medium text-[#1d1d1f]">{r.serialNumber ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#86868b]">PO / Invoice</dt>
                    <dd className="truncate font-mono text-[12px] text-[#48484a]">{r.poNumber ?? '—'}{r.invoiceNumber ? ` / ${r.invoiceNumber}` : ''}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#86868b]">Supplier</dt>
                    <dd className="truncate text-[#48484a]">{r.supplier ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#86868b]">Cost</dt>
                    <dd className="font-semibold tabular-nums text-[#1d1d1f]">{r.purchaseCost != null ? rupiah(r.purchaseCost) : '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#86868b]">Received</dt>
                    <dd className="text-[#48484a]">{fmtDate(r.createdAt)}</dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone={w.tone}>{w.label}</Badge>
                  {r.warrantyProvider && <Badge tone="slate">{r.warrantyProvider}</Badge>}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#f0f0f2] pt-3">
                  {r.asset ? (
                    <Link to={`/assets/${r.asset.id}`} className="truncate text-[13px] font-semibold text-[#0071e3] hover:underline">
                      {r.asset.computerName} ›
                    </Link>
                  ) : (
                    <span className="text-[12px] text-[#86868b]">MIS will link by serial</span>
                  )}
                  {canEdit && (
                    <span className="flex shrink-0 gap-3">
                      <button onClick={() => setModal({ record: r })} className="text-[12px] font-medium text-[#0071e3] hover:underline">Edit</button>
                      {isAdmin && (
                        <button
                          onClick={() => { if (confirm('Delete this receipt? Linked assets keep the copied values.')) api.procurement.remove(r.id).then(load); }}
                          className="text-[12px] font-medium text-[#c62828] hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {filtered?.length === 0 && (
            <p className="apple-card col-span-full px-5 py-10 text-center text-[#86868b]">No receipts match the current filters.</p>
          )}
        </div>
      )}

      <p className="text-[12px] leading-relaxed text-[#86868b]">
        How linking works: the serial number on the receipt is matched (case-insensitive) against assets registered by
        MIS; the computer name is a fallback. On match the asset is linked and supplier, PO, invoice, purchase date,
        cost, warranty and depreciation inputs are copied across — visible read-only on the asset profile.
      </p>

      {modal && (
        <ReceiptModal
          record={modal.record}
          onClose={() => setModal(null)}
          onDone={() => { setModal(null); load(); }}
        />
      )}
    </div>
  );
}

function ReceiptModal({ record, onClose, onDone }: { record: ProcurementRecord | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<Form>(record ? fromRecord(record) : blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const payload = {
      deviceType: f.deviceType || null,
      manufacturer: s(f.manufacturer), model: s(f.model),
      serialNumber: s(f.serialNumber), computerName: s(f.computerName),
      supplier: s(f.supplier), poNumber: s(f.poNumber), invoiceNumber: s(f.invoiceNumber),
      purchaseDate: f.purchaseDate || null, purchaseCost: n(f.purchaseCost),
      warrantyExpiry: f.warrantyExpiry || null, warrantyProvider: s(f.warrantyProvider),
      usefulLifeYears: n(f.usefulLifeYears), salvageValue: n(f.salvageValue), notes: s(f.notes),
    };
    try {
      if (record) await api.procurement.update(record.id, payload);
      else await api.procurement.create(payload);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={record ? 'Edit goods receipt' : 'New goods receipt'} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Category">
            <Select value={f.deviceType} onChange={set('deviceType')}>
              <option value="">—</option>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          </Field>
          <Field label="Manufacturer"><TextInput value={f.manufacturer} onChange={set('manufacturer')} placeholder="Lenovo, Dell, APC…" /></Field>
          <Field label="Model"><TextInput value={f.model} onChange={set('model')} /></Field>
          <Field label="Serial number (link key)">
            <TextInput value={f.serialNumber} onChange={set('serialNumber')} className="font-mono" placeholder="as on the box / sticker" />
          </Field>
          <Field label="Computer name (if pre-allocated)"><TextInput value={f.computerName} onChange={set('computerName')} placeholder="SEID-81MIS…" className="font-mono" /></Field>
          <Field label="Supplier"><TextInput value={f.supplier} onChange={set('supplier')} /></Field>
          <Field label="PO number"><TextInput value={f.poNumber} onChange={set('poNumber')} className="font-mono" /></Field>
          <Field label="Invoice number"><TextInput value={f.invoiceNumber} onChange={set('invoiceNumber')} className="font-mono" /></Field>
          <Field label="Warranty provider"><TextInput value={f.warrantyProvider} onChange={set('warrantyProvider')} /></Field>
          <Field label="Purchase date"><TextInput type="date" value={f.purchaseDate} onChange={set('purchaseDate')} /></Field>
          <Field label="Purchase cost (IDR)"><TextInput inputMode="numeric" value={f.purchaseCost} onChange={set('purchaseCost')} placeholder="e.g. 12500000" /></Field>
          <Field label="Warranty until"><TextInput type="date" value={f.warrantyExpiry} onChange={set('warrantyExpiry')} /></Field>
          <Field label="Useful life (years)"><TextInput type="number" min={1} max={30} value={f.usefulLifeYears} onChange={set('usefulLifeYears')} /></Field>
          <Field label="Salvage value (IDR)"><TextInput inputMode="numeric" value={f.salvageValue} onChange={set('salvageValue')} placeholder="0" /></Field>
        </div>
        <Field label="Notes"><TextArea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-[13px] font-medium text-[#c62828]">{error}</div>}
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : record ? 'Save receipt' : 'Record receipt'}</Button>
        </div>
      </form>
    </Modal>
  );
}
