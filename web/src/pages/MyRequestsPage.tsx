import { useCallback, useEffect, useState } from 'react';
import { api, type MyRequests, type ServiceStatus } from '../api/client';
import { Badge, Button, PageHero, SectionCard } from '../components/ui';
import { useAuth } from '../auth/AuthContext';

// ---------------------------------------------------------------------------
// "My requests" — a signed-in employee follows every form they filed:
// DMR, Wi-Fi and Share Folder requests with the live MIS status
// (Pending → In Progress → Done) and the osTicket number when one was opened.
// ---------------------------------------------------------------------------

export const statusBadge = (s: ServiceStatus | string) =>
  s === 'COMPLETED' ? <Badge tone="green">Done</Badge>
  : s === 'IN_PROGRESS' ? <Badge tone="blue">In progress</Badge>
  : s === 'REJECTED' ? <Badge tone="red">Rejected</Badge>
  : <Badge tone="amber">Pending</Badge>;

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });

export default function MyRequestsPage() {
  const { account } = useAuth();
  const [data, setData] = useState<MyRequests | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.forms.mine().then(setData).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const total = data ? data.dmr.length + data.wifi.length + data.share.length + data.net.length + data.vpn.length : 0;

  return (
    <div className="space-y-5">
      <PageHero
        eyebrow="My requests"
        title="Everything you filed."
        highlight="One status view."
        subtitle={`${account?.displayName ?? 'You'} — DMR, Wi-Fi and Share Folder requests with the live MIS progress and the osTicket job number when one was opened.`}
      >
        <Button variant="secondary" onClick={load}>Refresh</Button>
      </PageHero>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}
      {data && total === 0 && (
        <div className="apple-card p-10 text-center">
          <p className="text-[17px] font-medium text-[#1d1d1f]">No requests yet.</p>
          <p className="mt-2 text-[14px] text-[#6e6e73]">File a DMR, Wi-Fi, Share Folder, network or FortiClient request from the New request page.</p>
          <a href="/portal" className="mt-5 inline-block rounded-full bg-[#0071e3] px-6 py-2.5 text-[14px] font-medium text-white transition hover:bg-[#0077ed]">
            New request
          </a>
        </div>
      )}

      {data && data.dmr.length > 0 && (
        <SectionCard title="DMR requests" subtitle="MIS-FORM-006 submissions">
          <div className="space-y-2">
            {data.dmr.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e4e4e7] px-4 py-3">
                <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{d.requestNumber}</span>
                <span className="text-[13px] text-[#1d1d1f]">{d.asset?.computerName ?? '—'}</span>
                <span className="text-[12px] text-[#86868b]">{fmtDate(d.requestDate)} · {d.requestType}</span>
                <span className="ml-auto flex items-center gap-2">{statusBadge(d.status)}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {data && data.wifi.length > 0 && (
        <SectionCard title="Wi-Fi access" subtitle="MIS-FORM-010">
          <div className="space-y-2">
            {data.wifi.map((w) => (
              <div key={w.id} className="rounded-xl border border-[#e4e4e7] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{w.requestNumber}</span>
                  <span className="text-[13px] text-[#1d1d1f]">{w.deviceName}</span>
                  <span className="text-[12px] text-[#86868b]">{fmtDate(w.requestDate)}</span>
                  {w.osTicketId && <span className="font-mono text-[11px] text-[#86868b]">ticket #{w.osTicketId}</span>}
                  <span className="ml-auto flex items-center gap-2">{statusBadge(w.status)}</span>
                </div>
                {w.status === 'COMPLETED' && w.assignedIp && (
                  <p className="mt-1.5 text-[12px] text-[#1b7a37]">
                    Approved — assigned IP <span className="font-mono font-semibold">{w.assignedIp}</span>
                    {w.issuedPassword ? <> · wireless password handed over in person</> : null}
                  </p>
                )}
                {w.status === 'REJECTED' && w.rejectReason && <p className="mt-1.5 text-[12px] text-[#c62828]">Rejected: {w.rejectReason}</p>}
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {data && data.share.length > 0 && (
        <SectionCard title="Share Folder access" subtitle="MIS-FORM-027">
          <div className="space-y-2">
            {data.share.map((s) => (
              <div key={s.id} className="rounded-xl border border-[#e4e4e7] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{s.requestNumber}</span>
                  <span className="max-w-[40ch] truncate font-mono text-[12px] text-[#1d1d1f]">{s.directoryPath}</span>
                  <Badge tone="slate">{ACCESS_LABEL[s.accessType]}</Badge>
                  {s.bulk && <Badge tone="blue">bulk · {s.accessList?.length ?? 0}</Badge>}
                  <span className="text-[12px] text-[#86868b]">{fmtDate(s.requestDate)}</span>
                  {s.osTicketId && <span className="font-mono text-[11px] text-[#86868b]">ticket #{s.osTicketId}</span>}
                  <span className="ml-auto flex items-center gap-2">{statusBadge(s.status)}</span>
                </div>
                {s.status === 'COMPLETED' && s.approvedAccess && (
                  <p className="mt-1.5 text-[12px] text-[#1b7a37]">Permission granted: <span className="font-semibold">{ACCESS_LABEL[s.approvedAccess]}</span></p>
                )}
                {s.status === 'REJECTED' && s.rejectReason && <p className="mt-1.5 text-[12px] text-[#c62828]">Rejected: {s.rejectReason}</p>}
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {data && data.net.length > 0 && (
        <SectionCard title="Network connection (non-SEID)" subtitle="MIS-FORM-012">
          <div className="space-y-2">
            {data.net.map((n) => (
              <div key={n.id} className="rounded-xl border border-[#e4e4e7] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{n.requestNumber}</span>
                  <span className="text-[13px] text-[#1d1d1f]">{n.venue}</span>
                  <Badge tone="slate">{n.guests?.length ?? 0} guest{(n.guests?.length ?? 0) === 1 ? '' : 's'}</Badge>
                  <span className="text-[12px] text-[#86868b]">{fmtDate(n.requestDate)}</span>
                  {n.osTicketId && <span className="font-mono text-[11px] text-[#86868b]">ticket #{n.osTicketId}</span>}
                  <span className="ml-auto flex items-center gap-2">{statusBadge(n.status)}</span>
                </div>
                {n.status === 'COMPLETED' && n.macAction && (
                  <p className="mt-1.5 text-[12px] text-[#1b7a37]">MAC & IP {n.macAction === 'REGISTER' ? 'registered' : 'removed'} for internet access.</p>
                )}
                {n.status === 'REJECTED' && n.rejectReason && <p className="mt-1.5 text-[12px] text-[#c62828]">Rejected: {n.rejectReason}</p>}
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {data && data.vpn.length > 0 && (
        <SectionCard title="FortiClient VPN" subtitle="MIS-FORM-024">
          <div className="space-y-2">
            {data.vpn.map((v) => (
              <div key={v.id} className="rounded-xl border border-[#e4e4e7] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{v.requestNumber}</span>
                  <span className="text-[13px] text-[#1d1d1f]">{v.mode === 'CREATE_NEW' ? 'Create new VPN ID' : `Activate ${v.targetGlobalId ?? 'ID'}`}</span>
                  <span className="text-[12px] text-[#86868b]">{fmtDate(v.requestDate)}</span>
                  {v.osTicketId && <span className="font-mono text-[11px] text-[#86868b]">ticket #{v.osTicketId}</span>}
                  <span className="ml-auto flex items-center gap-2">{statusBadge(v.status)}</span>
                </div>
                {v.status === 'COMPLETED' && v.activatedAt && (
                  <p className="mt-1.5 text-[12px] text-[#1b7a37]">VPN activated on {fmtDate(v.activatedAt)}.</p>
                )}
                {v.status === 'REJECTED' && v.rejectReason && <p className="mt-1.5 text-[12px] text-[#c62828]">Rejected: {v.rejectReason}</p>}
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

const ACCESS_LABEL: Record<string, string> = { READ_ONLY: 'Read only', WRITE_ONLY: 'Write only', FULL_ACCESS: 'Full access' };
