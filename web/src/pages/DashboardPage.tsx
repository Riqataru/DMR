import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import AssetTable from '../components/AssetTable';
import RegisterHardwareModal from '../components/ham/RegisterHardwareModal';
import Pagination from '../components/Pagination';
import { Button, Modal, PageHero, Select, TextInput } from '../components/ui';
import { CATEGORIES, STATUSES } from '../lib/ham';
import type { Asset, AssetStatus, DeviceType, Paginated } from '../types';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { isAdmin } = useAuth();
  const [data, setData] = useState<Paginated<Asset> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  // Filters can be pre-set from the HAM overview via ?status=&category=&warranty=&branch=
  const [branch, setBranch] = useState(params.get('branch') ?? '');
  const [status, setStatus] = useState<AssetStatus | ''>((params.get('status') as AssetStatus) ?? '');
  const [category, setCategory] = useState<DeviceType | ''>((params.get('category') as DeviceType) ?? '');
  const [warranty, setWarranty] = useState<'' | 'expiring' | 'expired'>((params.get('warranty') as 'expiring' | 'expired') ?? '');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [branches, setBranches] = useState<{ name: string }[]>([]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toDelete, setToDelete] = useState<Asset | null>(null);

  // Debounce the free-text search so we don't hammer the API per keystroke
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchDebounced(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.assets({
        page,
        pageSize,
        search: searchDebounced || undefined,
        branch: branch || undefined,
        status: (status || undefined) as AssetStatus | undefined,
        category: category || undefined,
        warranty: warranty || undefined,
      });
      setData(res);
      setSelected(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchDebounced, branch, status, category, warranty]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.branches().then(setBranches).catch(() => setBranches([]));
  }, []);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((prev) => {
      const all = data?.items.every((a) => prev.has(a.id));
      return all ? new Set() : new Set(data?.items.map((a) => a.id) ?? []);
    });

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await api.deleteAsset(toDelete.id);
      setToDelete(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const exportSelected = async (all = false) => {
    try {
      await api.downloadCsv(all ? [] : [...selected], `assets-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const downloadTimer = useRef<number | null>(null);
  useEffect(() => () => { if (downloadTimer.current) window.clearTimeout(downloadTimer.current); }, []);

  return (
    <div className="space-y-4">
      <PageHero
        eyebrow="MIS Register"
        title="Asset"
        highlight="Register."
        subtitle="Every PC, notebook, monitor, printer and UPS — from MIS-FORM-006 DMR submissions and hardware receipts."
      >
        <Button onClick={() => setRegisterOpen(true)}>Register hardware</Button>
        <Button variant="secondary" onClick={() => navigate('/ham')}>Hardware overview</Button>
      </PageHero>

      <div className="apple-card mt-6 flex flex-wrap items-center gap-3 p-4">
        <TextInput
          placeholder="Search computer, user, Global ID, IP, serial…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs flex-1"
        />
        <Select value={branch} onChange={(e) => { setBranch(e.target.value); setPage(1); }} className="w-48">
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.name} value={b.name}>{b.name}</option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => { setStatus(e.target.value as AssetStatus | ''); setPage(1); }} className="w-40">
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </Select>
        <Select value={category} onChange={(e) => { setCategory(e.target.value as DeviceType | ''); setPage(1); }} className="w-40">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </Select>
        <Select value={warranty} onChange={(e) => { setWarranty(e.target.value as '' | 'expiring' | 'expired'); setPage(1); }} className="w-44">
          <option value="">Any warranty</option>
          <option value="expiring">Expiring ≤ 90 days</option>
          <option value="expired">Warranty expired</option>
        </Select>
        {loading && <span className="text-[13px] text-[#86868b]">Loading…</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => navigate(`/labels?ids=${[...selected].join(',')}`)} disabled={selected.size === 0}>
            Print labels ({selected.size})
          </Button>
          <Button variant="secondary" onClick={() => exportSelected()} disabled={selected.size === 0}>
            Export selected ({selected.size})
          </Button>
          <Button variant="secondary" onClick={() => exportSelected(true)}>Export all</Button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>
      )}

      <div className="apple-card mt-4 overflow-hidden">
        <AssetTable
          assets={data?.items ?? []}
          selected={selected}
          canDelete={isAdmin}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onView={(a) => navigate(`/assets/${a.id}`)}
          onEdit={(a) => navigate(`/assets/${a.id}/edit`)}
          onDelete={(a) => setToDelete(a)}
        />
        {data && (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            pageSize={data.pageSize}
            onPage={setPage}
            onPageSize={(s) => { setPageSize(s); setPage(1); }}
          />
        )}
      </div>

      <RegisterHardwareModal open={registerOpen} onClose={() => setRegisterOpen(false)} />

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Delete asset">
        <p className="text-[15px] leading-relaxed text-[#6e6e73]">
          Delete <span className="font-semibold text-[#1d1d1f]">{toDelete?.computerName}</span>? Its DMR history is kept but detached. This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setToDelete(null)}>Cancel</Button>
          <Button variant="danger" onClick={confirmDelete}>Delete</Button>
        </div>
      </Modal>
    </div>
  );
}
