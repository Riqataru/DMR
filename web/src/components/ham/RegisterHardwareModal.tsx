import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import type { Branch, DeviceType } from '../../types';
import { Button, Field, Modal, Select, TextArea, TextInput } from '../ui';
import { CATEGORIES } from '../../lib/ham';
import { CategoryIcon } from './charts';

/**
 * Receive new hardware into the register (goods receipt). The computer /
 * display name is the asset's identity; it lands IN_STOCK and opens its
 * profile afterwards.
 */
export default function RegisterHardwareModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blankForm = {
    deviceType: 'MONITOR' as DeviceType,
    computerName: '',
    manufacturer: '',
    model: '',
    serialNumber: '',
    branchId: '',
    location: '',
    notes: '',
  };
  const [f, setF] = useState(blankForm);

  useEffect(() => {
    if (!open) return;
    setF(blankForm);
    setError(null);
    setBusy(false);
    api.branches().then(setBranches).catch(() => setBranches([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));
  const s = (v: string) => (v.trim() === '' ? null : v.trim());
  const isComputer = ['PC', 'NOTEBOOK', 'SERVER'].includes(f.deviceType);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.computerName.trim()) {
      setError(isComputer ? 'Computer name is required' : 'Display name is required');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const asset = await api.ham.register({
        deviceType: f.deviceType,
        computerName: s(f.computerName),
        manufacturer: s(f.manufacturer),
        model: s(f.model),
        serialNumber: s(f.serialNumber),
        branchId: f.branchId || null,
        location: s(f.location),
        notes: s(f.notes),
      });
      onClose();
      navigate(`/assets/${asset.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Register hardware" wide>
      <form onSubmit={submit} className="space-y-5">
        <div>
          <p className="mb-2 text-[12px] font-medium text-[#6e6e73]">Category</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setF((p) => ({ ...p, deviceType: c.value }))}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[12px] font-medium transition-all duration-300 ${
                  f.deviceType === c.value
                    ? 'border-[#0071e3] bg-[#0071e3]/5 text-[#0071e3] shadow-[0_0_0_3px_rgba(0,113,227,0.12)]'
                    : 'border-[#e8e8ed] text-[#1d1d1f] hover:-translate-y-0.5 hover:border-[#0071e3]/40'
                }`}
              >
                <CategoryIcon type={c.value} size={32} />
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Manufacturer"><TextInput value={f.manufacturer} onChange={set('manufacturer')} placeholder="Lenovo, Dell, APC…" /></Field>
          <Field label="Model"><TextInput value={f.model} onChange={set('model')} /></Field>
          <Field label="Serial number"><TextInput value={f.serialNumber} onChange={set('serialNumber')} /></Field>
          <Field label={isComputer ? 'Computer name' : 'Display name'} required>
            <TextInput value={f.computerName} onChange={set('computerName')} placeholder={isComputer ? 'SEID-81MIS86254' : 'e.g. Monitor — Finance Lt.2'} />
          </Field>
          <Field label="Branch">
            <Select value={f.branchId} onChange={set('branchId')}>
              <option value="">—</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Room / location" className="sm:col-span-3"><TextInput value={f.location} onChange={set('location')} placeholder="e.g. MIS store room, shelf B" /></Field>
        </div>

        <p className="rounded-xl bg-[#f5f5f7] px-4 py-3 text-[12px] leading-relaxed text-[#6e6e73]">
          Purchase data (supplier, PO, invoice, cost, warranty) lives in the{' '}
          <span className="font-semibold text-[#1d1d1f]">Procurement register</span>. If a goods receipt with this
          serial number exists, it links automatically and its values appear on the asset profile.
        </p>
        <Field label="Notes"><TextArea rows={2} value={f.notes} onChange={set('notes')} /></Field>

        {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-[13px] font-medium text-[#c62828]">{error}</div>}
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] text-[#86868b]">Lands in stock. Check it out to a user from its profile.</p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Registering…' : 'Register'}</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
