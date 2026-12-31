import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import AssetDetailModal from '../components/AssetDetailModal';
import {
  AttachComponentModal,
  CheckInModal,
  CheckOutModal,
  MaintenanceModal,
  NoteModal,
  IdentityModal,
  StatusModal,
  TransferModal,
} from '../components/ham/ActionModals';
import { CategoryIcon, CountUp, ProgressBar, QrCode } from '../components/ham/charts';
import { Badge, Button } from '../components/ui';
import {
  EVENT_META, categoryMeta, makeModel, fmtDate, fmtDateTime, rupiah, statusMeta, timeAgo,
} from '../lib/ham';
import { autoBaseUrl, migrateProfile, publicBase } from '../lib/labelProfiles';
import type { AssetProfile } from '../types';

type Tab = 'overview' | 'custody' | 'maintenance' | 'finance' | 'timeline' | 'components';
type Action = 'checkout' | 'checkin' | 'transfer' | 'status' | 'maintenance' | 'note' | 'identity' | 'attach' | null;

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'custody', label: 'Custody' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'finance', label: 'Finance' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'components', label: 'Components' },
];

function Fact({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-[#86868b]">{label}</dt>
      <dd className={`mt-0.5 truncate text-[14px] font-medium text-[#1d1d1f] ${mono ? 'font-mono text-[13px]' : ''}`}>
        {children === null || children === undefined || children === '' ? '—' : children}
      </dd>
    </div>
  );
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="apple-card p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-[17px] font-semibold tracking-tight">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Segmented control with a sliding pill, apple.com style. */
function Segmented({ value, onChange, counts }: { value: Tab; onChange: (t: Tab) => void; counts: Partial<Record<Tab, number>> }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>(`[data-tab="${value}"]`);
    if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, counts]);
  return (
    <div className="no-print overflow-x-auto">
      <div ref={wrap} className="relative inline-flex rounded-full bg-[#e8e8ed]/70 p-1">
        {pill && (
          <span
            className="absolute top-1 bottom-1 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
            style={{ left: pill.left, width: pill.width, transition: 'left 0.45s var(--ease-apple), width 0.45s var(--ease-apple)' }}
          />
        )}
        {TABS.map((t) => (
          <button
            key={t.id}
            data-tab={t.id}
            onClick={() => onChange(t.id)}
            className={`seg-tab relative z-10 whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-medium ${value === t.id ? 'text-[#1d1d1f]' : 'text-[#6e6e73] hover:text-[#1d1d1f]'}`}
          >
            {t.label}
            {counts[t.id] ? <span className="ml-1 text-[11px] text-[#86868b]">{counts[t.id]}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AssetProfilePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [p, setP] = useState<AssetProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [action, setAction] = useState<Action>(null);
  const [specOpen, setSpecOpen] = useState(false);

  const load = useCallback(() => {
    setError(null);
    return api.ham.profile(id).then(setP).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  // The on-screen QR mirrors the printed label: it encodes the active label
  // profile's public base URL (so a scan from any phone reaches the app),
  // falling back to this browser's address.
  const [qrBase, setQrBase] = useState(window.location.origin);
  useEffect(() => {
    let alive = true;
    Promise.all([
      api.labelProfiles.get(),
      api.netHost().catch(() => null),
    ])
      .then(([s, net]) => {
        if (!alive) return;
        const active = s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0];
        if (active) {
          setQrBase(publicBase(migrateProfile(active), window.location.origin, autoBaseUrl(net?.preferred ?? null, window.location.origin)));
        }
      })
      .catch(() => { /* keep browser origin */ });
    return () => { alive = false; };
  }, []);

  const done = () => {
    setAction(null);
    load();
  };

  if (error && !p) {
    return (
      <div className="pt-16 text-center">
        <p className="text-[17px] text-[#6e6e73]">{error}</p>
        <Button variant="secondary" className="mt-4" onClick={() => navigate('/')}>Back to register</Button>
      </div>
    );
  }
  if (!p) return <div className="apple-card mt-10 h-56 animate-pulse" />;

  const a = p.asset;
  const sm = statusMeta(a.status);
  const terminal = a.status === 'DISPOSED' || a.status === 'LOST';
  const openAssign = p.assignments.find((x) => !x.returnedAt);
  const dep = p.finance.depreciation;
  const w = p.warranty;
  const isComputer = ['PC', 'NOTEBOOK', 'SERVER'].includes(a.deviceType ?? '');
  const downtime = p.maintenance.reduce((s, m) => s + (m.downtimeHours ?? 0), 0);
  const thisYear = String(new Date().getFullYear());

  const detach = async (childId: string) => {
    try {
      await api.ham.setParent(childId, null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const removeLog = async (logId: string) => {
    try {
      await api.ham.deleteMaintenance(a.id, logId);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const warrantyBadge =
    w.state === 'NONE' ? <Badge>No warranty data</Badge>
    : w.state === 'EXPIRED' ? <Badge tone="red">Expired {Math.abs(w.daysLeft ?? 0)} days ago</Badge>
    : w.state === 'EXPIRING' ? <Badge tone="amber">{w.daysLeft} days left</Badge>
    : <Badge tone="green">{w.daysLeft} days left</Badge>;

  return (
    <div className="space-y-5 pt-8 sm:pt-10">
      <Link to="/" className="no-print text-[13px] font-medium text-[#0071e3] hover:underline">‹ Asset register</Link>

      {/* Header */}
      <section className="apple-card overflow-hidden">
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-start sm:p-8">
          <CategoryIcon type={a.deviceType} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: `${sm.color}1f`, color: sm.color }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: sm.color }} />
                {sm.label}
              </span>
              <span className="text-[12px] font-medium text-[#86868b]">{categoryMeta(a.deviceType).label}</span>
            </div>
            <h1 className="hero-b mt-2 truncate text-[32px] font-semibold tracking-tight sm:text-[40px]">{a.computerName}</h1>
            <p className="mt-1 text-[15px] text-[#6e6e73]">
              {makeModel(a.manufacturer, a.model) || 'Model not recorded'}
              {a.serialNumber && <span className="font-mono text-[13px]"> · S/N {a.serialNumber}</span>}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3 text-[13px]">
              <div>
                <p className="text-[#86868b]">Holder</p>
                <p className="font-semibold">{a.user ? a.user.userName : a.status === 'IN_STOCK' ? 'In stock' : 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-[#86868b]">Branch</p>
                <p className="font-semibold">{a.branch?.name ?? '—'}{a.location ? <span className="font-normal text-[#6e6e73]"> · {a.location}</span> : null}</p>
              </div>
              <div>
                <p className="text-[#86868b]">Book value</p>
                <p className="font-semibold">{dep ? rupiah(dep.bookValue) : '—'}</p>
              </div>
              <div>
                <p className="text-[#86868b]">Warranty</p>
                <div className="mt-0.5">{warrantyBadge}</div>
              </div>
            </div>
          </div>
          <div className="hidden shrink-0 flex-col items-center gap-1.5 sm:flex">
            <div className="rounded-2xl border border-[#e8e8ed] bg-white p-3">
              <QrCode value={`${qrBase}/assets/${a.id}`} size={104} />
            </div>
            <span className="max-w-[128px] truncate text-center font-mono text-[10px] text-[#86868b]" title={qrBase}>
              {qrBase.replace(/^https?:\/\//, '')}
            </span>
            <span className="text-[11px] text-[#86868b]">Scan to open</span>
          </div>
        </div>

        {/* Actions */}
        <div className="no-print flex flex-wrap gap-2 border-t border-[#f0f0f2] bg-[#fbfbfd] px-6 py-4 sm:px-8">
          {!terminal && (a.userId || openAssign ? (
            <Button onClick={() => setAction('checkin')}>Check in</Button>
          ) : a.status !== 'RETIRED' ? (
            <Button onClick={() => setAction('checkout')}>Check out</Button>
          ) : null)}
          {!terminal && <Button variant="secondary" onClick={() => setAction('transfer')}>Transfer</Button>}
          {!terminal && <Button variant="secondary" onClick={() => setAction('maintenance')}>Log maintenance</Button>}
          <Button variant="secondary" onClick={() => setAction('status')}>Change status</Button>
          <Button variant="secondary" onClick={() => setAction('note')}>Add note</Button>
          <Button variant="secondary" onClick={() => navigate(`/labels?ids=${a.id}`)}>Print label</Button>
          <span className="flex-1" />
          <Button variant="ghost" onClick={() => setAction('identity')}>Edit identity</Button>
          {isComputer && <Button variant="ghost" onClick={() => navigate(`/assets/${a.id}/edit`)}>Edit DMR specs</Button>}
        </div>
      </section>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <Segmented
        value={tab}
        onChange={setTab}
        counts={{ custody: p.assignments.length, maintenance: p.maintenance.length, timeline: p.events.length, components: p.components.length }}
      />

      <div key={tab} className="page-enter space-y-4">
        {tab === 'overview' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Identity">
              <dl className="grid grid-cols-2 gap-4">
                <Fact label="Category">{categoryMeta(a.deviceType).label}</Fact>
                <Fact label="Manufacturer">{a.manufacturer}</Fact>
                <Fact label="Model">{a.model}</Fact>
                <Fact label="Serial number" mono>{a.serialNumber}</Fact>
                <Fact label="Part of">
                  {a.parent ? <Link className="text-[#0071e3] hover:underline" to={`/assets/${a.parent.id}`}>{a.parent.computerName}</Link> : null}
                </Fact>
              </dl>
            </Panel>
            <Panel title="Placement">
              <dl className="grid grid-cols-2 gap-4">
                <Fact label="Holder">{a.user?.userName}</Fact>
                <Fact label="Global ID" mono>{a.user?.globalId}</Fact>
                <Fact label="Department">{a.user?.department}</Fact>
                <Fact label="Branch">{a.branch?.name}</Fact>
                <Fact label="Room / location">{a.location}</Fact>
                <Fact label="Cost center">{a.costCenter}</Fact>
                <Fact label="First deployed">{a.deployedAt ? fmtDate(a.deployedAt) : null}</Fact>
                <Fact label="Due back">{openAssign?.dueBack ? fmtDate(openAssign.dueBack) : null}</Fact>
              </dl>
            </Panel>
            <Panel title="Goods receipt (Procurement)">
              {a.procurement ? (
                <>
                  <dl className="grid grid-cols-2 gap-4">
                    <Fact label="PO number" mono>{a.procurement.poNumber}</Fact>
                    <Fact label="Invoice number" mono>{a.procurement.invoiceNumber}</Fact>
                    <Fact label="Supplier">{a.procurement.supplier}</Fact>
                    <Fact label="Warranty provider">{a.procurement.warrantyProvider}</Fact>
                    <Fact label="Purchase date">{a.procurement.purchaseDate ? fmtDate(a.procurement.purchaseDate) : null}</Fact>
                    <Fact label="Purchase cost">{a.procurement.purchaseCost != null ? rupiah(a.procurement.purchaseCost) : null}</Fact>
                  </dl>
                  <p className="mt-3 text-[12px] leading-relaxed text-[#86868b]">
                    Recorded by {a.procurement.receivedBy ?? 'procurement'} on {fmtDate(a.procurement.createdAt)} · linked automatically by serial match.
                    {' '}<Link className="text-[#0071e3] hover:underline" to="/procurement">Open register</Link>
                  </p>
                </>
              ) : (
                <p className="text-[13px] leading-relaxed text-[#6e6e73]">
                  No goods receipt linked yet. When Procurement records this unit (serial{' '}
                  <span className="font-mono">{a.serialNumber ?? 'not recorded'}</span>), the receipt attaches
                  automatically and its PO, invoice, supplier, cost and warranty values copy onto this asset.{' '}
                  <Link className="text-[#0071e3] hover:underline" to="/procurement">Open register</Link>
                </p>
              )}
            </Panel>
            <Panel title="Warranty">
              <dl className="grid grid-cols-2 gap-4">
                <Fact label="Covered until">{a.warrantyExpiry ? fmtDate(a.warrantyExpiry) : null}</Fact>
              </dl>
              <div className="mt-4">{warrantyBadge}</div>
              {a.disposedAt && (
                <p className="mt-4 rounded-xl bg-[#ffeceb] px-4 py-3 text-[13px] text-[#c62828]">
                  Disposed {fmtDate(a.disposedAt)}{a.disposalMethod ? ` · ${a.disposalMethod}` : ''}
                </p>
              )}
            </Panel>
            {isComputer && (
              <Panel title="Configuration" action={<button onClick={() => setSpecOpen(true)} className="no-print text-[13px] font-medium text-[#0071e3] hover:underline">Full spec sheet</button>}>
                <dl className="grid grid-cols-2 gap-4">
                  <Fact label="CPU">{[a.cpuVendor, a.cpuModel].filter(Boolean).join(' ')}</Fact>
                  <Fact label="RAM">{a.ramGb ? `${a.ramGb} GB` : null}</Fact>
                  <Fact label="Storage">{[a.storageC && `C: ${a.storageC}`, a.storageD && `D: ${a.storageD}`].filter(Boolean).join(' · ')}</Fact>
                  <Fact label="OS">{a.osVersion ?? a.osFamily}</Fact>
                  <Fact label="IP address" mono>{a.ipAddress}</Fact>
                  <Fact label="MAC (LAN)" mono>{a.macLan}</Fact>
                </dl>
              </Panel>
            )}
            {a.notes && (
              <Panel title="Notes">
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-[#1d1d1f]/85">{a.notes}</p>
              </Panel>
            )}
          </div>
        )}

        {tab === 'custody' && (
          <Panel title="Chain of custody">
            <ol className="relative space-y-0">
              {p.assignments.map((x, i) => (
                <li key={x.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < p.assignments.length - 1 && <span className="absolute left-[15px] top-8 bottom-0 w-px bg-[#e8e8ed]" />}
                  <span
                    className={`timeline-dot relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${x.returnedAt ? 'bg-[#f0f0f2] text-[#6e6e73]' : 'bg-[#34c759] text-white'}`}
                  >
                    {x.user.userName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15px] font-semibold">{x.user.userName}</p>
                      {x.user.globalId && <span className="font-mono text-[12px] text-[#86868b]">{x.user.globalId}</span>}
                      {!x.returnedAt && <Badge tone="green">Current holder</Badge>}
                      {!x.returnedAt && x.dueBack && new Date(x.dueBack) < new Date() && <Badge tone="red">Overdue</Badge>}
                    </div>
                    <p className="mt-0.5 text-[13px] text-[#6e6e73]">
                      {fmtDate(x.assignedAt)} → {x.returnedAt ? fmtDate(x.returnedAt) : 'now'}
                      {x.dueBack && ` · due back ${fmtDate(x.dueBack)}`}
                    </p>
                    <p className="mt-1 text-[12px] text-[#86868b]">
                      {[
                        x.assignedBy && `issued by ${x.assignedBy}`,
                        x.conditionOut && `out: ${x.conditionOut}`,
                        x.returnedBy && `received by ${x.returnedBy}`,
                        x.conditionIn && `in: ${x.conditionIn}`,
                      ].filter(Boolean).join(' · ')}
                    </p>
                    {x.notes && <p className="mt-1 text-[13px] text-[#1d1d1f]/80">{x.notes}</p>}
                  </div>
                </li>
              ))}
              {p.assignments.length === 0 && <p className="text-[14px] text-[#86868b]">Never checked out.</p>}
            </ol>
          </Panel>
        )}

        {tab === 'maintenance' && (
          <>
            <div className="grid grid-cols-3 gap-4">
              <div className="apple-card p-5">
                <p className="text-[12px] text-[#6e6e73]">Service jobs</p>
                <p className="mt-1 text-[26px] font-semibold tabular-nums"><CountUp value={p.maintenance.length} /></p>
              </div>
              <div className="apple-card p-5">
                <p className="text-[12px] text-[#6e6e73]">Lifetime cost</p>
                <p className="mt-1 text-[26px] font-semibold tabular-nums"><CountUp value={p.finance.maintenanceCost} format={rupiah} /></p>
              </div>
              <div className="apple-card p-5">
                <p className="text-[12px] text-[#6e6e73]">Downtime</p>
                <p className="mt-1 text-[26px] font-semibold tabular-nums"><CountUp value={downtime} format={(n) => `${Math.round(n)} h`} /></p>
              </div>
            </div>
            <Panel title="Service history" action={!terminal && <Button className="no-print" onClick={() => setAction('maintenance')}>Log maintenance</Button>}>
              <ul className="divide-y divide-[#f0f0f2]">
                {p.maintenance.map((m) => (
                  <li key={m.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start">
                    <div className="w-32 shrink-0">
                      <Badge tone={m.type === 'REPAIR' ? 'amber' : m.type === 'UPGRADE' ? 'blue' : 'green'}>{m.type}</Badge>
                      <p className="mt-1.5 text-[12px] text-[#86868b]">{fmtDate(m.performedAt)}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium">{m.description}</p>
                      <p className="mt-0.5 text-[12px] text-[#86868b]">
                        {[
                          m.vendor,
                          m.performedBy && `by ${m.performedBy}`,
                          m.downtimeHours != null && `${m.downtimeHours} h downtime`,
                          m.nextDueAt && `next due ${fmtDate(m.nextDueAt)}`,
                        ].filter(Boolean).join(' · ')}
                      </p>
                      {m.dmrRequest && (
                        <Link to="/history" className="mt-1 inline-block text-[12px] font-medium text-[#0071e3] hover:underline">
                          From {m.dmrRequest.requestNumber}
                        </Link>
                      )}
                    </div>
                    <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                      <p className="text-[14px] font-semibold tabular-nums">{m.cost != null ? rupiah(m.cost) : '—'}</p>
                      {isAdmin && (
                        <button onClick={() => removeLog(m.id)} className="no-print text-[12px] text-[#ff3b30] hover:underline">Remove</button>
                      )}
                    </div>
                  </li>
                ))}
                {p.maintenance.length === 0 && <li className="py-6 text-center text-[14px] text-[#86868b]">No maintenance recorded. Completed REPAIR / REPLACE DMRs appear here automatically.</li>}
              </ul>
            </Panel>
          </>
        )}

        {tab === 'finance' && (
          dep ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="apple-card p-5">
                  <p className="text-[12px] text-[#6e6e73]">Purchase cost</p>
                  <p className="mt-1 text-[22px] font-semibold tabular-nums">{rupiah(dep.cost)}</p>
                </div>
                <div className="apple-card p-5">
                  <p className="text-[12px] text-[#6e6e73]">Book value today</p>
                  <p className="mt-1 text-[22px] font-semibold tabular-nums text-[#0071e3]"><CountUp value={dep.bookValue} format={rupiah} /></p>
                </div>
                <div className="apple-card p-5">
                  <p className="text-[12px] text-[#6e6e73]">Annual depreciation</p>
                  <p className="mt-1 text-[22px] font-semibold tabular-nums">{rupiah(dep.annual)}</p>
                </div>
                <div className="apple-card p-5">
                  <p className="text-[12px] text-[#6e6e73]">Total cost of ownership</p>
                  <p className="mt-1 text-[22px] font-semibold tabular-nums">{rupiah(dep.cost + p.finance.maintenanceCost)}</p>
                  <p className="mt-1 text-[11px] text-[#86868b]">purchase + {rupiah(p.finance.maintenanceCost)} service</p>
                </div>
              </div>
              <Panel title="Depreciation · straight line">
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="text-[#6e6e73]">{dep.ageYears} of {dep.lifeYears} years used</span>
                  <span className="font-semibold">{dep.percent}% depreciated</span>
                </div>
                <div className="mt-2">
                  <ProgressBar percent={dep.percent} color={dep.fullyDepreciated ? '#ff9f0a' : '#0071e3'} />
                </div>
                {dep.fullyDepreciated && (
                  <p className="mt-3 rounded-xl bg-[#fff4e0] px-4 py-3 text-[13px] text-[#b25000]">
                    Fully depreciated — a candidate for the next hardware refresh.
                  </p>
                )}
                <div className="mt-5 overflow-x-auto">
                  <table className="min-w-full text-[13px]">
                    <thead className="text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#86868b]">
                      <tr>
                        <th className="py-2 pr-4">Year</th>
                        <th className="py-2 pr-4 text-right">Opening</th>
                        <th className="py-2 pr-4 text-right">Depreciation</th>
                        <th className="py-2 text-right">Closing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f0f2]">
                      {dep.schedule.map((row) => (
                        <tr key={row.year} className={row.label === thisYear ? 'bg-[#0071e3]/5 font-semibold' : ''}>
                          <td className="py-2.5 pr-4">
                            {row.label} <span className="text-[#86868b]">· yr {row.year}</span>
                            {row.label === thisYear && <span className="ml-2"><Badge tone="blue">now</Badge></span>}
                          </td>
                          <td className="py-2.5 pr-4 text-right tabular-nums">{rupiah(row.opening)}</td>
                          <td className="py-2.5 pr-4 text-right tabular-nums text-[#ff3b30]">−{rupiah(row.depreciation)}</td>
                          <td className="py-2.5 text-right tabular-nums">{rupiah(row.closing)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-[12px] text-[#86868b]">
                  Salvage value {rupiah(dep.salvage)} · useful life {dep.lifeYears} years. Purchase data is owned by the Procurement register.
                </p>
              </Panel>
            </>
          ) : (
            <Panel title="Finance">
              <p className="text-[14px] text-[#6e6e73]">
                No purchase data yet — it arrives with the goods receipt from Procurement (linked by serial number).
              </p>
              <Link to="/procurement" className="mt-4 inline-block rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-[#0077ed]">
                Open procurement register
              </Link>
            </Panel>
          )
        )}

        {tab === 'timeline' && (
          <Panel title="Audit timeline">
            <ol className="relative">
              {p.events.map((e, i) => {
                const meta = EVENT_META[e.type] ?? EVENT_META.NOTE;
                return (
                  <li key={e.id} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < p.events.length - 1 && <span className="absolute left-[13px] top-7 bottom-0 w-px bg-[#e8e8ed]" />}
                    <span
                      className="timeline-dot relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                      style={{ background: meta.color, animationDelay: `${Math.min(i, 12) * 40}ms` }}
                    >
                      {meta.glyph}
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="text-[14px] leading-snug">
                        <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: meta.color }}>{meta.label}</span>
                        {e.summary}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#86868b]" title={fmtDateTime(e.at)}>
                        {fmtDateTime(e.at)} · {timeAgo(e.at)}{e.by ? ` · ${e.by}` : ''}
                      </p>
                    </div>
                  </li>
                );
              })}
              {p.events.length === 0 && <p className="text-[14px] text-[#86868b]">No events yet.</p>}
            </ol>
          </Panel>
        )}

        {tab === 'components' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Attached components" action={!terminal && <Button className="no-print" onClick={() => setAction('attach')}>Attach</Button>}>
              <ul className="divide-y divide-[#f0f0f2]">
                {p.components.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-3">
                    <CategoryIcon type={c.deviceType} size={34} />
                    <Link to={`/assets/${c.id}`} className="min-w-0 flex-1 hover:opacity-80">
                      <p className="truncate text-[14px] font-medium">{c.computerName}</p>
                      <p className="truncate text-[12px] text-[#86868b]">{[c.computerName, c.model, c.serialNumber && `S/N ${c.serialNumber}`].filter(Boolean).join(' · ')}</p>
                    </Link>
                    <button onClick={() => detach(c.id)} className="no-print text-[12px] font-medium text-[#ff3b30] hover:underline">Detach</button>
                  </li>
                ))}
                {p.components.length === 0 && <li className="py-6 text-center text-[14px] text-[#86868b]">No monitors, docks or UPS linked yet.</li>}
              </ul>
            </Panel>
            <Panel title="Parent asset">
              {a.parent ? (
                <div className="flex items-center gap-3">
                  <CategoryIcon type={a.parent.deviceType} size={40} />
                  <Link to={`/assets/${a.parent.id}`} className="min-w-0 flex-1 hover:opacity-80">
                    <p className="truncate text-[15px] font-semibold">{a.parent.computerName}</p>
                    <p className="text-[12px] text-[#86868b]">{a.parent.computerName}</p>
                  </Link>
                  <button onClick={() => detach(a.id)} className="no-print text-[12px] font-medium text-[#ff3b30] hover:underline">Detach</button>
                </div>
              ) : (
                <p className="text-[14px] text-[#86868b]">Standalone — not part of another asset.</p>
              )}
            </Panel>
          </div>
        )}
      </div>

      {action === 'checkout' && <CheckOutModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      {action === 'checkin' && <CheckInModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      {action === 'transfer' && <TransferModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      {action === 'status' && <StatusModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      {action === 'maintenance' && <MaintenanceModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      {action === 'note' && <NoteModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      {action === 'identity' && <IdentityModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      {action === 'attach' && <AttachComponentModal asset={a} onClose={() => setAction(null)} onDone={done} />}
      <AssetDetailModal
        asset={specOpen ? a : null}
        onClose={() => setSpecOpen(false)}
        onEdit={() => navigate(`/assets/${a.id}/edit`)}
      />
    </div>
  );
}
