import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  api, type AccidentReport, type AuditEvent, type ForticlientRequest,
  type NetworkConnectionRequest, type ServiceStatus, type ShareFolderRequest, type WifiRequest,
} from '../api/client';
import type { DmrRequest } from '../types';
import { Badge, Button, PageHero, SectionCard, Select, TextInput } from '../components/ui';
import { Kpi } from '../components/ham/charts';

// ---------------------------------------------------------------------------
// Reports — the audit-friendly register of finished work plus the system-wide
// audit log. Two views:
//   Done tasks: every completed / rejected request and resolved / closed
//     incident with finish date, closing engineer, osTicket number and an
//     expandable per-request history (who moved it through which state, when).
//   Audit log: chronological feed of every create / status change / approval
//     / incident edit across DMR, 010, 012, 024, 027 and 028, filterable by
//     form and date range and exportable as CSV — the evidence trail auditors
//     ask for. Open work stays in the Service queue.
// ---------------------------------------------------------------------------

type Kind = 'DMR' | 'Wi-Fi' | 'Share Folder' | 'Network' | 'FortiClient' | 'Incident';
type HistRow = { at: string; by: string; action: string; detail?: string };

interface Row {
  id: string;
  kind: Kind;
  number: string;
  headline: string;
  requester: string;
  owner: string;
  doneAt: string;
  state: 'COMPLETED' | 'REJECTED' | 'RESOLVED' | 'CLOSED';
  osTicketId: string | null;
  reopen: 'wifi' | 'share' | 'net' | 'vpn' | 'accident' | null;
  history: HistRow[];
}

const lastAt = (history: HistRow[], status: string, fallback: string) => {
  const hit = [...history].reverse().find((h) => h.action === `status → ${status}` || h.action === `state ${status}`);
  return hit?.at ?? fallback;
};

const fmt = (iso: string) => new Date(iso).toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });

const esc = (v: string | number | null) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const FORMS: Kind[] = ['DMR', 'Wi-Fi', 'Share Folder', 'Network', 'FortiClient', 'Incident'];

export default function ReportsPage() {
  const [tab, setTab] = useState<'done' | 'audit'>('done');
  const [rows, setRows] = useState<Row[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [tickets, setTickets] = useState(0);
  const [kind, setKind] = useState<'ALL' | Kind>('ALL');
  const [range, setRange] = useState('90');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [aForm, setAForm] = useState('');
  const [aFrom, setAFrom] = useState('');
  const [aTo, setATo] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([
      api.dmrList(1, 200),
      api.forms.listWifi(),
      api.forms.listShareFolder(),
      api.forms.listNet(),
      api.forms.listVpn(),
      api.forms.listAccident(),
    ])
      .then(([dmr, wifi, share, net, vpn, acc]) => {
        const out: Row[] = [];
        let open = 0;
        let ticketTotal = 0;

        const pushForm = (
          k: Kind,
          r: {
            id: string; requestNumber: string; status: ServiceStatus;
            statusHistory: { status: string; at: string; by: string }[] | null;
            updatedAt: string; misEngineer: string | null; osTicketId: string | null;
          },
          headline: string, reopen: Row['reopen'], creator: string | null,
        ) => {
          if (r.osTicketId) ticketTotal++;
          if (r.status === 'PENDING' || r.status === 'IN_PROGRESS') open++;
          const hist: HistRow[] = [
            { at: r.statusHistory?.[0]?.at ?? r.updatedAt, by: creator ?? 'portal', action: 'created' },
            ...(r.statusHistory ?? []).map((h) => ({ at: h.at, by: h.by, action: `status → ${h.status}` })),
          ];
          if (r.status === 'COMPLETED' || r.status === 'REJECTED') {
            out.push({
              id: r.id, kind: k, number: r.requestNumber, headline,
              requester: creator ?? '—', owner: r.misEngineer ?? '—',
              doneAt: lastAt(hist, r.status, r.updatedAt),
              state: r.status, osTicketId: r.osTicketId, reopen, history: hist,
            });
          }
        };

        for (const d of dmr.items as DmrRequest[]) {
          pushForm('DMR', d, d.asset?.computerName ?? d.requestType, null, d.filledByName ?? d.user?.userName ?? null);
        }
        for (const w of wifi as WifiRequest[]) pushForm('Wi-Fi', w, w.deviceName, 'wifi', w.requesterName);
        for (const s of share as ShareFolderRequest[]) pushForm('Share Folder', s, s.directoryPath, 'share', s.requesterName);
        for (const n of net as NetworkConnectionRequest[]) pushForm('Network', n, n.venue, 'net', n.requesterName);
        for (const v of vpn as ForticlientRequest[]) {
          pushForm('FortiClient', v, v.mode === 'CREATE_NEW' ? 'New VPN ID' : `Activate ${v.targetGlobalId ?? 'ID'}`, 'vpn', v.requesterName);
        }
        for (const a of acc as AccidentReport[]) {
          if (a.osTicketId) ticketTotal++;
          if (a.incidentState === 'OPEN' || a.incidentState === 'IN_PROGRESS') open++;
          const hist: HistRow[] = [
            { at: a.createdAt, by: a.reportedBy ?? 'admin', action: 'created', detail: `severity ${a.severity}` },
            ...(a.history ?? []),
          ];
          if (a.incidentState === 'RESOLVED' || a.incidentState === 'CLOSED') {
            out.push({
              id: a.id, kind: 'Incident', number: a.reportNumber, headline: a.affectedSystem,
              requester: a.reportedBy ?? '—', owner: a.assignedOwner ?? a.preparedBy ?? '—',
              doneAt: a.incidentEnd ?? a.updatedAt, state: a.incidentState,
              osTicketId: a.osTicketId, reopen: 'accident', history: hist,
            });
          }
        }
        setRows(out.sort((x, y) => y.doneAt.localeCompare(x.doneAt)));
        setOpenCount(open);
        setTickets(ticketTotal);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadAudit = useCallback(() => {
    api.forms.audit({ form: aForm || undefined, from: aFrom || undefined, to: aTo || undefined })
      .then((r) => { setEvents(r.events); setAuditTotal(r.total); })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [aForm, aFrom, aTo]);

  useEffect(() => {
    if (tab === 'audit') loadAudit();
  }, [tab, loadAudit]);

  const filtered = useMemo(() => {
    const days = Number(range);
    const cutoff = days ? Date.now() - days * 86400000 : 0;
    return rows.filter((r) => (kind === 'ALL' || r.kind === kind) && (!cutoff || new Date(r.doneAt).getTime() >= cutoff));
  }, [rows, kind, range]);

  const doneThisMonth = useMemo(() => {
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    return rows.filter((r) => new Date(r.doneAt).getTime() >= start.getTime()).length;
  }, [rows]);

  const exportCsv = (which: 'done' | 'audit') => {
    const head = which === 'done'
      ? ['Request', 'Type', 'State', 'Subject', 'Requester', 'Closed by', 'Done on', 'osTicket']
      : ['When', 'Actor', 'Form', 'Request', 'Action', 'Detail'];
    const lines = which === 'done'
      ? filtered.map((r) => [r.number, r.kind, r.state, r.headline, r.requester, r.owner, day(r.doneAt), r.osTicketId ?? ''].map(esc).join(','))
      : events.map((e) => [fmt(e.at), e.by, e.form, e.number, e.action, e.detail ?? ''].map(esc).join(','));
    const blob = new Blob([`${head.join(',')}\n${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mis-${which === 'done' ? 'done-tasks' : 'audit-log'}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reopen = async (r: Row) => {
    setBusy(r.id); setError(null);
    try {
      if (r.reopen === 'wifi') await api.forms.setWifiStatus(r.id, { status: 'IN_PROGRESS' });
      else if (r.reopen === 'share') await api.forms.setShareFolderStatus(r.id, { status: 'IN_PROGRESS' });
      else if (r.reopen === 'net') await api.forms.setNetStatus(r.id, { status: 'IN_PROGRESS' });
      else if (r.reopen === 'vpn') await api.forms.setVpnStatus(r.id, { status: 'IN_PROGRESS' });
      else if (r.reopen === 'accident') await api.forms.updateAccident(r.id, { incidentState: 'IN_PROGRESS' });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHero
        eyebrow="Reports"
        title="Done work."
        highlight="Full history."
        subtitle="Audit-friendly register of completed requests and resolved incidents, plus the chronological audit log of every create, status change, approval and incident edit — each with actor and timestamp. Open work stays in the Service queue."
      >
        <Button variant="secondary" onClick={() => (tab === 'audit' ? loadAudit() : load())}>Refresh</Button>
        <Button variant="secondary" onClick={() => exportCsv(tab)} disabled={tab === 'audit' ? events.length === 0 : filtered.length === 0}>
          Export CSV
        </Button>
      </PageHero>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Open right now" value={openCount} sub="pending + in progress, all forms" />
        <Kpi label="Closed (all time)" value={rows.length} sub="completed + rejected, resolved incidents" />
        <Kpi label="Closed this month" value={doneThisMonth} sub={new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} />
        <Kpi label="osTicket jobs" value={tickets} sub="tickets pushed to the helpdesk" />
      </div>

      {/* View switch */}
      <div className="flex w-fit rounded-full border border-[#d2d2d7] bg-white p-1">
        {([['done', 'Done tasks'], ['audit', 'Audit log']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-full px-5 py-2 text-[13px] font-medium transition ${tab === key ? 'bg-[#1d1d1f] text-white' : 'text-[#1d1d1f]/70 hover:text-[#1d1d1f]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'done' ? (
        <SectionCard title="Completed & rejected work" subtitle={`${filtered.length} row${filtered.length === 1 ? '' : 's'} in view · click a row for its full history`}>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Select value={kind} onChange={(e) => setKind(e.target.value as 'ALL' | Kind)} className="!w-48">
              <option value="ALL">All form types</option>
              {FORMS.map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
            <Select value={range} onChange={(e) => setRange(e.target.value)} className="!w-44">
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last 12 months</option>
              <option value="0">All time</option>
            </Select>
            <div className="ml-auto flex flex-wrap gap-1.5">
              <Badge tone="amber">{openCount} open in queues</Badge>
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#86868b]">Nothing closed in this window yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#e4e4e7] text-[11px] uppercase tracking-wide text-[#86868b]">
                    <th className="px-3 py-2 font-medium">Request</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">State</th>
                    <th className="px-3 py-2 font-medium">Subject</th>
                    <th className="px-3 py-2 font-medium">Requester</th>
                    <th className="px-3 py-2 font-medium">Closed by</th>
                    <th className="px-3 py-2 font-medium">Done</th>
                    <th className="px-3 py-2 font-medium">osTicket</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <Fragment key={`${r.kind}-${r.id}`}>
                      <tr
                        onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                        className="cursor-pointer border-b border-[#f0f0f2] transition hover:bg-[#fbfbfd]"
                      >
                        <td className="px-3 py-2.5 font-mono font-semibold text-[#0071e3]">{r.number}</td>
                        <td className="px-3 py-2.5 text-[#6e6e73]">{r.kind}</td>
                        <td className="px-3 py-2.5">
                          {r.state === 'REJECTED' ? <Badge tone="red">rejected</Badge>
                            : r.state === 'COMPLETED' ? <Badge tone="green">done</Badge>
                              : <Badge tone="blue">{r.state.toLowerCase()}</Badge>}
                        </td>
                        <td className="max-w-[24ch] truncate px-3 py-2.5 font-medium text-[#1d1d1f]" title={r.headline}>{r.headline}</td>
                        <td className="px-3 py-2.5 text-[#48484a]">{r.requester}</td>
                        <td className="px-3 py-2.5 text-[#48484a]">{r.owner}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[#6e6e73]">{day(r.doneAt)}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[#86868b]">{r.osTicketId ? `#${r.osTicketId}` : '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          {r.reopen && (
                            <button
                              type="button"
                              disabled={busy === r.id}
                              onClick={(e) => { e.stopPropagation(); reopen(r); }}
                              className="mr-2 rounded-full border border-[#d2d2d7] px-2.5 py-1 text-[11px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3] disabled:opacity-50"
                            >
                              Reopen
                            </button>
                          )}
                          <span className="text-[12px] text-[#86868b]">{expanded === r.id ? '▾' : '▸'}</span>
                        </td>
                      </tr>
                      {expanded === r.id && (
                        <tr className="border-b border-[#f0f0f2] bg-[#fbfbfd]">
                          <td colSpan={9} className="px-6 py-3">
                            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#86868b]">History — {r.number}</p>
                            <ul className="space-y-1">
                              {r.history.map((h, i) => (
                                <li key={i} className="flex flex-wrap items-baseline gap-x-3 text-[12px] text-[#48484a]">
                                  <span className="w-40 shrink-0 font-mono text-[#86868b]">{fmt(h.at)}</span>
                                  <span className="w-28 shrink-0 font-medium text-[#1d1d1f]">{h.by}</span>
                                  <span>{h.action}</span>
                                  {h.detail && <span className="text-[#86868b]">— {h.detail}</span>}
                                </li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      ) : (
        <SectionCard title="Audit log" subtitle={`${auditTotal} event${auditTotal === 1 ? '' : 's'} match · newest first`}>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6e6e73]">Form</span>
              <Select value={aForm} onChange={(e) => setAForm(e.target.value)} className="!w-44">
                <option value="">All forms</option>
                {FORMS.map((f) => <option key={f} value={f}>{f}</option>)}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6e6e73]">From</span>
              <TextInput type="date" value={aFrom} onChange={(e) => setAFrom(e.target.value)} className="!w-40" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6e6e73]">To</span>
              <TextInput type="date" value={aTo} onChange={(e) => setATo(e.target.value)} className="!w-40" />
            </label>
          </div>

          {events.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#86868b]">No events in this window.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#e4e4e7] text-[11px] uppercase tracking-wide text-[#86868b]">
                    <th className="px-3 py-2 font-medium">When</th>
                    <th className="px-3 py-2 font-medium">Actor</th>
                    <th className="px-3 py-2 font-medium">Form</th>
                    <th className="px-3 py-2 font-medium">Request</th>
                    <th className="px-3 py-2 font-medium">Action</th>
                    <th className="px-3 py-2 font-medium">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e, i) => (
                    <tr key={`${e.number}-${e.at}-${i}`} className="border-b border-[#f0f0f2] transition hover:bg-[#fbfbfd]">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-[#86868b]">{fmt(e.at)}</td>
                      <td className="px-3 py-2 font-medium text-[#1d1d1f]">{e.by}</td>
                      <td className="px-3 py-2 text-[#6e6e73]">{e.form}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-[#0071e3]">{e.number}</td>
                      <td className="px-3 py-2 text-[#48484a]">{e.action}</td>
                      <td className="max-w-[36ch] truncate px-3 py-2 text-[12px] text-[#86868b]" title={e.detail ?? ''}>{e.detail ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-[#86868b]">
            The feed is assembled from the append-only status timelines of every request and the incident audit trail —
            entries are never edited or deleted after the fact; reopening a task only appends a new event.
          </p>
        </SectionCard>
      )}
    </div>
  );
}
