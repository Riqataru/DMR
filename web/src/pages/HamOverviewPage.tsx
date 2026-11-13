import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { BarList, CategoryIcon, ColumnChart, CountUp, Donut, Kpi } from '../components/ham/charts';
import RegisterHardwareModal from '../components/ham/RegisterHardwareModal';
import { Badge, Button, PageHero } from '../components/ui';
import { EVENT_META, categoryMeta, fmtDate, rupiah, rupiahShort, statusMeta, timeAgo } from '../lib/ham';
import type { HamOverview } from '../types';

/** Hardware Asset Management overview: fleet, value, warranty and service at a glance. */
export default function HamOverviewPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<HamOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);

  useEffect(() => {
    api.ham.overview().then(setData).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const go = (params: Record<string, string>) => navigate(`/?${new URLSearchParams(params).toString()}`);

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow="Hardware Asset Management"
        title="Hardware."
        highlight="Under control."
        subtitle="Every PC, notebook, monitor, printer and UPS — who holds it, where it is, what it is worth and when its warranty runs out."
      >
        <Button onClick={() => setRegisterOpen(true)}>Register hardware</Button>
        <Button variant="secondary" onClick={() => navigate('/')}>Open register</Button>
        <Button variant="secondary" onClick={() => navigate('/labels')}>Print all labels</Button>
      </PageHero>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}
      {!data && !error && <div className="apple-card h-40 animate-pulse" />}

      {data && (
        <>
          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi
              label="In service"
              value={<CountUp value={data.totals.inService} />}
              sub={`${data.totals.assets} registered · ${data.totals.disposed} disposed`}
              onClick={() => navigate('/')}
            />
            <Kpi
              label="Deployed to users"
              tone="#1b7e3b"
              value={<CountUp value={data.totals.deployed} />}
              sub={`${data.totals.inStock} in stock · ${data.totals.inRepair} in repair`}
              onClick={() => go({ status: 'ACTIVE' })}
            />
            <Kpi
              label="Book value"
              tone="#0071e3"
              value={<CountUp value={data.totals.bookValue} format={rupiahShort} />}
              sub={`of ${rupiahShort(data.totals.totalCost)} purchase cost`}
            />
            <Kpi
              label="Warranty expiring"
              tone={data.warranty.expiring ? '#b25000' : '#1d1d1f'}
              value={<CountUp value={data.warranty.expiring} />}
              sub={`next ${data.warranty.windowDays} days · ${data.warranty.expired} already expired`}
              onClick={() => go({ warranty: 'expiring' })}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Category donut */}
            <section className="apple-card p-6 lg:col-span-1">
              <h3 className="text-[17px] font-semibold tracking-tight">Fleet by category</h3>
              <div className="mt-5 flex flex-col items-center gap-5">
                <Donut
                  data={data.byCategory.map((c) => ({ ...c, name: categoryMeta(c.name).label, color: categoryMeta(c.name).color }))}
                  center={
                    <>
                      <span className="text-[30px] font-semibold leading-none tracking-tight"><CountUp value={data.totals.assets} /></span>
                      <span className="mt-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#86868b]">assets</span>
                    </>
                  }
                />
                <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-2">
                  {data.byCategory.map((c) => (
                    <li key={c.name}>
                      <button onClick={() => go({ category: c.name })} className="flex w-full items-center gap-2 text-left text-[13px] hover:text-[#0071e3]">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: categoryMeta(c.name).color }} />
                        <span className="flex-1 truncate">{categoryMeta(c.name).label}</span>
                        <span className="font-semibold tabular-nums">{c.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Lifecycle status */}
            <section className="apple-card p-6">
              <h3 className="text-[17px] font-semibold tracking-tight">Lifecycle</h3>
              <p className="mt-0.5 text-[13px] text-[#6e6e73]">Units per status</p>
              <div className="mt-5">
                <BarList
                  data={data.byStatus.map((s) => ({ name: statusMeta(s.name).label, count: s.count, color: statusMeta(s.name).color, key: s.name }))}
                  onClick={(label) => {
                    const s = data.byStatus.find((x) => statusMeta(x.name).label === label);
                    if (s) go({ status: s.name });
                  }}
                />
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#f0f0f2] pt-4 text-[13px]">
                <div>
                  <p className="text-[#86868b]">Open custody</p>
                  <p className="text-[20px] font-semibold tabular-nums">{data.totals.openAssignments}</p>
                </div>
                <div>
                  <p className="text-[#86868b]">Overdue returns</p>
                  <p className={`text-[20px] font-semibold tabular-nums ${data.totals.overdueReturns ? 'text-[#ff3b30]' : ''}`}>{data.totals.overdueReturns}</p>
                </div>
              </div>
            </section>

            {/* Age */}
            <section className="apple-card p-6">
              <h3 className="text-[17px] font-semibold tracking-tight">Fleet age</h3>
              <p className="mt-0.5 text-[13px] text-[#6e6e73]">Since purchase · in-service units</p>
              <div className="mt-5">
                <BarList data={data.aging} color="#5e5ce6" />
              </div>
              <div className="mt-6 rounded-2xl bg-[#f5f5f7] p-4 text-[13px]">
                <p className="text-[#6e6e73]">Fully depreciated</p>
                <p className="mt-0.5 text-[20px] font-semibold tabular-nums">{data.totals.fullyDepreciated} <span className="text-[13px] font-normal text-[#86868b]">units — refresh candidates</span></p>
              </div>
            </section>
          </div>

          {/* Maintenance spend */}
          <section className="apple-card p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="text-[17px] font-semibold tracking-tight">Maintenance spend</h3>
                <p className="mt-0.5 text-[13px] text-[#6e6e73]">Last 12 months · repairs, upgrades & preventive service</p>
              </div>
              <div className="text-right">
                <p className="text-[12px] text-[#86868b]">Year to date</p>
                <p className="text-[22px] font-semibold tracking-tight tabular-nums"><CountUp value={data.totals.maintenanceYtd} format={rupiah} /></p>
              </div>
            </div>
            <div className="mt-8">
              <ColumnChart
                data={data.maintenanceByMonth.map((m) => ({ label: m.label, value: m.cost, hint: `${m.count} job${m.count === 1 ? '' : 's'}` }))}
                format={rupiah}
              />
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Warranty */}
            <section className="apple-card p-6">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[17px] font-semibold tracking-tight">Warranty ending soon</h3>
                <button onClick={() => go({ warranty: 'expired' })} className="text-[13px] font-medium text-[#0071e3] hover:underline">
                  {data.warranty.expired} expired →
                </button>
              </div>
              <ul className="mt-4 divide-y divide-[#f0f0f2]">
                {data.warranty.soon.map((w) => (
                  <li key={w.id}>
                    <Link to={`/assets/${w.id}`} className="flex items-center gap-3 py-3 transition hover:opacity-80">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium">{w.computerName}</p>
                        <p className="truncate text-[12px] text-[#86868b]">{[w.model, w.branch].filter(Boolean).join(' · ')}</p>
                      </div>
                      <div className="text-right">
                        <Badge tone={w.daysLeft <= 30 ? 'red' : 'amber'}>{w.daysLeft} days</Badge>
                        <p className="mt-1 text-[11px] text-[#86868b]">{fmtDate(w.warrantyExpiry)}</p>
                      </div>
                    </Link>
                  </li>
                ))}
                {data.warranty.soon.length === 0 && <li className="py-6 text-center text-[13px] text-[#86868b]">Nothing expires in the next {data.warranty.windowDays} days.</li>}
              </ul>
            </section>

            {/* Branch spread + top models */}
            <section className="apple-card p-6">
              <h3 className="text-[17px] font-semibold tracking-tight">Where the hardware is</h3>
              <div className="mt-4">
                <BarList data={data.byBranch} color="#30b0c7" onClick={(b) => b !== 'Unassigned' && go({ branch: b })} />
              </div>
              {data.topModels.length > 0 && (
                <>
                  <p className="mt-6 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#86868b]">Top models</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {data.topModels.map((m) => (
                      <li key={m.name} className="rounded-full bg-[#f5f5f7] px-3 py-1.5 text-[12px] font-medium">
                        {m.name} <span className="text-[#86868b]">×{m.count}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Upcoming service */}
            <section className="apple-card p-6">
              <h3 className="text-[17px] font-semibold tracking-tight">Service due · next 60 days</h3>
              <ul className="mt-4 divide-y divide-[#f0f0f2]">
                {data.upcomingMaintenance.map((m) => (
                  <li key={m.id}>
                    <Link to={`/assets/${m.asset?.id}`} className="flex items-center justify-between gap-3 py-3 hover:opacity-80">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium">{m.asset?.computerName}</p>
                        <p className="truncate text-[12px] text-[#86868b]">{m.type.toLowerCase()} · last: {m.description}</p>
                      </div>
                      <Badge tone="blue">{fmtDate(m.nextDueAt)}</Badge>
                    </Link>
                  </li>
                ))}
                {data.upcomingMaintenance.length === 0 && <li className="py-6 text-center text-[13px] text-[#86868b]">No scheduled service.</li>}
              </ul>
            </section>

            {/* Activity */}
            <section className="apple-card p-6">
              <h3 className="text-[17px] font-semibold tracking-tight">Recent activity</h3>
              <ol className="mt-4 space-y-3.5">
                {data.recentEvents.map((e) => {
                  const meta = EVENT_META[e.type] ?? EVENT_META.NOTE;
                  return (
                    <li key={e.id} className="flex gap-3">
                      <span
                        className="timeline-dot mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                        style={{ background: meta.color }}
                      >
                        {meta.glyph}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] leading-snug">
                          <Link to={`/assets/${e.asset?.id}`} className="font-semibold hover:text-[#0071e3]">{e.asset?.computerName}</Link>{' '}
                          <span className="text-[#1d1d1f]/80">{e.summary}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#86868b]">{timeAgo(e.at)}{e.by ? ` · ${e.by}` : ''}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>

          {/* Category quick filters */}
          <section className="apple-card p-6">
            <h3 className="text-[17px] font-semibold tracking-tight">Browse by category</h3>
            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
              {data.byCategory.map((c) => (
                <button
                  key={c.name}
                  onClick={() => go({ category: c.name })}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-[#e8e8ed] p-3 text-[12px] font-medium transition-all duration-300 hover:-translate-y-1 hover:border-[#0071e3]/40 hover:shadow-lg"
                >
                  <CategoryIcon type={c.name} size={40} />
                  {categoryMeta(c.name).label}
                  <span className="text-[#86868b]">{c.count}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <RegisterHardwareModal open={registerOpen} onClose={() => setRegisterOpen(false)} />
    </div>
  );
}
