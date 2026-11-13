import { Button } from './ui';

export default function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  onPage,
  onPageSize,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
  onPageSize: (s: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8e8ed] px-5 py-4 text-[13px] text-[#6e6e73]">
      <span>
        {total} record{total === 1 ? '' : 's'} · page {page} / {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <select
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
          className="rounded-full border border-[#d2d2d7] bg-white px-3 py-1.5 text-[13px]"
        >
          {[10, 20, 50, 100].map((n) => (
            <option key={n} value={n}>{n} / page</option>
          ))}
        </select>
        <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Prev</Button>
        <Button variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next →</Button>
      </div>
    </div>
  );
}
