import type { Asset } from '../types';
import { categoryMeta, makeModel, statusMeta } from '../lib/ham';
import { CategoryIcon } from './ham/charts';
import { Badge, statusTone } from './ui';

export default function AssetTable({
  assets,
  selected,
  canDelete = true,
  onToggle,
  onToggleAll,
  onView,
  onEdit,
  onDelete,
}: {
  assets: Asset[];
  selected: Set<string>;
  canDelete?: boolean;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onView: (a: Asset) => void;
  onEdit: (a: Asset) => void;
  onDelete: (a: Asset) => void;
}) {
  const allSelected = assets.length > 0 && assets.every((a) => selected.has(a.id));
  return (
    <div className="overflow-x-auto">
      <table className="stagger-rows min-w-full divide-y divide-[#e8e8ed] text-[14px]">
        <thead className="text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#86868b]">
          <tr>
            <th className="px-4 py-3.5">
              <input type="checkbox" className="h-4 w-4 accent-[#0071e3]" checked={allSelected} onChange={onToggleAll} />
            </th>
            <th className="px-4 py-3">Asset</th>
            <th className="px-4 py-3">Model</th>
            <th className="px-4 py-3">Holder</th>
            <th className="px-4 py-3">Branch</th>
            <th className="px-4 py-3">IP Address</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0f0f2] bg-white">
          {assets.map((a) => {
            const isComputer = ['PC', 'NOTEBOOK', 'SERVER', null].includes(a.deviceType);
            return (
              <tr key={a.id} className="transition hover:bg-[#f5f5f7]">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#0071e3]"
                    checked={selected.has(a.id)}
                    onChange={() => onToggle(a.id)}
                  />
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => onView(a)} className="flex items-center gap-3 text-left">
                    <CategoryIcon type={a.deviceType} size={32} />
                    <span className="min-w-0">
                      <span className="block font-semibold text-[#1d1d1f] hover:text-[#0071e3]">{a.computerName}</span>
                      <span className="block font-mono text-[11px] text-[#86868b]">
                        {categoryMeta(a.deviceType).label}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="max-w-[200px] truncate px-4 py-3 text-[#1d1d1f]/85" title={a.model ?? ''}>
                  {makeModel(a.manufacturer, a.model) || '—'}
                </td>
                <td className="px-4 py-3">
                  {a.user ? (
                    <>
                      <span className="block">{a.user.userName}</span>
                      <span className="block font-mono text-[11px] text-[#86868b]">{a.user.globalId ?? ''}</span>
                    </>
                  ) : (
                    <span className="text-[#86868b]">—</span>
                  )}
                </td>
                <td className="px-4 py-3">{a.branch?.name ?? a.user?.branch?.name ?? '—'}</td>
                <td className="px-4 py-3 font-mono text-[12px] text-[#6e6e73]">{a.ipAddress ?? '—'}</td>
                <td className="px-4 py-3"><Badge tone={statusTone(a.status)}>{statusMeta(a.status).label}</Badge></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-3">
                    <button onClick={() => onView(a)} className="text-[13px] font-medium text-[#0071e3] hover:underline">Open</button>
                    {isComputer && (
                      <button onClick={() => onEdit(a)} className="text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]">Specs</button>
                    )}
                    {canDelete && (
                      <button onClick={() => onDelete(a)} className="text-[13px] font-medium text-[#ff3b30] hover:underline">Delete</button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
          {assets.length === 0 && (
            <tr>
              <td colSpan={8} className="px-4 py-12 text-center text-[#86868b]">No assets found.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
