import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type AdUserRow, type AdUsersReport } from '../api/client';
import { Badge, Button, PageHero, TextInput } from '../components/ui';
import type { AdStatus } from '../types';

// ---------------------------------------------------------------------------
// Admin › AD users — the directory list exactly as it stands in our DB after
// the AD sync matched every object on Global ID (GAY / sAMAccountName). Shows
// which users are already bound to a real asset in this app and links through
// to the asset. The server re-pulls AD every 5 minutes; this page refreshes
// its view on the same cadence (and after a manual "Sync now").
// ---------------------------------------------------------------------------

function relTime(iso: string | null): string {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return '—';
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const stamp = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');

export default function AdUsersPage() {
  const [report, setReport] = useState<AdUsersReport | null>(null);
  const [ad, setAd] = useState<AdStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'bound' | 'unbound'>('all');
  const timer = useRef<number>(0);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([api.adUsers(), api.adStatus().catch(() => null)]);
      setReport(r);
      setAd(s);
      setCheckedAt(new Date());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load + auto-refresh every 5 minutes (the server's AD cadence).
  useEffect(() => {
    load();
    const minutes = report?.autoRefreshMinutes ?? 5;
    timer.current = window.setInterval(load, minutes * 60 * 1000);
    return () => window.clearInterval(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, report?.autoRefreshMinutes]);

  const syncNow = async () => {
    setSyncing(true);
    setNotice(null);
    setError(null);
    try {
      const r = await api.syncAd();
      setNotice(r.message);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  };

  const rows = useMemo(() => {
    const all = report?.users ?? [];
    const q = search.trim().toLowerCase();
    return all.filter((u) => {
      if (filter === 'bound' && u.assets.length === 0) return false;
      if (filter === 'unbound' && u.assets.length > 0) return false;
      if (!q) return true;
      return [
        u.globalId, u.userName, u.email, u.department, u.site,
        ...u.assets.map((a) => a.computerName),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [report, search, filter]);

  const counts = report?.counts;
  const unbound = counts ? counts.total - counts.bound : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHero
        eyebrow="Administration · Active Directory"
        title="AD users"
        highlight="& asset binding."
        subtitle="Every directory user matched by Global ID (GAY / sAMAccountName), with the SEID asset they are bound to. The server re-pulls AD every 5 minutes."
      >
        <Button onClick={syncNow} disabled={syncing || !ad?.configured}>
          {syncing ? 'Syncing…' : 'Sync AD now'}
        </Button>
      </PageHero>

      <div className="apple-card p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
          <span className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${ad?.configured ? 'bg-[#34c759]' : 'bg-[#ff9f0a]'}`} />
            <span className="font-medium text-[#1d1d1f]">{ad ? (ad.configured ? 'AD connected' : 'AD not configured') : 'Checking AD…'}</span>
            {ad?.baseDn && <span className="font-mono text-[11px] text-[#86868b]">{ad.baseDn}</span>}
          </span>
          <span className="text-[#6e6e73]">Last directory sync: <span className="font-medium text-[#1d1d1f]">{report ? relTime(report.lastSync) : '—'}</span></span>
          <span className="text-[#6e6e73]">Auto-refresh: <span className="font-medium text-[#1d1d1f]">every {report?.autoRefreshMinutes ?? 5} min</span></span>
          <span className="ml-auto text-[12px] text-[#86868b]">
            {checkedAt ? `View checked ${checkedAt.toLocaleTimeString()}` : 'Loading…'}
          </span>
        </div>
        {!ad?.configured && (
          <p className="mt-3 rounded-xl bg-[#fff8e6] px-4 py-2.5 text-[12px] font-medium text-[#8a6100]">
            The background sync is idle until the directory connection is set on the Settings page. The list below still shows users
            matched by Global ID from CSV imports.
          </p>
        )}
        {notice && <p className="mt-3 rounded-xl bg-[#e8f1fd] px-4 py-2.5 text-[12px] font-medium text-[#0058b0]">{notice}</p>}
        {error && <p className="mt-3 rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</p>}
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: 'Directory users', value: counts?.total ?? 0, tone: '' },
          { label: 'Synced from AD', value: counts?.adSynced ?? 0, tone: 'text-[#0071e3]' },
          { label: 'Bound to an asset', value: counts?.bound ?? 0, tone: 'text-[#248a3d]' },
          { label: 'Not bound yet', value: unbound, tone: 'text-[#8a6100]' },
        ].map((c) => (
          <div key={c.label} className="apple-card px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#86868b]">{c.label}</p>
            <p className={`mt-1 text-[26px] font-semibold tracking-tight ${c.tone || 'text-[#1d1d1f]'}`}>{c.value}</p>
          </div>
        ))}
      </div>

      <div className="apple-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-full bg-[#f5f5f7] p-1">
            {(['all', 'bound', 'unbound'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition ${
                  filter === f ? 'bg-[#1d1d1f] text-white' : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                {f === 'all' ? 'All users' : f === 'bound' ? 'Bound' : 'Not bound'}
              </button>
            ))}
          </div>
          <div className="ml-auto w-full sm:w-72">
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Global ID, name, asset…"
            />
          </div>
        </div>
      </div>

      <div className="apple-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="stagger-rows min-w-full divide-y divide-[#e8e8ed] text-[13px]">
            <thead className="text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#86868b]">
              <tr>
                <th className="px-5 py-3.5">Global ID (GAY)</th>
                <th className="px-5 py-3.5">AD name</th>
                <th className="px-5 py-3.5">Department</th>
                <th className="px-5 py-3.5">Site</th>
                <th className="px-5 py-3.5">AD sync</th>
                <th className="px-5 py-3.5">Bound asset</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f2] bg-white">
              {loading && <tr><td colSpan={6} className="px-5 py-8 text-center text-[#86868b]">Loading directory users…</td></tr>}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-[#86868b]">No users match this view.</td></tr>
              )}
              {rows.map((u: AdUserRow) => (
                <tr key={u.id} className="transition hover:bg-[#f5f5f7]">
                  <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] font-semibold text-[#1d1d1f]">{u.globalId ?? '—'}</td>
                  <td className="px-5 py-3">
                    <span className="font-medium text-[#1d1d1f]">{u.userName}</span>
                    {u.email && <span className="block text-[11px] text-[#86868b]">{u.email}</span>}
                  </td>
                  <td className="px-5 py-3 text-[#6e6e73]">{u.department ?? '—'}</td>
                  <td className="px-5 py-3 text-[#6e6e73]">{u.site ?? '—'}</td>
                  <td className="whitespace-nowrap px-5 py-3">
                    {u.adLastSyncedAt ? (
                      <span title={stamp(u.adLastSyncedAt)} className="text-[#6e6e73]">{relTime(u.adLastSyncedAt)}</span>
                    ) : (
                      <Badge tone="slate">not synced</Badge>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {u.assets.length ? (
                      <span className="flex flex-wrap gap-1.5">
                        {u.assets.map((a) => (
                          <Link
                            key={a.id}
                            to={`/assets/${a.id}`}
                            className="rounded-full bg-[#e8f1fd] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0058b0] transition hover:bg-[#d6e8fc]"
                            title={`${a.deviceType ?? 'device'} · ${a.status}`}
                          >
                            {a.computerName}
                          </Link>
                        ))}
                      </span>
                    ) : (
                      <Badge tone="amber">not bound</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="px-1 text-[12px] leading-relaxed text-[#86868b]">
        Matching key: <span className="font-medium text-[#6e6e73]">Global ID (GAY) = sAMAccountName</span>. Each server refresh upserts the
        directory fields (name, e-mail, department, site) and stamps the last sync — local bindings to assets are untouched.
      </p>
    </div>
  );
}
