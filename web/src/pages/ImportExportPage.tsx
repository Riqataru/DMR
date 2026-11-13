import { useEffect, useState } from 'react';
import { api } from '../api/client';
import CsvImportPanel from '../components/CsvImportPanel';
import { PageHero, SectionCard } from '../components/ui';
import type { AdStatus } from '../types';

export default function ImportExportPage() {
  const [ad, setAd] = useState<AdStatus | null>(null);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  useEffect(() => {
    api.adStatus().then(setAd).catch(() => setAd(null));
  }, []);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHero
        eyebrow="Maintenance"
        title="Bulk CSV"
        highlight="Import / Export."
        subtitle="Keep the register in sync with Active Directory exports — match on Computer Name or Serial Number."
      />
      {errorLocal && <div className="mt-4 rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{errorLocal}</div>}
      <div className="mt-6 space-y-5">

      <SectionCard title="Export" subtitle="Download the register (or a selection from the dashboard) as CSV">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={async () => {
              try {
                await api.downloadCsv([], `assets-${new Date().toISOString().slice(0, 10)}.csv`);
              } catch (e) {
                setErrorLocal(e instanceof Error ? e.message : String(e));
              }
            }}
            className="inline-flex items-center rounded-full bg-[#0071e3] px-5 py-2.5 text-[14px] font-medium text-white transition hover:bg-[#0077ed]"
          >
            Export all assets
          </button>
          <a href={api.templateUrl} className="inline-flex items-center rounded-full border border-[#d2d2d7] bg-white px-5 py-2.5 text-[14px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]">
            Download import template
          </a>
        </div>
        <p className="mt-3 text-[12px] text-[#86868b]">
          Tip: export, edit in Excel, then re-import — rows match on Computer Name or Serial Number.
        </p>
      </SectionCard>

      <CsvImportPanel />

      {ad && (
        <SectionCard title="Active Directory readiness" subtitle="LDAP sync status">
          <p className="text-[14px] leading-relaxed text-[#6e6e73]">{ad.message}</p>
          <dl className="mt-4 grid gap-2 text-[12px] text-[#6e6e73] sm:grid-cols-2">
            {Object.entries(ad.attributeMap).map(([adAttr, field]) => (
              <div key={adAttr} className="rounded-xl bg-[#f5f5f7] px-3 py-2">
                <span className="font-mono">{adAttr}</span> → <span className="font-mono font-semibold text-[#0071e3]">{field}</span>
              </div>
            ))}
          </dl>
        </SectionCard>
      )}
      </div>
    </div>
  );
}
