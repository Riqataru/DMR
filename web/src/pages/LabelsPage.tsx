import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { LabelFace, LabelPreview } from '../components/ham/LabelPreview';
import { Button, PageHero, Select } from '../components/ui';
import {
  autoBaseUrl, fallbackStore, migrateProfile, publicBase,
  type LabelProfile, type LabelProfileStore,
} from '../lib/labelProfiles';
import type { LabelItem } from '../types';

// ---------------------------------------------------------------------------
// Print sheet for physical stock. The active label profile drives everything:
// page size is injected as an exact-match @page rule, each label gets its own
// page (die-cut step is handled by the printer's media gap), and the QR is a
// vector SVG generated at the printer's native dpi.
// ---------------------------------------------------------------------------

export default function LabelsPage() {
  const [params] = useSearchParams();
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean);
  const [items, setItems] = useState<LabelItem[] | null>(null);
  const [store, setStore] = useState<LabelProfileStore | null>(null);
  const [profileId, setProfileId] = useState<string>(params.get('profile') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [netPreferred, setNetPreferred] = useState<string | null>(null);
  const { isAdmin } = useAuth();
  const origin = window.location.origin;
  const key = ids.join(',');

  useEffect(() => {
    api.netHost().then((n) => setNetPreferred(n.preferred)).catch(() => setNetPreferred(null));
  }, []);

  useEffect(() => {
    api.ham.labels(key ? key.split(',') : []).then(setItems).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [key]);

  useEffect(() => {
    api.labelProfiles.get()
      .then((s) => {
        const migrated = { ...s, profiles: s.profiles.map(migrateProfile) };
        setStore(migrated);
        setProfileId((cur) => (cur && migrated.profiles.some((p) => p.id === cur) ? cur : migrated.activeId));
      })
      .catch(() => setStore(fallbackStore()));
  }, []);

  const profile: LabelProfile | undefined =
    store?.profiles.find((p) => p.id === profileId) ?? store?.profiles.find((p) => p.id === store?.activeId) ?? store?.profiles[0];

  const autoBase = useMemo(() => autoBaseUrl(netPreferred, origin), [netPreferred, origin]);
  const qrBase = profile ? publicBase(profile, origin, autoBase) : origin;
  const qrLocal = qrBase.includes('localhost') || qrBase.includes('127.0.0.1');

  // Exact-stock page geometry while this sheet is mounted.
  useEffect(() => {
    if (!profile) return;
    const style = document.createElement('style');
    style.id = 'label-page-css';
    style.textContent = `@page { size: ${profile.widthMm}mm ${profile.heightMm}mm; margin: 0; }`;
    document.head.appendChild(style);
    return () => style.remove();
  }, [profile?.id, profile?.widthMm, profile?.heightMm]);

  return (
    <div className="space-y-5">
      <div className="no-print">
        <PageHero
          eyebrow="Asset labels"
          title="Tag it."
          highlight="Scan it."
          subtitle={
            profile
              ? `${items?.length ?? '…'} label${items?.length === 1 ? '' : 's'} on ${profile.widthMm} × ${profile.heightMm} mm · ${profile.dpi} dpi · ${profile.printer || 'any label printer'}. Scanning the QR opens the asset profile.`
              : 'Loading label profile…'
          }
        >
          <Button onClick={() => window.print()} disabled={!items?.length || !profile}>Print labels</Button>
          {store && store.profiles.length > 1 && (
            <Select value={profile?.id ?? ''} onChange={(e) => setProfileId(e.target.value)} className="!w-56">
              {store.profiles.map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.id === store.activeId ? ' (active)' : ''}</option>
              ))}
            </Select>
          )}
          {isAdmin && (
            <a
              href="/labels/settings"
              className="whitespace-nowrap rounded-full border border-[#d2d2d7] px-4 py-2 text-[13px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]"
            >
              Label & barcode settings
            </a>
          )}
        </PageHero>
      </div>

      {error && <div className="no-print rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      {profile && profile.qr.enabled && qrLocal && (
        <div className="no-print rounded-xl bg-[#fff6e5] px-4 py-3 text-[13px] font-medium leading-relaxed text-[#8a5b00]">
          These labels would encode {qrBase} — a phone scanning them cannot reach localhost. The base URL mode is
          {profile.qr.baseUrl.trim() === 'auto' ? '“auto” but the server reported no network address' : '“this browser”'};
          switch it to auto or a fixed hostname in “Label & barcode settings”, or open this page on the network address.
        </div>
      )}

      {/* Screen sheet: zoomed previews so the team can eyeball before printing */}
      <div className="no-print flex flex-wrap gap-5">
        {items?.map((l) => (
          <div key={l.id} className="apple-card lift overflow-hidden rounded-2xl p-3">
            <LabelPreview profile={profile ?? fallbackStore().profiles[0]} item={l} origin={origin} zoom={2} autoBase={autoBase} />
          </div>
        ))}
      </div>

      {/* Print sheet: one true-size label per page */}
      <div className="print-sheet hidden">
        {items?.map((l) => (
          <div key={l.id} className="label-cell">
            <LabelFace profile={profile ?? fallbackStore().profiles[0]} item={l} origin={origin} autoBase={autoBase} />
          </div>
        ))}
      </div>

      {items && items.length === 0 && <p className="text-center text-[14px] text-[#86868b]">No assets selected.</p>}
    </div>
  );
}
