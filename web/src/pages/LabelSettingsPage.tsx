import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { LabelLayoutEditor } from '../components/ham/LabelLayoutEditor';
import { LabelPreview, SAMPLE_ITEM } from '../components/ham/LabelPreview';
import { Badge, Button, Check, Field, PageHero, SectionCard, Select, TextInput } from '../components/ui';
import {
  AUTO_BASE, LINE_LABELS, SIZE_PT_MAX, SIZE_PT_MIN, alignLines, autoBaseUrl, cloneProfile, fallbackStore,
  fitWarnings, migrateProfile, newProfileId, publicBase, qrPayload,
  type AlignMode, type LabelLine, type LabelProfile, type LabelProfileStore, type LineKey, type TextAlign,
} from '../lib/labelProfiles';

// ---------------------------------------------------------------------------
// Label & barcode profiles — per-printer tuning for the physical stock
// (e.g. Intermec PD43, 60 × 35 mm die-cut). Admin only; every workstation
// reads the same saved profiles so prints match across the MIS team.
// ---------------------------------------------------------------------------

const LINE_ORDER: LineKey[] = ['name', 'model', 'sn', 'branch', 'holder'];

const ALIGN_TOOLS: { mode: AlignMode; label: string; hint: string }[] = [
  { mode: 'left', label: 'Align left', hint: 'Line up the left edges of all visible text boxes' },
  { mode: 'centerX', label: 'Align centres', hint: 'Line up the horizontal centres of all visible text boxes' },
  { mode: 'right', label: 'Align right', hint: 'Line up the right edges of all visible text boxes' },
  { mode: 'top', label: 'Align tops', hint: 'Line up the top edges of all visible text boxes' },
  { mode: 'middleY', label: 'Align middles', hint: 'Line up the vertical centres of all visible text boxes' },
  { mode: 'bottom', label: 'Align bottoms', hint: 'Line up the bottom edges of all visible text boxes' },
  { mode: 'distributeY', label: 'Spread vertically', hint: 'Equal vertical spacing between the visible text boxes' },
];

function Num({ value, onChange, min, max, step = 0.5, suffix }: {
  value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <TextInput
        type="number" value={String(value)} min={min} max={max} step={step}
        onChange={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v))); }}
        className="!w-24"
      />
      {suffix && <span className="text-[12px] text-[#6e6e73]">{suffix}</span>}
    </span>
  );
}

export default function LabelSettingsPage() {
  const [store, setStore] = useState<LabelProfileStore | null>(null);
  const [savedJson, setSavedJson] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [zoom, setZoom] = useState(2.5);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [upgraded, setUpgraded] = useState(false);
  const [netPreferred, setNetPreferred] = useState<string | null>(null);
  const origin = window.location.origin;

  useEffect(() => {
    api.netHost().then((n) => setNetPreferred(n.preferred)).catch(() => setNetPreferred(null));
  }, []);

  useEffect(() => {
    api.labelProfiles.get()
      .then((s) => {
        const norm = { ...s, profiles: s.profiles.map(migrateProfile) };
        setStore(norm);
        setSavedJson(JSON.stringify(norm));
        setSelectedId(norm.activeId);
        // A stored profile that the migration changed counts as unsaved work,
        // so one Save publishes the upgrade to every workstation.
        setUpgraded(JSON.stringify(s) !== JSON.stringify(norm));
      })
      .catch((e) => { setError(e instanceof Error ? e.message : String(e)); setStore(fallbackStore()); });
  }, []);

  const profile = store?.profiles.find((p) => p.id === selectedId) ?? store?.profiles[0];
  const dirty = upgraded || (store !== null && JSON.stringify(store) !== savedJson);
  const warnings = useMemo(() => (profile ? fitWarnings(profile) : []), [profile]);
  const autoBase = useMemo(() => autoBaseUrl(netPreferred, origin), [netPreferred, origin]);
  const qrBase = profile ? publicBase(profile, origin, autoBase) : origin;

  const update = (fn: (p: LabelProfile) => LabelProfile) => {
    setStore((s) => s && ({ ...s, profiles: s.profiles.map((p) => (p.id === (profile?.id ?? '') ? fn(p) : p)) }));
  };
  const setLine = (key: LineKey, patch: Partial<LabelLine>) =>
    update((p) => ({ ...p, lines: p.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const save = async () => {
    if (!store) return;
    setBusy(true); setError(null);
    try {
      const res = await api.labelProfiles.save(store);
      const norm = { ...res, profiles: res.profiles.map(migrateProfile) };
      setStore(norm); setSavedJson(JSON.stringify(norm)); setUpgraded(false);
      setFlash('Profiles saved — every workstation now prints with these settings.');
      setTimeout(() => setFlash(null), 2600);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const testPrint = () => {
    // Inject the exact stock size for this profile, print one sample label.
    const style = document.createElement('style');
    style.id = 'label-test-page';
    style.textContent = `@page { size: ${profile?.widthMm ?? 60}mm ${profile?.heightMm ?? 35}mm; margin: 0; }`;
    document.head.appendChild(style);
    const cleanup = () => { style.remove(); window.removeEventListener('afterprint', cleanup); };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  if (error && !store) return <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>;
  if (!store || !profile) return null;

  return (
    <div className="space-y-5">
      <div className="no-print">
        <PageHero
          eyebrow="Print settings"
          title="Labels &"
          highlight="barcodes."
          subtitle="Tune each profile to the physical stock — media size, printer resolution, QR geometry and text sizes. The preview is true scale: 1 mm on screen equals 1 mm on the label."
        >
          <Button onClick={save} disabled={!dirty || busy}>{busy ? 'Saving…' : dirty ? 'Save profiles' : 'Saved'}</Button>
          <Button variant="secondary" onClick={testPrint}>Print test label</Button>
          <a href="/labels" className="rounded-full border border-[#d2d2d7] px-4 py-2 text-[13px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]">
            Label sheet
          </a>
        </PageHero>
      </div>

      {flash && <div className="no-print rounded-xl bg-[#e8f7ec] px-4 py-3 text-sm font-medium text-[#1b7a37]">{flash}</div>}
      {upgraded && !flash && (
        <div className="no-print rounded-xl bg-[#fff6e5] px-4 py-3 text-sm font-medium text-[#8a5b00]">
          Saved profiles were upgraded to the current layout model (QR-only, bigger type, positions on a 0.5 mm grid) — press “Save profiles” to publish it to every workstation.
        </div>
      )}
      {error && <div className="no-print rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <div className="no-print grid gap-5 lg:grid-cols-[260px_1fr]">
        {/* Profile list */}
        <SectionCard title="Profiles" subtitle="One per printer / stock combination">
          <div className="space-y-2">
            {store.profiles.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13px] transition ${
                  p.id === profile.id ? 'border-[#0071e3] bg-[#0071e3]/8 font-semibold text-[#0071e3]' : 'border-[#e4e4e7] text-[#1d1d1f] hover:border-[#0071e3]/40'
                }`}
              >
                <span className="min-w-0 truncate">{p.name}</span>
                {p.id === store.activeId && <Badge tone="blue">active</Badge>}
              </button>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="secondary" onClick={() => { const n = { ...fallbackStore().profiles[0], id: newProfileId(), name: 'New profile' }; setStore({ ...store, profiles: [...store.profiles, n] }); setSelectedId(n.id); }}>
                New
              </Button>
              <Button variant="secondary" onClick={() => { const c = cloneProfile(profile); setStore({ ...store, profiles: [...store.profiles, c] }); setSelectedId(c.id); }}>
                Duplicate
              </Button>
              <Button
                variant="secondary"
                disabled={store.profiles.length <= 1}
                onClick={() => { const rest = store.profiles.filter((p) => p.id !== profile.id); const next = { ...store, profiles: rest, activeId: store.activeId === profile.id ? rest[0].id : store.activeId }; setStore(next); setSelectedId(next.activeId); }}
              >
                Delete
              </Button>
              <Button variant="secondary" disabled={store.activeId === profile.id} onClick={() => setStore({ ...store, activeId: profile.id })}>
                Set active
              </Button>
            </div>
          </div>
        </SectionCard>

        {/* Editor */}
        <div className="space-y-5">
          <SectionCard title="Media & printer" subtitle="Physical stock the profile targets">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Profile name"><TextInput value={profile.name} onChange={(e) => update((p) => ({ ...p, name: e.target.value }))} /></Field>
              <Field label="Printer / stock note"><TextInput value={profile.printer} onChange={(e) => update((p) => ({ ...p, printer: e.target.value }))} placeholder="Intermec PD43" /></Field>
              <Field label="Print head resolution">
                <Select value={String(profile.dpi)} onChange={(e) => update((p) => ({ ...p, dpi: Number(e.target.value) as 203 | 300 }))}>
                  <option value="203">203 dpi (PD43 standard head)</option>
                  <option value="300">300 dpi (PD43 high-res head)</option>
                </Select>
              </Field>
              <Field label="Label font family">
                <Select value={profile.font} onChange={(e) => update((p) => ({ ...p, font: e.target.value as 'sans' | 'mono' }))}>
                  <option value="sans">Sans (system UI)</option>
                  <option value="mono">Monospace</option>
                </Select>
              </Field>
              <Field label="Label width"><Num value={profile.widthMm} min={20} max={220} onChange={(v) => update((p) => ({ ...p, widthMm: v }))} suffix="mm" /></Field>
              <Field label="Label height"><Num value={profile.heightMm} min={10} max={220} onChange={(v) => update((p) => ({ ...p, heightMm: v }))} suffix="mm" /></Field>
              <Field label="Die-cut gap (vertical step)"><Num value={profile.gapMm} min={0} max={10} onChange={(v) => update((p) => ({ ...p, gapMm: v }))} suffix="mm" /></Field>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-[#86868b]">
              The gap is used by the printer driver's media setting, not by the browser — enter it here as a reminder of
              the stock, then match it in the PD43 driver (Labels → Gap/Mark sense).
            </p>
          </SectionCard>

          <SectionCard title="QR barcode" subtitle="Scan target: opens the asset profile on any phone">
            <div className="space-y-4">
              <Check label="Print a QR code" checked={profile.qr.enabled} onChange={(v) => update((p) => ({ ...p, qr: { ...p.qr, enabled: v } }))} />
              {profile.qr.enabled && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Encoded data">
                    <Select value={profile.qr.data} onChange={(e) => update((p) => ({ ...p, qr: { ...p.qr, data: e.target.value as LabelProfile['qr']['data'] } }))}>
                      <option value="url">Asset profile URL (scan opens the 360° page)</option>
                      <option value="name">Computer name only</option>
                      <option value="custom">Custom template</option>
                    </Select>
                  </Field>
                  <Field label="Error correction">
                    <Select value={profile.qr.ecc} onChange={(e) => update((p) => ({ ...p, qr: { ...p.qr, ecc: e.target.value as LabelProfile['qr']['ecc'] } }))}>
                      <option value="L">L — 7% (smallest symbol)</option>
                      <option value="M">M — 15% (recommended)</option>
                      <option value="Q">Q — 25%</option>
                      <option value="H">H — 30% (damage-tolerant, densest)</option>
                    </Select>
                  </Field>
                  <Field label="Symbol size"><Num value={profile.qr.sizeMm} min={8} max={60} onChange={(v) => update((p) => ({ ...p, qr: { ...p.qr, sizeMm: v } }))} suffix="mm" /></Field>
                  <Field label="Quiet zone"><Num value={profile.qr.quietModules} min={0} max={8} step={1} onChange={(v) => update((p) => ({ ...p, qr: { ...p.qr, quietModules: v } }))} suffix="modules" /></Field>
                  <Field label="Position X (left edge)"><Num value={profile.qr.xMm} min={0} max={profile.widthMm} onChange={(v) => update((p) => ({ ...p, qr: { ...p.qr, xMm: v } }))} suffix="mm" /></Field>
                  <Field label="Position Y (top edge)"><Num value={profile.qr.yMm} min={0} max={profile.heightMm} onChange={(v) => update((p) => ({ ...p, qr: { ...p.qr, yMm: v } }))} suffix="mm" /></Field>
                  {profile.qr.data === 'custom' && (
                    <Field label="Template ({tag} {sn} {name} {id} {url})">
                      <TextInput value={profile.qr.custom} onChange={(e) => update((p) => ({ ...p, qr: { ...p.qr, custom: e.target.value } }))} />
                    </Field>
                  )}
                  <Field label="Base URL in QR links" className="sm:col-span-2">
                    <Select
                      value={profile.qr.baseUrl.trim() === AUTO_BASE ? 'auto' : profile.qr.baseUrl.trim() ? 'custom' : 'browser'}
                      onChange={(e) => {
                        const mode = e.target.value;
                        update((p) => ({
                          ...p,
                          qr: {
                            ...p.qr,
                            baseUrl: mode === 'auto' ? AUTO_BASE : mode === 'browser' ? '' : (autoBase ?? origin),
                          },
                        }));
                      }}
                    >
                      <option value="auto">Auto — this server's current network address (follows the host)</option>
                      <option value="browser">This browser's address (whatever URL you opened)</option>
                      <option value="custom">Fixed address (hostname / reverse proxy)</option>
                    </Select>
                  </Field>
                  {profile.qr.baseUrl.trim() !== AUTO_BASE && profile.qr.baseUrl.trim() !== '' && (
                    <Field label="Fixed base URL" className="sm:col-span-2">
                      <TextInput
                        value={profile.qr.baseUrl}
                        onChange={(e) => update((p) => ({ ...p, qr: { ...p.qr, baseUrl: e.target.value } }))}
                        placeholder="https://mis.seid.sharp-world.com"
                        className="font-mono"
                      />
                    </Field>
                  )}
                  <div className="sm:col-span-2">
                    <p className="text-[12px] font-medium text-[#6e6e73]">QR links resolve right now to</p>
                    <p className="mt-1 font-mono text-[12px] font-semibold text-[#0071e3]">{qrPayload(profile, SAMPLE_ITEM, origin, autoBase)}</p>
                    {profile.qr.baseUrl.trim() === AUTO_BASE && (
                      <p className="mt-1 text-[11px] leading-relaxed text-[#86868b]">
                        Auto reads the server's live address ({netPreferred ?? 'none reported'}) on every page load and
                        keeps the port you browse on — labels stay scannable after the host changes network.
                        {netPreferred ? '' : ' The server reported no LAN address, so the browser address is used.'}
                      </p>
                    )}
                  </div>
                </div>
              )}
              {(qrBase.includes('localhost') || qrBase.includes('127.0.0.1')) && (
                <p className="rounded-xl bg-[#fff6e5] px-4 py-2.5 text-[12px] font-medium leading-relaxed text-[#8a5b00]">
                  The QR would encode {qrBase} — phones and other PCs cannot open localhost. Switch the base URL to
                  “Auto” (uses this machine's current network address, {netPreferred ?? 'unavailable'}) or a fixed
                  hostname so every printed label stays scannable.
                </p>
              )}
              <p className="text-[12px] leading-relaxed text-[#86868b]">
                Rule of thumb for 203 dpi: keep the symbol ≥ 15 mm and ECC M or lower so modules stay ≥ 6 dots and scan
                reliably on worn labels.
              </p>
            </div>
          </SectionCard>

          <SectionCard title="Text lines" subtitle="Each box is placed freely on the label — drag it in the preview or type exact coordinates">
            <div className="space-y-2">
              {LINE_ORDER.map((key) => {
                const line = profile.lines.find((l) => l.key === key);
                if (!line) return null;
                return (
                  <div key={key} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e4e4e7] px-3.5 py-2.5">
                    <span className="w-40 text-[13px] font-medium text-[#1d1d1f]">{LINE_LABELS[key]}</span>
                    <Check label="Show" checked={line.show} onChange={(v) => setLine(key, { show: v })} />
                    <Check label="Bold" checked={line.bold} onChange={(v) => setLine(key, { bold: v })} />
                    <span className="flex items-center gap-1.5">
                      <span className="text-[12px] text-[#6e6e73]">Size</span>
                      <Num value={line.sizePt} min={SIZE_PT_MIN} max={SIZE_PT_MAX} step={0.5} onChange={(v) => setLine(key, { sizePt: v })} suffix="pt" />
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-[12px] text-[#6e6e73]">X</span>
                      <Num value={line.xMm} min={0} max={profile.widthMm} onChange={(v) => setLine(key, { xMm: v })} suffix="mm" />
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-[12px] text-[#6e6e73]">Y</span>
                      <Num value={line.yMm} min={0} max={profile.heightMm} onChange={(v) => setLine(key, { yMm: v })} suffix="mm" />
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-[12px] text-[#6e6e73]">Rotate</span>
                      <Num value={line.rotation} min={-180} max={180} step={15} onChange={(v) => setLine(key, { rotation: v })} suffix="°" />
                      <button
                        type="button"
                        title="Rotate this text box 90° clockwise"
                        onClick={() => setLine(key, { rotation: (line.rotation + 90) % 360 })}
                        className="rounded-full border border-[#d2d2d7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]"
                      >
                        +90°
                      </button>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-[12px] text-[#6e6e73]">Align</span>
                      <Select value={line.align} onChange={(e) => setLine(key, { align: e.target.value as TextAlign })} className="!w-24">
                        <option value="left">left</option>
                        <option value="center">center</option>
                        <option value="right">right</option>
                      </Select>
                    </span>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Live true-scale preview */}
      <div className="no-print space-y-5">
      <SectionCard
        title="Live preview"
        subtitle={`True scale at ${profile.dpi} dpi — ${profile.widthMm} × ${profile.heightMm} mm${warnings.length ? ` · ${warnings.length} fit warning${warnings.length === 1 ? '' : 's'}` : ' · fits the stock'}`}
      >
        <div className="no-print mb-4 flex flex-wrap items-center gap-3">
          <span className="text-[12px] font-medium text-[#6e6e73]">Zoom</span>
          <input type="range" min={1} max={5} step={0.5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-40 accent-[#0071e3]" />
          <span className="font-mono text-[12px] text-[#86868b]">{zoom}×</span>
          <span className="mx-1 h-5 w-px bg-[#e4e4e7]" />
          <span className="text-[12px] font-medium text-[#6e6e73]">Align text boxes</span>
          <div className="flex flex-wrap gap-1.5">
            {ALIGN_TOOLS.map((t) => (
              <button
                key={t.mode}
                type="button"
                title={t.hint}
                onClick={() => update((p) => ({ ...p, lines: alignLines(p.lines, t.mode, p.font) }))}
                className="rounded-full border border-[#d2d2d7] bg-white px-3 py-1 text-[12px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {warnings.length > 0 && (
          <div className="no-print mb-4 space-y-1 rounded-xl bg-[#fff6e5] px-4 py-3 text-[12px] font-medium text-[#8a5b00]">
            {warnings.map((w) => <p key={w}>• {w}</p>)}
          </div>
        )}
        <p className="no-print mb-3 text-[12px] leading-relaxed text-[#86868b]">
          Layout editor: drag the QR or any text line straight on the label — magnetic guides snap edges and centres to
          the other elements. Sizing is real: pull the QR's blue corner handle to grow the symbol, and hover a text box
          to grab its blue side sizer — dragging it scales the type live (the sizer sits on the edge the text grows
          from, so centred and right-aligned lines scale around their anchor). Positions snap to 0.5 mm, type to
          0.5 pt, and nothing can leave the stock. The printed label matches this canvas exactly.
        </p>
        <div className="overflow-auto rounded-2xl bg-[#f5f5f7] p-6">
          <LabelLayoutEditor
            profile={profile}
            item={SAMPLE_ITEM}
            origin={origin}
            zoom={zoom}
            autoBase={autoBase}
            onQr={(patch) => update((p) => ({ ...p, qr: { ...p.qr, ...patch } }))}
            onLine={(key, patch) => setLine(key, patch)}
          />
        </div>
      </SectionCard>

      <SectionCard title="PD43 driver checklist" subtitle="Browser printing hands the driver a true-size page; finish these once on the print server">
        <ul className="space-y-1.5 text-[13px] leading-relaxed text-[#48484a]">
          <li>• Driver stock: width {profile.widthMm} mm, height {profile.heightMm} mm, gap {profile.gapMm} mm, sensing <em>Gap</em>.</li>
          <li>• Resolution {profile.dpi} dpi to match this profile; darkness 12–18 and speed 4–6 ips on the PD43 panel for transfer ribbon on paper stock.</li>
          <li>• In the browser print dialog: scale <em>100%</em>, margins <em>None</em>, headers/footers off — the page is already exactly label-sized.</li>
          <li>• Print one test label and scan it before committing a roll.</li>
        </ul>
      </SectionCard>
      </div>

      {/* Hidden print root: sample label only, one per page */}
      <div className="print-sheet hidden">
        <div className="label-cell"><LabelPreview profile={profile} item={SAMPLE_ITEM} origin={origin} /></div>
      </div>
    </div>
  );
}
