import type { DmrRequest } from '../types';

const FLOW = ['PENDING', 'IN_PROGRESS', 'COMPLETED'] as const;

/** Visual progress stepper for a DMR request (rejected renders as a red end state). */
export default function StatusStepper({ dmr }: { dmr: DmrRequest }) {
  const rejected = dmr.status === 'REJECTED';
  const activeIndex = rejected ? -1 : FLOW.indexOf(dmr.status as (typeof FLOW)[number]);

  return (
    <div className="flex items-center gap-1.5">
      {FLOW.map((step, i) => {
        const done = !rejected && i < activeIndex;
        const current = !rejected && i === activeIndex;
        return (
          <div key={step} className="flex items-center gap-1.5">
            {i > 0 && <div className={`step-line h-[2px] w-5 rounded-full sm:w-9 ${done || current ? 'bg-[#0071e3]' : 'bg-[#d2d2d7]'}`} />}
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold ${
                rejected
                  ? 'bg-[#ececee] text-[#86868b]'
                  : done
                    ? 'step-dot-done bg-[#0071e3] text-white'
                    : current
                      ? 'bg-white text-[#0071e3] ring-2 ring-[#0071e3]'
                      : 'bg-[#ececee] text-[#86868b]'
              }`}
              title={step}
            >
              {done ? '✓' : i + 1}
            </div>
            <span className={`hidden text-[11px] font-medium sm:inline ${current ? 'text-[#0071e3]' : 'text-[#86868b]'}`}>
              {step.replace('_', ' ')}
            </span>
          </div>
        );
      })}
      {rejected && (
        <span className="ml-2 rounded-full bg-[#ffeceb] px-2.5 py-1 text-[11px] font-semibold text-[#c62828]">REJECTED</span>
      )}
    </div>
  );
}

export function Timeline({ dmr }: { dmr: DmrRequest }) {
  const history = dmr.statusHistory ?? [];
  if (history.length === 0) return <p className="text-[13px] text-[#86868b]">No timeline recorded.</p>;
  return (
    <ol className="space-y-2.5 border-l-2 border-[#e8e8ed] pl-4">
      {history.map((h, i) => (
        <li key={i} className="relative text-[13px] text-[#6e6e73]">
          <span className="timeline-dot absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-[#0071e3]" style={{ animationDelay: `${i * 120}ms` }} />
          <span className="font-semibold text-[#1d1d1f]">{h.status.replace('_', ' ')}</span>
          <span className="ml-2 text-[#86868b]">
            {new Date(h.at).toLocaleString()} · by {h.by}
          </span>
        </li>
      ))}
    </ol>
  );
}
