import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type AccidentReport } from '../api/client';
import { Badge, Button, Check, Field, PageHero, SectionCard, Select, TextArea, TextInput } from '../components/ui';

// ---------------------------------------------------------------------------
// Accident Report (admin only) = MIS-FORM-28 Incident Report: infrastructure
// incident log with classification (Hardware/Application/Mixed), P1–P4
// severity, resolution narrative, Open → In Progress → Resolved → Closed
// lifecycle, the eight-point incident-management checklist, an evidence
// chronology (Appendix B) and the approved / checked / prepared signature
// block. Downtime is derived from the incident window; every report opens an
// osTicket job ticket on creation.
// ---------------------------------------------------------------------------

const SEV_LABEL: Record<AccidentReport['severity'], string> = {
  CRITICAL: 'Critical (P1)', HIGH: 'High (P2)', MEDIUM: 'Medium (P3)', LOW: 'Low (P4)',
};
const STATE_NEXT: Record<AccidentReport['incidentState'], AccidentReport['incidentState'] | null> = {
  OPEN: 'IN_PROGRESS', IN_PROGRESS: 'RESOLVED', RESOLVED: 'CLOSED', CLOSED: null,
};
const STATE_LABEL: Record<AccidentReport['incidentState'], string> = {
  OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed',
};
const CHECKLIST: [string, string, string][] = [
  ['identifyType', 'Identify type', 'Hardware / application properly classified'],
  ['severity', 'Severity', 'P1–P4 assigned'],
  ['escalation', 'Escalation', 'Routed to correct team'],
  ['containment', 'Containment', 'Immediate mitigation applied'],
  ['resolution', 'Resolution', 'Fix / workaround implemented'],
  ['communication', 'Communication', 'Stakeholders informed'],
  ['documentation', 'Documentation', 'Form & log updated'],
  ['review', 'Review', 'Post-incident lessons captured'],
];

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'ongoing';
const fmtDowntime = (min: number | null) => {
  if (min == null) return '—';
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} m` : `${min} m`;
};
const severityBadge = (s: AccidentReport['severity']) =>
  s === 'CRITICAL' || s === 'HIGH' ? <Badge tone="red">{SEV_LABEL[s]}</Badge>
  : s === 'MEDIUM' ? <Badge tone="amber">{SEV_LABEL[s]}</Badge>
  : <Badge tone="slate">{SEV_LABEL[s]}</Badge>;
const stateBadge = (s: AccidentReport['incidentState']) =>
  s === 'CLOSED' ? <Badge tone="green">{STATE_LABEL[s]}</Badge>
  : s === 'RESOLVED' ? <Badge tone="blue">{STATE_LABEL[s]}</Badge>
  : s === 'IN_PROGRESS' ? <Badge tone="amber">{STATE_LABEL[s]}</Badge>
  : <Badge tone="red">{STATE_LABEL[s]}</Badge>;

export default function AccidentPage() {
  const [start, setStart] = useState(toLocalInput(new Date()));
  const [end, setEnd] = useState('');
  const [system, setSystem] = useState('');
  const [description, setDescription] = useState('');
  const [incidentType, setIncidentType] = useState<AccidentReport['incidentType']>('HARDWARE');
  const [severity, setSeverity] = useState<AccidentReport['severity']>('HIGH');
  const [initialActions, setInitialActions] = useState('');
  const [assignedOwner, setAssignedOwner] = useState('');
  const [resolutionSteps, setResolutionSteps] = useState('');
  const [timeToResolution, setTimeToResolution] = useState('');
  const [lessons, setLessons] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [chronology, setChronology] = useState<{ time: string; note: string }[]>([]);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [sign, setSign] = useState({ approvedBy: '', checkedBy: '', preparedBy: '' });
  const [reports, setReports] = useState<AccidentReport[]>([]);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(() => {
    api.forms.listAccident().then(setReports).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const downtime = useMemo(() => {
    if (!start || !end) return null;
    const ms = new Date(end).getTime() - new Date(start).getTime();
    return ms > 0 ? Math.round(ms / 60000) : null;
  }, [start, end]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!system.trim()) { setError('Affected system is required.'); return; }
    setBusy(true);
    try {
      const res = await api.forms.accident({
        incidentStart: new Date(start).toISOString(),
        incidentEnd: end ? new Date(end).toISOString() : null,
        affectedSystem: system.trim(),
        description: description.trim() || null,
        incidentType,
        severity,
        initialActions: initialActions.trim() || null,
        assignedOwner: assignedOwner.trim() || null,
        resolutionSteps: resolutionSteps.trim() || null,
        timeToResolution: timeToResolution.trim() || null,
        lessonsLearned: lessons.trim() || null,
        rootCause: rootCause.trim() || null,
        chronology: chronology.filter((c) => c.note.trim()),
        checklist: checks,
        approvedBy: sign.approvedBy.trim() || null,
        checkedBy: sign.checkedBy.trim() || null,
        preparedBy: sign.preparedBy.trim() || null,
        downtimeMinutes: downtime,
      });
      setFlash(`${res.reportNumber} logged (${res.incidentId})${res.notification.osticket.created ? ` · osTicket #${res.notification.osticket.ticketId} opened` : ''}.`);
      setSystem(''); setDescription(''); setInitialActions(''); setAssignedOwner(''); setResolutionSteps('');
      setTimeToResolution(''); setLessons(''); setRootCause(''); setChronology([]); setEnd('');
      load();
      setTimeout(() => setFlash(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleCheck = async (r: AccidentReport, key: string) => {
    setBusyId(r.id); setError(null);
    try {
      await api.forms.updateAccident(r.id, { checklist: { ...(r.checklist ?? {}), [key]: !(r.checklist ?? {})[key] } });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const advance = async (r: AccidentReport) => {
    const next = STATE_NEXT[r.incidentState];
    if (!next) return;
    setBusyId(r.id); setError(null);
    try {
      await api.forms.updateAccident(r.id, { incidentState: next });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHero
        eyebrow="MIS-FORM-28 · Accident report"
        title="Log the outage."
        highlight="Keep the history."
        subtitle="Infrastructure incident register (admin only): classification, P1–P4 severity, resolution narrative, evidence chronology and the approved / checked / prepared signature block. Every report opens an osTicket job ticket."
      />

      {flash && <div className="rounded-xl bg-[#e8f7ec] px-4 py-3 text-sm font-medium text-[#1b7a37]">{flash}</div>}
      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <form onSubmit={submit}>
        <SectionCard title="New incident" subtitle="Appendix A — incident input form">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date & time reported / incident start" required>
              <TextInput type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Incident end (blank = ongoing)">
              <TextInput type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
            <Field label="System / application affected" required className="sm:col-span-2">
              <TextInput value={system} onChange={(e) => setSystem(e.target.value)} placeholder="Core switch SW-KWG-01 / SEID network KRW and branches…" />
            </Field>
            <Field label="Incident description" className="sm:col-span-2">
              <TextArea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Network intermittent and stopped…" />
            </Field>
            <Field label="Incident type">
              <Select value={incidentType} onChange={(e) => setIncidentType(e.target.value as AccidentReport['incidentType'])}>
                <option value="HARDWARE">Hardware</option>
                <option value="APPLICATION">Application</option>
                <option value="MIXED">Mixed</option>
              </Select>
            </Field>
            <Field label="Severity level">
              <Select value={severity} onChange={(e) => setSeverity(e.target.value as AccidentReport['severity'])}>
                <option value="CRITICAL">Critical (P1)</option>
                <option value="HIGH">High (P2)</option>
                <option value="MEDIUM">Medium (P3)</option>
                <option value="LOW">Low (P4)</option>
              </Select>
            </Field>
            <Field label="Initial actions taken">
              <TextArea rows={2} value={initialActions} onChange={(e) => setInitialActions(e.target.value)} placeholder="Inform users, visit server room…" />
            </Field>
            <Field label="Assigned owner">
              <TextInput value={assignedOwner} onChange={(e) => setAssignedOwner(e.target.value)} placeholder="MIS Team" />
            </Field>
            <Field label="Resolution steps" className="sm:col-span-2">
              <TextArea rows={3} value={resolutionSteps} onChange={(e) => setResolutionSteps(e.target.value)} placeholder="Checking core switch, identify & fix root cause, monitoring…" />
            </Field>
            <Field label="Time to resolution">
              <TextInput value={timeToResolution} onChange={(e) => setTimeToResolution(e.target.value)} placeholder={downtime != null ? `${fmtDowntime(downtime)} (computed)` : 'e.g. 6 Hours'} />
            </Field>
            <Field label="Total downtime (computed)">
              <div className="rounded-xl bg-[#f5f5f7] px-4 py-2.5 text-[14px] font-semibold text-[#1d1d1f]">{fmtDowntime(downtime)}</div>
            </Field>
            <Field label="Root cause" className="sm:col-span-2">
              <TextArea rows={2} value={rootCause} onChange={(e) => setRootCause(e.target.value)} placeholder="Unmanaged hub on factory floor causing broadcast storm…" />
            </Field>
            <Field label="Lessons learned / preventive action" className="sm:col-span-2">
              <TextArea rows={2} value={lessons} onChange={(e) => setLessons(e.target.value)} placeholder="Lockdown access to production site (allowlist), block traffic VLAN…" />
            </Field>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-[12px] font-medium text-[#6e6e73]">Checklist — incident management</p>
              <div className="space-y-1.5">
                {CHECKLIST.map(([key, label, detail]) => (
                  <Check
                    key={key}
                    label={`${label} — ${detail}`}
                    checked={!!checks[key]}
                    onChange={(c) => setChecks((s) => ({ ...s, [key]: c }))}
                  />
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#86868b]">
                Tick what already holds at logging time; the register below keeps the checklist clickable per incident.
              </p>
            </div>
            <div>
              <p className="mb-2 text-[12px] font-medium text-[#6e6e73]">Appendix B — evidence chronology</p>
              <div className="space-y-2">
                {chronology.map((c, i) => (
                  <div key={i} className="grid grid-cols-[110px_1fr_auto] gap-2">
                    <TextInput value={c.time} placeholder="10:45" onChange={(e) => setChronology((x) => x.map((y, j) => (j === i ? { ...y, time: e.target.value } : y)))} />
                    <TextInput value={c.note} placeholder="Tracing core switch interfaces…" onChange={(e) => setChronology((x) => x.map((y, j) => (j === i ? { ...y, note: e.target.value } : y)))} />
                    <button type="button" onClick={() => setChronology((x) => x.filter((_, j) => j !== i))} className="rounded-full bg-[#f5f5f7] px-3 text-[13px] text-[#6e6e73] transition hover:bg-[#ffeceb] hover:text-[#c62828]">✕</button>
                  </div>
                ))}
                <Button type="button" variant="secondary" onClick={() => setChronology((x) => [...x, { time: '', note: '' }])}>Add timeline row</Button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field label="Approved by"><TextInput value={sign.approvedBy} onChange={(e) => setSign((s) => ({ ...s, approvedBy: e.target.value }))} placeholder="Div. Head" /></Field>
                <Field label="Checked by"><TextInput value={sign.checkedBy} onChange={(e) => setSign((s) => ({ ...s, checkedBy: e.target.value }))} placeholder="Dept. Head" /></Field>
                <Field label="Prepared by"><TextInput value={sign.preparedBy} onChange={(e) => setSign((s) => ({ ...s, preparedBy: e.target.value }))} placeholder="Staff Infra" /></Field>
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <Button type="submit" disabled={busy}>{busy ? 'Logging…' : 'Log incident'}</Button>
          </div>
        </SectionCard>
      </form>

      <SectionCard title="Incident register" subtitle={`${reports.length} report${reports.length === 1 ? '' : 's'} on record · every state change, checklist tick and edit is logged with actor + time (Audit trail)`}>
        {reports.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-[#86868b]">No incidents logged yet.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div key={r.id} className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{r.reportNumber}</span>
                  <span className="font-mono text-[11px] text-[#86868b]">{r.incidentId ?? ''}</span>
                  <span className="text-[14px] font-medium text-[#1d1d1f]">{r.affectedSystem}</span>
                  {severityBadge(r.severity)}
                  {stateBadge(r.incidentState)}
                  <span className="rounded-full bg-[#1d1d1f] px-2.5 py-1 text-[11px] font-semibold text-white">downtime {fmtDowntime(r.downtimeMinutes)}</span>
                  {r.osTicketId && <Badge tone="slate">osTicket #{r.osTicketId}</Badge>}
                </div>
                <p className="mt-1.5 text-[12px] text-[#6e6e73]">
                  {fmt(r.incidentStart)} → {fmt(r.incidentEnd)} · {r.incidentType.toLowerCase()} · owner {r.assignedOwner ?? '—'} · reported by {r.reportedBy ?? '—'}
                </p>
                {r.description && <p className="mt-2 text-[13px] leading-relaxed text-[#48484a]">{r.description}</p>}
                {(r.resolutionSteps || r.rootCause || r.lessonsLearned) && (
                  <dl className="mt-2 space-y-1 text-[13px] leading-relaxed text-[#48484a]">
                    {r.resolutionSteps && <div><dt className="inline font-semibold">Resolution: </dt><dd className="inline">{r.resolutionSteps}</dd></div>}
                    {r.rootCause && <div><dt className="inline font-semibold">Root cause: </dt><dd className="inline">{r.rootCause}</dd></div>}
                    {r.lessonsLearned && <div><dt className="inline font-semibold">Lessons: </dt><dd className="inline">{r.lessonsLearned}</dd></div>}
                  </dl>
                )}
                {r.chronology && r.chronology.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[12px] font-medium text-[#0071e3]">Evidence chronology ({r.chronology.length})</summary>
                    <ul className="mt-1 space-y-0.5 pl-4 text-[12px] text-[#6e6e73]">
                      {r.chronology.map((c, i) => <li key={i}><span className="font-mono font-semibold text-[#1d1d1f]">{c.time}</span> — {c.note}</li>)}
                    </ul>
                  </details>
                )}
                {r.history && r.history.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[12px] font-medium text-[#0071e3]">Audit trail ({r.history.length})</summary>
                    <ul className="mt-1 space-y-1 pl-1 text-[12px] text-[#48484a]">
                      {r.history.map((h, i) => (
                        <li key={i} className="flex flex-wrap items-baseline gap-x-3">
                          <span className="w-40 shrink-0 font-mono text-[11px] text-[#86868b]">
                            {new Date(h.at).toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span className="w-24 shrink-0 font-medium text-[#1d1d1f]">{h.by}</span>
                          <span>{h.action}</span>
                          {h.detail && <span className="text-[#86868b]">— {h.detail}</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CHECKLIST.map(([key, label]) => {
                    const on = !!r.checklist?.[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        title={on ? 'Tick off this objective' : 'Mark this objective done'}
                        disabled={busyId === r.id}
                        onClick={() => toggleCheck(r, key)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          on ? 'border-[#1b7a37]/40 bg-[#e8f7ec] text-[#1b7a37]' : 'border-[#e4e4e7] bg-white text-[#86868b] hover:border-[#0071e3]/50 hover:text-[#0071e3]'
                        }`}
                      >
                        {on ? '✓ ' : ''}{label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#86868b]">
                  <span>Approved: {r.approvedBy ?? '—'}</span>·<span>Checked: {r.checkedBy ?? '—'}</span>·<span>Prepared: {r.preparedBy ?? '—'}</span>
                  {STATE_NEXT[r.incidentState] && (
                    <Button variant="secondary" className="!px-3 !py-1 !text-[11px]" disabled={busyId === r.id} onClick={() => advance(r)}>
                      → {STATE_LABEL[STATE_NEXT[r.incidentState]!]}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
