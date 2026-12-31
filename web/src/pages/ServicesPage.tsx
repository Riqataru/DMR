import { useCallback, useEffect, useState } from 'react';
import {
  api, type ForticlientRequest, type NetworkConnectionRequest, type ServiceStatus,
  type ShareFolderRequest, type WifiRequest,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Badge, Button, PageHero, SectionCard, TextInput } from '../components/ui';
import { statusBadge } from './MyRequestsPage';

// ---------------------------------------------------------------------------
// Service queue — the MIS worklist for the four access forms (Wi-Fi 010,
// Share Folder 027, Network non-SEID 012, FortiClient 024). Engineers move
// each request through Pending → In Progress → Done (or Rejected); while a
// card is In Progress the MIS block of the paper form (assigned IP / issued
// password / approved permission / MAC register-delete) can be filled inline
// and is saved with the status change. osTicket numbers travel with the card.
// ---------------------------------------------------------------------------

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });

/** Queues show open work only — completed tasks live on the Reports page. */
const OPEN: ServiceStatus[] = ['PENDING', 'IN_PROGRESS'];
const openOnly = <T extends { status: ServiceStatus }>(list: T[]) => list.filter((x) => OPEN.includes(x.status));

interface MisInput { key: string; label: string; placeholder?: string; options?: [string, string][] }
interface Row {
  id: string;
  number: string;
  date: string;
  headline: string;
  meta: (string | null)[];
  body?: string | null;
  status: ServiceStatus;
  osTicketId: string | null;
  misInputs: MisInput[];
  misValues: Record<string, string>;
}

function QueueCard({
  title, subtitle, rows, busy, onStatus,
}: {
  title: string;
  subtitle: string;
  rows: Row[];
  busy: string | null;
  onStatus: (id: string, status: ServiceStatus, extra: Record<string, string>) => void;
}) {
  const [draft, setDraft] = useState<Record<string, Record<string, string>>>({});
  const value = (r: Row, key: string) => draft[r.id]?.[key] ?? r.misValues[key] ?? '';

  return (
    <SectionCard title={title} subtitle={subtitle}>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-[#86868b]">Nothing in this queue.</p>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{r.number}</span>
                <span className="max-w-[46ch] truncate text-[14px] font-medium text-[#1d1d1f]">{r.headline}</span>
                {statusBadge(r.status)}
                {r.osTicketId && <Badge tone="slate">osTicket #{r.osTicketId}</Badge>}
                <span className="ml-auto text-[12px] text-[#86868b]">{fmtDate(r.date)}</span>
              </div>
              <p className="mt-1.5 text-[12px] text-[#6e6e73]">{r.meta.filter(Boolean).join(' · ')}</p>
              {r.body && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-[#f5f5f7] px-3 py-2 text-[13px] leading-relaxed text-[#48484a]">{r.body}</p>}

              {r.status === 'IN_PROGRESS' && r.misInputs.length > 0 && (
                <div className="mt-3 grid gap-3 rounded-xl border border-[#e4e4e7] bg-white p-3 sm:grid-cols-3">
                  {r.misInputs.map((mi) => (
                    <label key={mi.key} className="block">
                      <span className="mb-1 block text-[11px] font-medium text-[#6e6e73]">{mi.label}</span>
                      {mi.options ? (
                        <select
                          className="w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] text-[#1d1d1f] outline-none focus:border-[#0071e3]"
                          value={value(r, mi.key)}
                          onChange={(e) => setDraft((d) => ({ ...d, [r.id]: { ...d[r.id], [mi.key]: e.target.value } }))}
                        >
                          <option value="">—</option>
                          {mi.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      ) : (
                        <TextInput
                          value={value(r, mi.key)}
                          placeholder={mi.placeholder}
                          onChange={(e) => setDraft((d) => ({ ...d, [r.id]: { ...d[r.id], [mi.key]: e.target.value } }))}
                          className="!py-2 !text-[13px]"
                        />
                      )}
                    </label>
                  ))}
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {r.status === 'PENDING' && (
                  <Button variant="secondary" disabled={busy === r.id} onClick={() => onStatus(r.id, 'IN_PROGRESS', {})}>
                    {busy === r.id ? '…' : 'Start work'}
                  </Button>
                )}
                {r.status === 'IN_PROGRESS' && (
                  <Button
                    disabled={busy === r.id}
                    onClick={() => {
                      const extra: Record<string, string> = {};
                      for (const mi of r.misInputs) extra[mi.key] = value(r, mi.key);
                      onStatus(r.id, 'COMPLETED', extra);
                    }}
                  >
                    {busy === r.id ? '…' : 'Mark done'}
                  </Button>
                )}
                {r.status !== 'COMPLETED' && r.status !== 'REJECTED' && (
                  <Button variant="secondary" disabled={busy === r.id} onClick={() => onStatus(r.id, 'REJECTED', {})}>
                    Reject
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}

export default function ServicesPage() {
  const { account } = useAuth();
  const [wifi, setWifi] = useState<WifiRequest[]>([]);
  const [share, setShare] = useState<ShareFolderRequest[]>([]);
  const [net, setNet] = useState<NetworkConnectionRequest[]>([]);
  const [vpn, setVpn] = useState<ForticlientRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([api.forms.listWifi(), api.forms.listShareFolder(), api.forms.listNet(), api.forms.listVpn()])
      .then(([w, s, n, v]) => { setWifi(w); setShare(s); setNet(n); setVpn(v); })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (
    kind: 'wifi' | 'share' | 'net' | 'vpn',
    id: string,
    status: ServiceStatus,
    extra: Record<string, string>,
  ) => {
    setBusy(id); setError(null);
    try {
      const payload: Record<string, unknown> = {
        status,
        misEngineer: account?.displayName ?? null,
        approved: status === 'REJECTED' ? false : status === 'COMPLETED' ? true : null,
      };
      if (extra.assignedIp) payload.assignedIp = extra.assignedIp;
      if (extra.issuedPassword) payload.issuedPassword = extra.issuedPassword;
      if (extra.approvedAccess) payload.approvedAccess = extra.approvedAccess;
      if (extra.macAction) payload.macAction = extra.macAction;
      if (kind === 'wifi') await api.forms.setWifiStatus(id, payload as never);
      else if (kind === 'share') await api.forms.setShareFolderStatus(id, payload as never);
      else if (kind === 'net') await api.forms.setNetStatus(id, payload as never);
      else await api.forms.setVpnStatus(id, payload as never);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const openCount = (rows: { status: ServiceStatus }[]) => rows.filter((x) => x.status !== 'COMPLETED' && x.status !== 'REJECTED').length;
  const open = openCount(wifi) + openCount(share) + openCount(net) + openCount(vpn);

  const period = (a: string | null, b: string | null) =>
    a || b ? `${a ? fmtDate(a) : '…'} → ${b ? fmtDate(b) : 'open'}` : null;

  return (
    <div className="space-y-5">
      <PageHero
        eyebrow="Service queue"
        title="Access requests."
        highlight="One worklist."
        subtitle={`MIS-FORM-010 / 012 / 024 / 027 — ${open} open right now. Move each request from Pending to In Progress to Done; the MIS block (assigned IP, issued password, approved permission, MAC register) is saved with the status change. Finished tasks leave this queue and are reported on the Reports page.`}
      >
        <Button variant="secondary" onClick={load}>Refresh</Button>
        <a
          href="/reports"
          className="whitespace-nowrap rounded-full border border-[#d2d2d7] px-4 py-2 text-[13px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]"
        >
          Done tasks & reports
        </a>
      </PageHero>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <QueueCard
        title="Wi-Fi access (MIS-FORM-010)"
        subtitle="Wireless onboarding for SEID devices"
        busy={busy}
        onStatus={(id, s, x) => setStatus('wifi', id, s, x)}
        rows={openOnly(wifi).map((w) => ({
          id: w.id, number: w.requestNumber, date: w.requestDate,
          headline: w.deviceName,
          meta: [w.requesterName, w.globalId, w.department, w.branchName, w.requesterEmail, w.computerId, w.macAddress ? `MAC ${w.macAddress}` : null, period(w.usePeriodFrom, w.usePeriodTo), w.location, w.misEngineer ? `engineer: ${w.misEngineer}` : null],
          body: w.purpose ?? w.justification,
          status: w.status, osTicketId: w.osTicketId,
          misInputs: [
            { key: 'assignedIp', label: 'Assigned IP (192.168…)', placeholder: '192.168.x.x' },
            { key: 'issuedPassword', label: 'Issued wireless password' },
          ],
          misValues: { assignedIp: w.assignedIp ?? '', issuedPassword: '' },
        }))}
      />
      <QueueCard
        title="Share Folder (MIS-FORM-027)"
        subtitle="Sharing folder permission changes"
        busy={busy}
        onStatus={(id, s, x) => setStatus('share', id, s, x)}
        rows={openOnly(share).map((s) => ({
          id: s.id, number: s.requestNumber, date: s.requestDate,
          headline: s.directoryPath,
          meta: [
            s.bulk ? `bulk · ${s.accessList?.length ?? 0} people` : s.targetName,
            s.accessType.replace('_', ' ').toLowerCase(),
            s.requesterName, s.department, s.branchName, s.requesterEmail,
            s.approvedAccess ? `approved: ${s.approvedAccess.replace('_', ' ').toLowerCase()}` : null,
            s.misEngineer ? `engineer: ${s.misEngineer}` : null,
          ],
          body: s.bulk
            ? s.accessList?.map((r) => `${r.name}${r.globalId ? ` (${r.globalId})` : ''} — ${r.permission}`).join('\n')
            : s.justification,
          status: s.status, osTicketId: s.osTicketId,
          misInputs: [{
            key: 'approvedAccess', label: 'Permission approved',
            options: [['READ_ONLY', 'Read Only'], ['WRITE_ONLY', 'Write Only'], ['FULL_ACCESS', 'Full Access']],
          }],
          misValues: { approvedAccess: s.approvedAccess ?? '' },
        }))}
      />
      <QueueCard
        title="Network connection non-SEID (MIS-FORM-012)"
        subtitle="Guest & vendor devices on the SEID network"
        busy={busy}
        onStatus={(id, s, x) => setStatus('net', id, s, x)}
        rows={openOnly(net).map((n) => ({
          id: n.id, number: n.requestNumber, date: n.requestDate,
          headline: n.venue,
          meta: [
            n.companyName, n.requesterName, n.department, n.requesterEmail,
            [n.needPrinter && 'printer', n.needEmail && 'email', n.needInternet && 'internet'].filter(Boolean).join('+') || null,
            n.qtyUtpCable != null ? `UTP ×${n.qtyUtpCable}` : null,
            n.qtyHub != null ? `HUB ×${n.qtyHub}` : null,
            period(n.usePeriodFrom, n.usePeriodTo),
            n.macAction ? `MAC ${n.macAction.toLowerCase()}` : null,
            n.misEngineer ? `engineer: ${n.misEngineer}` : null,
          ],
          body: [n.purpose, n.guests?.map((g) => `${g.name}${g.macAddress ? ` [${g.macAddress}]` : ''}${g.antivirus ? ' · AV ok' : ' · AV NOT confirmed'}`).join('\n')].filter(Boolean).join('\n'),
          status: n.status, osTicketId: n.osTicketId,
          misInputs: [{
            key: 'macAction', label: 'Internet MAC register',
            options: [['REGISTER', 'Register MAC + IP'], ['DELETE', 'Delete MAC + IP']],
          }],
          misValues: { macAction: n.macAction ?? '' },
        }))}
      />
      <QueueCard
        title="FortiClient VPN (MIS-FORM-024)"
        subtitle="VPN ID creation & activation"
        busy={busy}
        onStatus={(id, s, x) => setStatus('vpn', id, s, x)}
        rows={openOnly(vpn).map((v) => ({
          id: v.id, number: v.requestNumber, date: v.requestDate,
          headline: v.mode === 'CREATE_NEW' ? 'Create new VPN ID' : `Activate ${v.targetGlobalId ?? 'VPN ID'}`,
          meta: [v.requesterName, v.globalId, v.department, v.requesterEmail, period(v.usePeriodFrom, v.usePeriodTo), v.activatedAt ? `activated ${fmtDate(v.activatedAt)}` : null, v.misEngineer ? `engineer: ${v.misEngineer}` : null],
          body: v.purpose,
          status: v.status, osTicketId: v.osTicketId,
          misInputs: [],
          misValues: {},
        }))}
      />
    </div>
  );
}
