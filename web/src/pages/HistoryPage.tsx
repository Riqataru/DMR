import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import StatusStepper, { Timeline } from '../components/StatusStepper';
import { Badge, Button, Modal, PageHero, Select, TextArea, TextInput, statusTone } from '../components/ui';
import type { DmrRequest, DmrStatus, Paginated } from '../types';

const NEXT_STATUS: Record<DmrStatus, DmrStatus[]> = {
  PENDING: ['IN_PROGRESS', 'REJECTED'],
  IN_PROGRESS: ['COMPLETED', 'REJECTED'],
  COMPLETED: [],
  REJECTED: ['PENDING'],
};

/** History & Progress register: every DMR with its status timeline. */
export default function HistoryPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<Paginated<DmrRequest> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<DmrStatus | ''>('');
  const [open, setOpen] = useState<DmrRequest | null>(null);
  const [nextStatus, setNextStatus] = useState<DmrStatus>('IN_PROGRESS');
  const [result, setResult] = useState('');
  const [engineer, setEngineer] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.dmrList(1, 100));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const items = (data?.items ?? []).filter((d) => !filter || d.status === filter);

  const startProgress = (d: DmrRequest) => {
    setOpen(d);
    setNextStatus(NEXT_STATUS[d.status][0] ?? 'IN_PROGRESS');
    setResult(d.result ?? '');
    setEngineer(d.misEngineer ?? '');
  };

  const saveStatus = async () => {
    if (!open) return;
    setSaving(true);
    setError(null);
    try {
      await api.dmrSetStatus(open.id, {
        status: nextStatus,
        result: result || null,
        misEngineer: engineer || null,
      });
      setOpen(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHero
        eyebrow="Track every request"
        title="DMR History &"
        highlight="Progress."
        subtitle="Status timeline for every submission — from portal intake to MIS completion."
      >
        <Select value={filter} onChange={(e) => setFilter(e.target.value as DmrStatus | '')} className="w-48">
          <option value="">All statuses</option>
          {['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'].map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </Select>
      </PageHero>

      {error && <div className="mt-4 rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <div className="mt-6 space-y-4">
        {loading && <p className="text-[15px] text-[#86868b]">Loading requests…</p>}
        {!loading && items.length === 0 && (
          <div className="apple-card p-12 text-center text-[15px] text-[#86868b]">
            No DMR requests yet. Submissions from the portal appear here.
          </div>
        )}
        {items.map((d) => (
          <div key={d.id} className="apple-card lift p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-[15px] font-semibold text-[#1d1d1f]">{d.requestNumber}</span>
                <Badge tone="blue">{d.requestType}</Badge>
                <Badge tone={statusTone(d.status)}>{d.status.replace('_', ' ')}</Badge>
                <span className="text-[13px] text-[#86868b]">
                  {new Date(d.requestDate).toLocaleDateString()} · {d.filledByName ?? '—'}
                  {d.asset ? ` · ${d.asset.computerName}` : ''}
                </span>
              </div>
              <StatusStepper dmr={d} />
            </div>
            {d.problem && <p className="mt-3 text-[15px] leading-relaxed text-[#6e6e73]">{d.problem}</p>}
            {d.result && (
              <p className="mt-2 rounded-xl bg-[#e8f7ec] px-4 py-2.5 text-[13px] font-medium text-[#1b7e3b]">Result: {d.result}</p>
            )}
            {d.specialRequest && (
              <p className="mt-2 rounded-xl bg-[#fff8e6] px-4 py-2.5 text-[13px] font-medium text-[#8a6100]">
                Special request: {d.specialRequest}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => startProgress(d)} disabled={NEXT_STATUS[d.status].length === 0}>
                {d.status === 'PENDING' ? 'Start work' : d.status === 'IN_PROGRESS' ? 'Update progress' : 'Reopen'}
              </Button>
              {d.asset && (
                <Button variant="ghost" onClick={() => navigate(`/assets/${d.asset!.id}/edit`)}>
                  Open asset completion
                </Button>
              )}
              <span className="ml-auto text-[13px] text-[#86868b]">
                {d.misEngineer ? `Engineer: ${d.misEngineer}` : 'Unassigned'}
              </span>
            </div>
            <div className="mt-4 border-t border-[#f0f0f2] pt-4">
              <Timeline dmr={d} />
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} title={`Progress ${open?.requestNumber ?? ''}`}>
        {open && (
          <div className="space-y-4">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Current</p>
              <Badge tone={statusTone(open.status)}>{open.status.replace('_', ' ')}</Badge>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Move to</span>
              <Select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as DmrStatus)}>
                {NEXT_STATUS[open.status].map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">MIS engineer</span>
              <TextInput value={engineer} onChange={(e) => setEngineer(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Result / notes</span>
              <TextArea rows={3} value={result} onChange={(e) => setResult(e.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(null)}>Cancel</Button>
              <Button onClick={saveStatus} disabled={saving}>{saving ? 'Saving…' : 'Save progress'}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
