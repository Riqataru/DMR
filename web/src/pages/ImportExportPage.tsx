import { useEffect, useState } from 'react';
import { api, type SyncReport } from '../api/client';
import CsvImportPanel from '../components/CsvImportPanel';
import { Badge, Button, PageHero, SectionCard } from '../components/ui';
import type { AdStatus } from '../types';

export default function ImportExportPage() {
  const [ad, setAd] = useState<AdStatus | null>(null);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [syncFile, setSyncFile] = useState<File | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncReport, setSyncReport] = useState<SyncReport | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  useEffect(() => {
    api.adStatus().then(setAd).catch(() => setAd(null));
  }, []);

  const runSync = async () => {
    if (!syncFile) return;
    setSyncBusy(true); setSyncError(null); setSyncReport(null);
    try {
      setSyncReport(await api.syncCsv(syncFile));
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncBusy(false);
    }
  };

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

      <SectionCard title="AD-preparation sync" subtitle="One CSV upserts users (Global ID / e-mail) and assets (Computer Name / Serial)">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setSyncFile(e.target.files?.[0] ?? null)}
            className="text-[13px] text-[#48484a] file:mr-3 file:rounded-full file:border-0 file:bg-[#0071e3] file:px-4 file:py-2 file:text-[13px] file:font-medium file:text-white file:transition hover:file:bg-[#0077ed]"
          />
          <Button onClick={runSync} disabled={!syncFile || syncBusy}>{syncBusy ? 'Syncing…' : 'Run sync'}</Button>
          <a href={api.syncTemplateUrl} className="text-[13px] font-medium text-[#0071e3] hover:underline">
            Download sync template
          </a>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-[#86868b]">
          Upsert semantics: a row whose Global ID / e-mail (users) or Computer Name / Serial Number (assets) already
          exists is <span className="font-semibold text-[#1d1d1f]">updated</span>; anything new is <span className="font-semibold text-[#1d1d1f]">inserted</span>.
          Identity-only rows update users alone — exactly the shape an Active Directory export will produce later.
        </p>
        {syncError && <div className="mt-3 rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{syncError}</div>}
        {syncReport && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge tone="green">assets +{syncReport.assets.created}</Badge>
              <Badge tone="blue">assets ~{syncReport.assets.updated}</Badge>
              <Badge tone="slate">assets skipped {syncReport.assets.skipped}</Badge>
              <Badge tone="green">users +{syncReport.users.created}</Badge>
              <Badge tone="blue">users ~{syncReport.users.updated}</Badge>
              {(syncReport.assets.failed.length > 0 || syncReport.users.failed.length > 0) && (
                <Badge tone="red">{syncReport.assets.failed.length + syncReport.users.failed.length} row(s) failed</Badge>
              )}
            </div>
            {[...syncReport.assets.failed.map((f) => `Row ${f.row}${f.computerName ? ` (${f.computerName})` : ''}: ${f.reason}`),
              ...syncReport.users.failed.map((f) => `Row ${f.row}: ${f.reason}`)].map((line) => (
              <p key={line} className="rounded-lg bg-[#fff4e0] px-3 py-1.5 text-[12px] font-medium text-[#b25000]">{line}</p>
            ))}
          </div>
        )}
      </SectionCard>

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
