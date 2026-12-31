import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import type { Asset, AssetRef, Branch, DeviceType, MaintenanceType, User } from '../../types';
import { Button, Check, Field, Modal, Select, TextArea, TextInput } from '../ui';
import { CATEGORIES, MAINTENANCE_TYPES, STATUSES, isoDay, statusMeta } from '../../lib/ham';
import { CategoryIcon } from './charts';
import DeptSelect from '../DeptSelect';

// Lifecycle action dialogs for the Asset 360° page. Each is mounted only while
// open, so form state always starts fresh.

interface ActionProps {
  asset: Asset;
  onClose: () => void;
  onDone: () => void;
}

const CONDITIONS = ['New', 'Good', 'Fair', 'Damaged'];
const DISPOSAL_METHODS = ['Scrapped', 'Recycled (e-waste vendor)', 'Sold', 'Donated', 'Returned to vendor / lessor'];

/** Shared submit / error / busy wrapper. */
function ActionShell({ title, onClose, submitLabel, onSubmit, danger, wide, children, disabled }: {
  title: string;
  onClose: () => void;
  submitLabel: string;
  onSubmit: () => Promise<void>;
  danger?: boolean;
  wide?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={title} wide={wide}>
      <form onSubmit={submit} className="space-y-4">
        {children}
        {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-[13px] font-medium text-[#c62828]">{error}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={busy || disabled}>
            {busy ? 'Saving…' : submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const orNull = (v: string) => (v.trim() === '' ? null : v.trim());

// ------------------------------------------------------------- check out --

export function CheckOutModal({ asset, onClose, onDone }: ActionProps) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<User[]>([]);
  const [picked, setPicked] = useState<User | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [holder, setHolder] = useState({ userName: '', globalId: '', email: '', department: '' });
  const [dueBack, setDueBack] = useState('');
  const [condition, setCondition] = useState('Good');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isNew) return;
    const t = setTimeout(() => {
      api.ham.holders(q).then(setResults).catch(() => setResults([]));
    }, 220);
    return () => clearTimeout(t);
  }, [q, isNew]);

  const submit = async () => {
    await api.ham.checkOut(asset.id, {
      userId: isNew ? null : picked?.id ?? null,
      user: isNew
        ? { userName: orNull(holder.userName), globalId: orNull(holder.globalId), email: orNull(holder.email), department: orNull(holder.department) }
        : null,
      dueBack: dueBack || null,
      condition,
      notes: orNull(notes),
    });
    onDone();
  };

  return (
    <ActionShell
      title={`Check out ${asset.computerName}`}
      onClose={onClose}
      submitLabel="Check out"
      onSubmit={submit}
      disabled={isNew ? !holder.userName.trim() && !holder.globalId.trim() : !picked}
    >
      <div className="flex gap-2">
        <button type="button" onClick={() => setIsNew(false)} className={`seg-tab rounded-full px-3.5 py-1.5 text-[13px] font-medium ${!isNew ? 'bg-[#1d1d1f] text-white' : 'bg-[#f5f5f7] text-[#1d1d1f]'}`}>
          Existing user
        </button>
        <button type="button" onClick={() => setIsNew(true)} className={`seg-tab rounded-full px-3.5 py-1.5 text-[13px] font-medium ${isNew ? 'bg-[#1d1d1f] text-white' : 'bg-[#f5f5f7] text-[#1d1d1f]'}`}>
          New holder
        </button>
      </div>

      {!isNew ? (
        <div>
          <Field label="Find holder (name, Global ID or email)">
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Budi or GAY000123" autoFocus />
          </Field>
          <ul className="mt-2 max-h-56 divide-y divide-[#f0f0f2] overflow-y-auto rounded-xl border border-[#e8e8ed]">
            {results.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => setPicked(u)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[14px] transition ${picked?.id === u.id ? 'bg-[#0071e3]/8 text-[#0071e3]' : 'hover:bg-[#f5f5f7]'}`}
                >
                  <span>
                    <span className="font-medium">{u.userName}</span>
                    <span className="ml-2 font-mono text-[12px] text-[#86868b]">{u.globalId ?? ''}</span>
                  </span>
                  <span className="text-[12px] text-[#86868b]">{[u.department, u.branch?.name].filter(Boolean).join(' · ')}</span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="px-3.5 py-3 text-[13px] text-[#86868b]">No users match — switch to “New holder”.</li>}
          </ul>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="User name" required>
            <TextInput value={holder.userName} onChange={(e) => setHolder({ ...holder, userName: e.target.value })} autoFocus />
          </Field>
          <Field label="Global ID">
            <TextInput value={holder.globalId} onChange={(e) => setHolder({ ...holder, globalId: e.target.value })} placeholder="GAY000…" />
          </Field>
          <Field label="Email">
            <TextInput type="email" value={holder.email} onChange={(e) => setHolder({ ...holder, email: e.target.value })} />
          </Field>
          <Field label="Department">
            <DeptSelect value={holder.department} onChange={(d) => setHolder({ ...holder, department: d })} />
          </Field>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Condition at hand-over">
          <Select value={condition} onChange={(e) => setCondition(e.target.value)}>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Due back (loaners only)">
          <TextInput type="date" value={dueBack} onChange={(e) => setDueBack(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes">
        <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Accessories handed over, charger, bag…" />
      </Field>
    </ActionShell>
  );
}

// -------------------------------------------------------------- check in --

export function CheckInModal({ asset, onClose, onDone }: ActionProps) {
  const [condition, setCondition] = useState('Good');
  const [nextStatus, setNextStatus] = useState<'IN_STOCK' | 'IN_REPAIR' | 'RETIRED'>('IN_STOCK');
  const [notes, setNotes] = useState('');
  return (
    <ActionShell
      title={`Check in from ${asset.user?.userName ?? 'holder'}`}
      onClose={onClose}
      submitLabel="Check in"
      onSubmit={async () => {
        await api.ham.checkIn(asset.id, { condition, nextStatus, notes: orNull(notes) });
        onDone();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Condition on return">
          <Select value={condition} onChange={(e) => setCondition(e.target.value)}>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Then move to">
          <Select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as typeof nextStatus)}>
            <option value="IN_STOCK">In stock (ready to redeploy)</option>
            <option value="IN_REPAIR">In repair</option>
            <option value="RETIRED">Retired</option>
          </Select>
        </Field>
      </div>
      <Field label="Notes">
        <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </ActionShell>
  );
}

// -------------------------------------------------------------- transfer --

export function TransferModal({ asset, onClose, onDone }: ActionProps) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [location, setLocation] = useState(asset.location ?? '');
  const [notes, setNotes] = useState('');
  useEffect(() => {
    api.branches().then(setBranches).catch(() => setBranches([]));
  }, []);
  return (
    <ActionShell
      title="Transfer asset"
      onClose={onClose}
      submitLabel="Transfer"
      disabled={!branchId}
      onSubmit={async () => {
        await api.ham.transfer(asset.id, { branchId, location: orNull(location), notes: orNull(notes) });
        onDone();
      }}
    >
      <p className="text-[14px] text-[#6e6e73]">
        Currently at <span className="font-semibold text-[#1d1d1f]">{asset.branch?.name ?? 'no branch'}</span>
        {asset.location ? ` · ${asset.location}` : ''}
      </p>
      <Field label="Destination branch" required>
        <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          <option value="">Choose…</option>
          {branches.filter((b) => b.id !== asset.branchId).map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Room / location">
        <TextInput value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. 2F MIS Room, Rack A" />
      </Field>
      <Field label="Reason / notes">
        <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </ActionShell>
  );
}

// ---------------------------------------------------------------- status --

export function StatusModal({ asset, onClose, onDone }: ActionProps) {
  const { isAdmin } = useAuth();
  const options = STATUSES.filter((s) => s.value !== asset.status && (isAdmin || !['DISPOSED', 'LOST'].includes(s.value)));
  const [status, setStatus] = useState(options[0]?.value ?? 'IN_STOCK');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState(DISPOSAL_METHODS[0]);
  const terminal = status === 'DISPOSED' || status === 'LOST';
  return (
    <ActionShell
      title="Change lifecycle status"
      onClose={onClose}
      submitLabel={status === 'DISPOSED' ? 'Dispose asset' : status === 'LOST' ? 'Write off' : 'Update status'}
      danger={terminal}
      onSubmit={async () => {
        await api.ham.setStatus(asset.id, { status, reason: orNull(reason), disposalMethod: status === 'DISPOSED' ? method : null });
        onDone();
      }}
    >
      <p className="text-[14px] text-[#6e6e73]">
        Current: <span className="font-semibold" style={{ color: statusMeta(asset.status).color }}>{statusMeta(asset.status).label}</span>
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setStatus(s.value)}
            className={`rounded-xl border px-3 py-2.5 text-left text-[13px] font-medium transition-all duration-300 ${
              status === s.value ? 'border-transparent text-white shadow-md' : 'border-[#d2d2d7] text-[#1d1d1f] hover:border-[#0071e3]/50'
            }`}
            style={status === s.value ? { background: s.color } : undefined}
          >
            {s.label}
          </button>
        ))}
      </div>
      {status === 'DISPOSED' && (
        <Field label="Disposal method">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {DISPOSAL_METHODS.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Reason">
        <TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={terminal ? 'Required for audit: BA number, police report, etc.' : ''} />
      </Field>
      {terminal && (
        <p className="rounded-xl bg-[#fff4e0] px-4 py-3 text-[13px] text-[#b25000]">
          The current holder is released and the asset leaves the in-service register. History is kept for audit.
        </p>
      )}
      {!isAdmin && <p className="text-[12px] text-[#86868b]">Disposal and write-off are reserved for administrators.</p>}
    </ActionShell>
  );
}

// ----------------------------------------------------------- maintenance --

export function MaintenanceModal({ asset, onClose, onDone }: ActionProps) {
  const [f, setF] = useState({
    type: 'REPAIR' as MaintenanceType,
    performedAt: isoDay(new Date().toISOString()),
    description: '',
    vendor: '',
    cost: '',
    performedBy: '',
    downtimeHours: '',
    nextDueAt: '',
    markInRepair: false,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  return (
    <ActionShell
      title="Log maintenance"
      onClose={onClose}
      submitLabel="Save entry"
      disabled={!f.description.trim()}
      wide
      onSubmit={async () => {
        await api.ham.addMaintenance(asset.id, {
          type: f.type,
          performedAt: f.performedAt || null,
          description: f.description.trim(),
          vendor: orNull(f.vendor),
          cost: f.cost === '' ? null : Number(f.cost.replace(/[^\d.]/g, '')),
          performedBy: orNull(f.performedBy),
          downtimeHours: f.downtimeHours === '' ? null : Number(f.downtimeHours),
          nextDueAt: f.nextDueAt || null,
          markInRepair: f.markInRepair,
        });
        onDone();
      }}
    >
      <div className="flex flex-wrap gap-2">
        {MAINTENANCE_TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => set('type', t.value)}
            className={`seg-tab rounded-full px-3.5 py-1.5 text-[13px] font-medium ${f.type === t.value ? 'bg-[#1d1d1f] text-white' : 'bg-[#f5f5f7] text-[#1d1d1f] hover:bg-[#e8e8ed]'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <Field label="What was done" required>
        <TextArea rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="e.g. Replaced keyboard, re-applied thermal paste" autoFocus />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date performed">
          <TextInput type="date" value={f.performedAt} onChange={(e) => set('performedAt', e.target.value)} />
        </Field>
        <Field label="Cost (IDR)">
          <TextInput inputMode="numeric" value={f.cost} onChange={(e) => set('cost', e.target.value)} placeholder="0" />
        </Field>
        <Field label="Downtime (hours)">
          <TextInput inputMode="decimal" value={f.downtimeHours} onChange={(e) => set('downtimeHours', e.target.value)} />
        </Field>
        <Field label="Vendor / service center">
          <TextInput value={f.vendor} onChange={(e) => set('vendor', e.target.value)} />
        </Field>
        <Field label="Performed by">
          <TextInput value={f.performedBy} onChange={(e) => set('performedBy', e.target.value)} placeholder="defaults to you" />
        </Field>
        <Field label="Next service due">
          <TextInput type="date" value={f.nextDueAt} onChange={(e) => set('nextDueAt', e.target.value)} />
        </Field>
      </div>
      {asset.status !== 'IN_REPAIR' && (
        <Check label="Unit is out of service — mark as In repair" checked={f.markInRepair} onChange={(v) => set('markInRepair', v)} />
      )}
    </ActionShell>
  );
}

// ------------------------------------------------------------------ note --

export function NoteModal({ asset, onClose, onDone }: ActionProps) {
  const [note, setNote] = useState('');
  return (
    <ActionShell
      title="Add note"
      onClose={onClose}
      submitLabel="Add to timeline"
      disabled={!note.trim()}
      onSubmit={async () => {
        await api.ham.addNote(asset.id, note.trim());
        onDone();
      }}
    >
      <TextArea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything worth remembering about this unit…" autoFocus />
    </ActionShell>
  );
}

// ------------------------------------------------------ procurement edit --

export function IdentityModal({ asset, onClose, onDone }: ActionProps) {
  const [f, setF] = useState({
    computerName: asset.computerName,
    deviceType: (asset.deviceType ?? '') as DeviceType | '',
    manufacturer: asset.manufacturer ?? '',
    model: asset.model ?? '',
    serialNumber: asset.serialNumber ?? '',
    location: asset.location ?? '',
    costCenter: asset.costCenter ?? '',
    notes: asset.notes ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  return (
    <ActionShell
      title="Asset identity"
      onClose={onClose}
      submitLabel="Save"
      wide
      onSubmit={async () => {
        if (!f.computerName.trim()) throw new Error('Computer name is required');
        await api.updateAsset(asset.id, {
          computerName: f.computerName.trim(),
          deviceType: f.deviceType || null,
          manufacturer: orNull(f.manufacturer),
          model: orNull(f.model),
          serialNumber: orNull(f.serialNumber),
          location: orNull(f.location),
          costCenter: orNull(f.costCenter),
          notes: orNull(f.notes),
        });
        onDone();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Computer / display name" required className="sm:col-span-2">
          <TextInput value={f.computerName} onChange={set('computerName')} placeholder="SEID-81MIS86254" />
        </Field>
        <Field label="Category">
          <Select value={f.deviceType} onChange={set('deviceType')}>
            <option value="">—</option>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
        </Field>
        <Field label="Serial number (links the goods receipt)"><TextInput value={f.serialNumber} onChange={set('serialNumber')} className="font-mono" /></Field>
        <Field label="Manufacturer"><TextInput value={f.manufacturer} onChange={set('manufacturer')} placeholder="Lenovo, Dell, HP…" /></Field>
        <Field label="Model"><TextInput value={f.model} onChange={set('model')} /></Field>
        <Field label="Room / location"><TextInput value={f.location} onChange={set('location')} /></Field>
        <Field label="Cost center"><TextInput value={f.costCenter} onChange={set('costCenter')} /></Field>
      </div>
      <Field label="Notes"><TextArea rows={2} value={f.notes} onChange={set('notes')} /></Field>
      <p className="text-[12px] leading-relaxed text-[#86868b]">
        The serial number re-runs the procurement link: if a goods receipt carries this serial, its supplier, PO,
        invoice, cost and warranty values are copied onto this asset.
      </p>
    </ActionShell>
  );
}

// ------------------------------------------------------ attach component --

export function AttachComponentModal({ asset, onClose, onDone }: ActionProps) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Asset[]>([]);
  const [picked, setPicked] = useState<AssetRef | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      api
        .assets({ search: q || undefined, pageSize: 12 })
        .then((r) => setResults(r.items.filter((a) => a.id !== asset.id && a.parentId !== asset.id)))
        .catch(() => setResults([]));
    }, 220);
    return () => clearTimeout(t);
  }, [q, asset.id]);
  return (
    <ActionShell
      title={`Attach component to ${asset.computerName}`}
      onClose={onClose}
      submitLabel="Attach"
      disabled={!picked}
      onSubmit={async () => {
        if (picked) await api.ham.setParent(picked.id, asset.id);
        onDone();
      }}
    >
      <p className="text-[13px] text-[#6e6e73]">Link monitors, docks, UPS units or peripherals that travel with this asset.</p>
      <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tag, name, model, serial…" autoFocus />
      <ul className="max-h-64 divide-y divide-[#f0f0f2] overflow-y-auto rounded-xl border border-[#e8e8ed]">
        {results.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => setPicked(a)}
              className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[14px] transition ${picked?.id === a.id ? 'bg-[#0071e3]/8' : 'hover:bg-[#f5f5f7]'}`}
            >
              <CategoryIcon type={a.deviceType} size={30} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-medium ${picked?.id === a.id ? 'text-[#0071e3]' : 'text-[#1d1d1f]'}`}>{a.computerName}</span>
                <span className="block truncate text-[12px] text-[#86868b]">
                  {[a.computerName, a.model, a.parent ? `attached to ${a.parent.computerName}` : null].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="px-3.5 py-3 text-[13px] text-[#86868b]">No assets found.</li>}
      </ul>
    </ActionShell>
  );
}
