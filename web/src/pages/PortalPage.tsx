import { useEffect, useState } from 'react';
import { api, type DmrSubmitResult } from '../api/client';
import {
  Badge,
  Button,
  Check,
  Field,
  PageHero,
  SectionCard,
  Select,
  TextInput,
  UncontrolledInput,
  UncontrolledTextArea,
} from '../components/ui';
import { buildComputerName } from '../lib/naming';
import DeptCodePicker from '../components/DeptCodePicker';
import type { Branch } from '../types';

interface PortalValues {
  filledByName: string;
  requestDate: string;
  userName: string;
  windowLogin: string;
  globalId: string;
  emailPrefix: string;
  branchId: string;
  department: string;
  deviceType: '' | 'PC' | 'NOTEBOOK';
  deptCode: string;
  computerName: string;
  ipAddress: string;
  wirelessGroup: string;
  printers: { ip: string; name: string; pin: string }[];
  problem: string;
  specialRequest: string;
  notifyEmail: string;
}

const initial = (): PortalValues => ({
  filledByName: '',
  requestDate: new Date().toISOString().slice(0, 10),
  userName: '',
  windowLogin: '',
  globalId: '',
  emailPrefix: '',
  branchId: '',
  department: '',
  deviceType: '',
  deptCode: '',
  computerName: '',
  ipAddress: '',
  wirelessGroup: '',
  printers: [
    { ip: '', name: '', pin: '' },
    { ip: '', name: '', pin: '' },
    { ip: '', name: '', pin: '' },
  ],
  problem: '',
  specialRequest: '',
  notifyEmail: '',
});

const EMAIL_DOMAIN = 'seid.sharp-world.com';

/**
 * Public "Filled By User" section of MIS-FORM-006 — no login required.
 * The MIS/engineer sections (hardware completion, network, OS, security,
 * software checklist) are locked behind staff accounts and filled later.
 * On submit the filler receives a confirmation e-mail with the request number.
 */
export default function PortalPage() {
  const [v, setV] = useState<PortalValues>(initial);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<DmrSubmitResult | null>(null);
  const [mailFailed, setMailFailed] = useState(false);
  // key bump remounts the uncontrolled fields so defaults re-apply
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    api.branches().then(setBranches).catch(() => setBranches([]));
  }, []);

  const set = <K extends keyof PortalValues>(key: K, value: PortalValues[K]) => setV((p) => ({ ...p, [key]: value }));

  // SEID-<lc><DEPT><vlan+host>: needs branch location code, dept code and IP
  const branch = branches.find((b) => b.id === v.branchId);
  const suggestedName = buildComputerName(branch?.lc ?? '', v.deptCode, v.ipAddress);

  const generateName = () => {
    if (suggestedName) set('computerName', suggestedName);
  };

  const resetForm = () => {
    setV(initial());
    setFormKey((k) => k + 1);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!v.filledByName || !v.userName || !v.computerName) {
      setError('Nama Pembuat, User name and Computer Name are required.');
      return;
    }
    if (v.deviceType === '') {
      setError('Tick PC or NoteBook.');
      return;
    }
    const email = v.emailPrefix ? `${v.emailPrefix}@${EMAIL_DOMAIN}` : v.notifyEmail || null;
    setBusy(true);
    try {
      const res = await api.createDmr({
        requestType: 'NEW',
        requestDate: new Date(v.requestDate).toISOString(),
        problem: v.problem || null,
        specialRequest: v.specialRequest || null,
        filledByName: v.filledByName,
        requesterEmail: email,
        asset: {
          computerName: v.computerName,
          deviceType: v.deviceType,
          ipAddress: v.ipAddress || null,
          wirelessGroup: v.wirelessGroup || null,
          branchId: v.branchId || null,
          printers: v.printers
            .map((p) => ({ name: p.name.trim() || null, type: null, ip: p.ip.trim() || null, pin: p.pin.trim() || null }))
            .filter((p) => p.name || p.ip),
          user: {
            userName: v.userName,
            globalId: v.globalId || null,
            windowLogin: v.windowLogin || null,
            email,
            department: v.department || null,
            branchId: v.branchId || null,
          },
        },
      });
      setMailFailed(!!res.notification.to && !res.notification.emailed);
      setDone(res);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    const n = done.notification;
    return (
      <div className="mx-auto max-w-xl py-16">
        <div className="apple-card lift p-8 text-center">
          <div className="pop mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#e8f7ec] text-2xl text-[#1b7e3b]">✓</div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#1d1d1f]">DMR submitted.</h1>
          <p className="mt-1 font-mono text-[15px] font-semibold text-[#0071e3]">{done.requestNumber}</p>
          <p className="mt-4 text-[15px] leading-relaxed text-[#6e6e73]">
            Your request is now in the MIS queue. You will be notified by{' '}
            <span className="font-semibold text-[#1d1d1f]">2 e-mails</span>: the helpdesk ticketing mail and the
            DMR Digitalized relay confirmation.
          </p>

          <div className="mt-6 space-y-3 text-left">
            <div className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-[#1d1d1f]">1 · Ticketing e-mail — MIS Helpdesk</p>
                <Badge tone={n.ticketed ? 'green' : 'amber'}>{n.ticketed ? 'ticket created' : 'queued'}</Badge>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#6e6e73]">
                A job ticket was opened automatically at{' '}
                <span className="font-mono font-semibold text-[#1d1d1f]">{n.helpdesk ?? 'helpdesk@sharp.co.id'}</span>{' '}
                carrying request number {done.requestNumber}. The helpdesk team works the ticket from that inbox.
              </p>
            </div>
            <div className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-[#1d1d1f]">2 · DMR Digitalized relay — your inbox</p>
                <Badge tone={n.emailed ? 'green' : n.to ? 'red' : 'slate'}>
                  {n.emailed ? 'sent' : n.to ? 'failed' : 'no address'}
                </Badge>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#6e6e73]">
                {n.to ? (
                  <>A confirmation relay with your submission copy was sent to <span className="font-semibold text-[#1d1d1f]">{n.to}</span>.</>
                ) : (
                  <>No e-mail address was filled in — add an “Email prefix” or confirmation e-mail next time to receive the relay copy.</>
                )}
              </p>
            </div>
          </div>

          {mailFailed && (
            <p className="mt-3 rounded-xl bg-[#fff4e0] px-4 py-2.5 text-[13px] font-medium text-[#b25000]">
              The mail server did not accept the relay notification; your request and the helpdesk ticket were still recorded.
            </p>
          )}
          <dl className="mt-6 space-y-2 text-left text-[14px] text-[#6e6e73]">
            <div className="flex gap-2"><dt className="w-36 text-[#86868b]">Request type</dt><dd className="font-medium text-[#1d1d1f]">{done.requestType}</dd></div>
            <div className="flex gap-2"><dt className="w-36 text-[#86868b]">Status</dt><dd className="font-medium text-[#1d1d1f]">{done.status}</dd></div>
            <div className="flex gap-2"><dt className="w-36 text-[#86868b]">Special request</dt><dd className="font-medium text-[#1d1d1f]">{done.specialRequest || '—'}</dd></div>
          </dl>
          <div className="mt-8 flex justify-center gap-3">
            <Button variant="secondary" onClick={resetForm}>Submit another DMR</Button>
            <a href="/login" className="inline-flex items-center rounded-full px-5 py-2.5 text-[14px] font-medium text-[#0071e3] hover:underline">
              MIS staff login ›
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div key={formKey}>
      <PageHero
        align="center"
        eyebrow="MIS-FORM-006 · Data Maintenance Request"
        title="Filled by you."
        highlight="Finished by MIS."
        subtitle="New installation, repair or replacement of PC, NoteBook and Printer. Submit the user section below — a job ticket opens at the MIS Helpdesk and a confirmation e-mail is sent to whoever fills this form."
      />
      <form onSubmit={submit} className="mx-auto mt-8 max-w-4xl space-y-5 pb-10">

      <SectionCard title="Request" subtitle="Baris atas formulir kertas">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nama Pembuat (filled by)" required>
            <UncontrolledInput onValue={(x) => set('filledByName', x)} />
          </Field>
          <Field label="Date">
            <UncontrolledInput type="date" defaultValue={v.requestDate} onValue={(x) => set('requestDate', x)} />
          </Field>
          <Field label="E-mail for confirmation (optional)">
            <UncontrolledInput type="email" placeholder={`name@${EMAIL_DOMAIN}`} onValue={(x) => set('notifyEmail', x)} />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="User & Branch" subtitle="Identitas pengguna — nantinya disinkronkan dari Active Directory">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="User name" required>
            <UncontrolledInput onValue={(x) => set('userName', x)} />
          </Field>
          <Field label="Window Login">
            <UncontrolledInput onValue={(x) => set('windowLogin', x)} />
          </Field>
          <Field label="Global ID (GAY)">
            <UncontrolledInput onValue={(x) => set('globalId', x)} placeholder="GAY000000" />
          </Field>
          <Field label="Dept / Branch" className="sm:col-span-2">
            <Select value={v.branchId} onChange={(e) => set('branchId', e.target.value)}>
              <option value="">Pilih disini…</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.code ? ` (${b.code})` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Department">
            <UncontrolledInput onValue={(x) => set('department', x)} />
          </Field>
          <Field label="Email prefix" className="sm:col-span-3">
            <div className="flex items-center gap-2">
              <UncontrolledInput placeholder="nama.dep.an" className="max-w-xs" onValue={(x) => set('emailPrefix', x)} />
              <span className="text-sm text-slate-500">@{EMAIL_DOMAIN}</span>
            </div>
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="Computer & Network (user-known parts)">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Computer Name" required className="sm:col-span-2">
            <TextInput value={v.computerName} onChange={(e) => set('computerName', e.target.value.toUpperCase())} placeholder="SEID-81MIS86254" />
          </Field>
          <div className="flex items-end gap-4 pb-2">
            <Check label="PC" checked={v.deviceType === 'PC'} onChange={(c) => set('deviceType', c ? 'PC' : '')} />
            <Check label="NoteBook" checked={v.deviceType === 'NOTEBOOK'} onChange={(c) => set('deviceType', c ? 'NOTEBOOK' : '')} />
          </div>
          <div className="sm:col-span-2">
            <DeptCodePicker id="portal" value={v.deptCode} onChange={(c) => set('deptCode', c)} />
          </div>
          <Field label="IP Address">
            <UncontrolledInput onValue={(x) => set('ipAddress', x)} placeholder="192.168.xx.xx" />
          </Field>
          <Field label="WireLess Group">
            <UncontrolledInput onValue={(x) => set('wirelessGroup', x)} />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-[#f5f5f7] px-4 py-3">
          <Button type="button" variant="secondary" onClick={generateName} disabled={!suggestedName}>
            Generate Computer Name
          </Button>
          {suggestedName ? (
            <span className="font-mono text-[14px] font-semibold text-[#0071e3]">{suggestedName}</span>
          ) : (
            <span className="text-[12px] text-[#86868b]">
              Pilih branch, isi dept code dan IP address untuk membuat nama otomatis.
            </span>
          )}
          <span className="w-full text-[11px] leading-relaxed text-[#86868b] sm:w-auto sm:ml-auto sm:text-right">
            SEID‑&lt;loc code&gt;&lt;dept&gt;&lt;vlan+host&gt; · contoh 192.168.186.254 → 86254
          </span>
        </div>
      </SectionCard>

      <SectionCard title="Printers" subtitle="Sampai tiga printer, seperti formulir kertas">
        <div className="space-y-3">
          {v.printers.map((_, i) => (
            <div key={i} className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-3">
              <Field label={`IP printer ${i + 1}`}>
                <UncontrolledInput
                  placeholder="192.168.00."
                  onValue={(x) => set('printers', v.printers.map((y, j) => (j === i ? { ...y, ip: x } : y)))}
                />
              </Field>
              <Field label="Printer Name/Type">
                <UncontrolledInput onValue={(x) => set('printers', v.printers.map((y, j) => (j === i ? { ...y, name: x } : y)))} />
              </Field>
              <Field label="PIN">
                <UncontrolledInput onValue={(x) => set('printers', v.printers.map((y, j) => (j === i ? { ...y, pin: x } : y)))} />
              </Field>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Problem & Special Request">
        <div className="space-y-4">
          <Field label="Problem">
            <UncontrolledTextArea rows={4} onValue={(x) => set('problem', x)} placeholder="Jelaskan masalah / kebutuhan (repair, replace, new installation…)" />
          </Field>
          <Field label="Special request (applications, access, etc.)">
            <UncontrolledTextArea rows={3} onValue={(x) => set('specialRequest', x)} placeholder="Contoh: install AutoCad 2026, Adobe CC, akses SAP module FI, VPN FortiClient…" />
          </Field>
        </div>
      </SectionCard>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <div className="flex flex-col items-center gap-4 pt-2">
        <Button type="submit" className="px-8 py-3 text-[16px]" disabled={busy}>
          {busy ? 'Submitting…' : 'Submit DMR'}
        </Button>
        <p className="text-[12px] text-[#86868b]">
          Bagian MIS (hardware, network, OS, security, software) diisi oleh engineer setelah login staff.
        </p>
      </div>
      </form>
    </div>
  );
}
