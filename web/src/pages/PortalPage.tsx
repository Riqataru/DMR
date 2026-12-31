import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  api, type DmrSubmitResult, type ForticlientRequest, type NetworkConnectionRequest,
  type OsTicketNote, type ShareFolderRequest, type WifiRequest,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import DeptCodePicker from '../components/DeptCodePicker';
import DeptSelect from '../components/DeptSelect';
import {
  Badge, Button, Check, Field, PageHero, SectionCard, Select, TextArea, TextInput,
} from '../components/ui';
import { cachedDeptRef, loadDeptRef } from '../lib/deptRef';
import { buildComputerName, ipSuffix } from '../lib/naming';
import type { Branch, DeptCodeReference } from '../types';

// ---------------------------------------------------------------------------
// Public request portal — three digital IT forms behind one segmented switch:
// DMR (MIS-FORM-006, four animated steps), Wi-Fi access and Share Folder
// access. Signed-in USER accounts file under their own name and follow the
// result in "My requests"; every submission also opens an osTicket job ticket.
// All fields are controlled so switching steps or tabs never loses input.
// ---------------------------------------------------------------------------

interface PortalValues {
  filledByName: string;
  requestDate: string;
  userName: string;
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
  software: Record<string, boolean>;
  problem: string;
  specialRequest: string;
  notifyEmail: string;
}

const initial = (): PortalValues => ({
  filledByName: '',
  requestDate: new Date().toISOString().slice(0, 10),
  userName: '',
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
  software: {},
  problem: '',
  specialRequest: '',
  notifyEmail: '',
});

const SOFTWARE_OPTIONS: [string, string][] = [
  ['pdfReader', 'PDF reader'], ['sevenZip', '7-Zip'], ['sapLogon', 'SAP Logon'], ['autoCad', 'AutoCad'],
  ['adobeCreativeCloud', 'Adobe Creative Cloud'], ['corelDraw', 'CorelDraw'], ['fortiClientVpn', 'FortiClient VPN'],
  ['microsoftExchange', 'Microsoft Exchange'],
];

const STEPS = ['User info', 'Network', 'Hardware', 'Software & request'];
const EMAIL_DOMAIN = 'seid.sharp-world.com';

type Submitted =
  | { kind: 'dmr'; res: DmrSubmitResult; mailFailed: boolean }
  | { kind: 'wifi'; res: WifiRequest & { notification: { osticket: OsTicketNote } } }
  | { kind: 'share'; res: ShareFolderRequest & { notification: { osticket: OsTicketNote } } }
  | { kind: 'net'; res: NetworkConnectionRequest & { notification: { osticket: OsTicketNote } } }
  | { kind: 'vpn'; res: ForticlientRequest & { notification: { osticket: OsTicketNote } } };


export default function PortalPage() {
  const { account, isUser } = useAuth();
  const [tab, setTab] = useState<'dmr' | 'wifi' | 'share' | 'net' | 'vpn'>('dmr');
  const [v, setV] = useState<PortalValues>(initial);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Submitted | null>(null);
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [formKey, setFormKey] = useState(0);

  // MIS-FORM-010 Wi-Fi
  const [wifi, setWifi] = useState({
    deviceName: '', computerModel: '', computerId: '', macAddress: '', location: '',
    usePeriodFrom: '', usePeriodTo: '', purpose: '',
  });
  // MIS-FORM-027 Sharing Folder Permission
  const [share, setShare] = useState({
    directoryPath: '', folderName: '', accessType: 'READ_ONLY' as 'READ_ONLY' | 'WRITE_ONLY' | 'FULL_ACCESS',
    bulk: false,
    accessList: [{ division: '', name: '', globalId: '', permission: 'RO' as 'FA' | 'RO' | 'WO' }],
    targetName: '', targetDept: '', targetGlobalId: '',
    justification: '',
  });
  // MIS-FORM-012 Network connection for non-SEID users
  const [net, setNet] = useState({
    companyName: '', venue: '', usePeriodFrom: '', usePeriodTo: '',
    needPrinter: false, needEmail: false, needInternet: false,
    qtyUtpCable: '', qtyHub: '', purpose: '',
    guests: [{ name: '', employeeNo: '', macAddress: '', antivirus: true }],
  });
  // MIS-FORM-024 FortiClient usage
  const [vpn, setVpn] = useState({
    mode: 'CREATE_NEW' as 'CREATE_NEW' | 'ACTIVATE', targetGlobalId: '',
    usePeriodFrom: '', usePeriodTo: '', purpose: '',
  });

  useEffect(() => {
    api.branches().then(setBranches).catch(() => setBranches([]));
  }, []);

  const set = <K extends keyof PortalValues>(key: K, value: PortalValues[K]) => setV((p) => ({ ...p, [key]: value }));

  const branch = branches.find((b) => b.id === v.branchId);
  const suggestedName = buildComputerName(branch?.lc ?? '', v.deptCode, v.ipAddress);

  // Computer name is always derived: Site + dept code + IP. It re-generates
  // the moment any input changes (e.g. Department in User info) and the field
  // is read-only in the Hardware step.
  useEffect(() => {
    if (!suggestedName) return;
    setV((p) => (p.computerName === suggestedName ? p : { ...p, computerName: suggestedName }));
  }, [suggestedName]);

  const goto = (i: number) => {
    setDir(i > step ? 1 : -1);
    setStep(i);
    setMaxStep((m) => Math.max(m, i));
    setError(null);
  };

  const validateStep = (i: number): string | null => {
    if (i === 0 && (!v.filledByName.trim() || !v.userName.trim())) return 'Nama Pembuat and User name are required.';
    if (i === 0 && !v.branchId) return 'Site is required — the computer name is generated from its location code.';
    if (i === 1) {
      if (!v.ipAddress.trim()) return 'IP Address is required — the computer name is generated from it.';
      if (!ipSuffix(v.ipAddress)) return 'IP Address must look like 192.168.86.254.';
    }
    if (i === 2) {
      if (!v.computerName.trim()) return 'Computer Name is required — pick a dept code to generate it.';
      if (v.deviceType === '') return 'Tick PC or NoteBook.';
    }
    return null;
  };

  const next = () => {
    const err = validateStep(step);
    if (err) { setError(err); return; }
    goto(Math.min(step + 1, STEPS.length - 1));
  };

  const resetAll = () => {
    setV(initial());
    setWifi({ deviceName: '', computerModel: '', computerId: '', macAddress: '', location: '', usePeriodFrom: '', usePeriodTo: '', purpose: '' });
    setShare({ directoryPath: '', folderName: '', accessType: 'READ_ONLY', bulk: false, accessList: [{ division: '', name: '', globalId: '', permission: 'RO' }], targetName: '', targetDept: '', targetGlobalId: '', justification: '' });
    setNet({ companyName: '', venue: '', usePeriodFrom: '', usePeriodTo: '', needPrinter: false, needEmail: false, needInternet: false, qtyUtpCable: '', qtyHub: '', purpose: '', guests: [{ name: '', employeeNo: '', macAddress: '', antivirus: true }] });
    setVpn({ mode: 'CREATE_NEW', targetGlobalId: '', usePeriodFrom: '', usePeriodTo: '', purpose: '' });
    setTab('dmr');
    setFormKey((k) => k + 1);
    setStep(0); setMaxStep(0); setDir(1);
    setError(null);
    setDone(null);
  };

  const submitDmr = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    for (let i = 0; i < STEPS.length - 1; i++) {
      const err = validateStep(i);
      if (err) { goto(i); setError(err); return; }
    }
    const email = v.emailPrefix.trim() ? `${v.emailPrefix.trim()}@${EMAIL_DOMAIN}` : v.notifyEmail.trim() || null;
    const softwareSel = SOFTWARE_OPTIONS.filter(([k]) => v.software[k]).map(([, label]) => label);
    const special = [v.specialRequest.trim(), softwareSel.length ? `Software requested: ${softwareSel.join(', ')}` : '']
      .filter(Boolean).join('\n');
    setBusy(true);
    try {
      const res = await api.createDmr({
        requestType: 'NEW',
        requestDate: new Date(v.requestDate).toISOString(),
        problem: v.problem.trim() || null,
        specialRequest: special || null,
        filledByName: v.filledByName.trim(),
        requesterEmail: email,
        asset: {
          computerName: v.computerName.trim(),
          deviceType: v.deviceType,
          ipAddress: v.ipAddress.trim() || null,
          wirelessGroup: v.wirelessGroup.trim() || null,
          branchId: v.branchId || null,
          printers: v.printers
            .map((p) => ({ name: p.name.trim() || null, type: null, ip: p.ip.trim() || null, pin: p.pin.trim() || null }))
            .filter((p) => p.name || p.ip),
          user: {
            userName: v.userName.trim(),
            globalId: v.globalId.trim() || null,
            // Windows login is the Global ID (single identity at SEID)
            windowLogin: v.globalId.trim() || null,
            email,
            department: v.department.trim() || null,
            branchId: v.branchId || null,
          },
        },
      });
      setDone({ kind: 'dmr', res, mailFailed: !!res.notification.to && !res.notification.emailed });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const submitWifi = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!wifi.deviceName.trim()) { setError('Device name is required.'); return; }
    setBusy(true);
    try {
      const res = await api.forms.wifi({
        deviceName: wifi.deviceName.trim(),
        computerModel: wifi.computerModel.trim() || null,
        computerId: wifi.computerId.trim() || null,
        macAddress: wifi.macAddress.trim() || null,
        location: wifi.location.trim() || null,
        usePeriodFrom: wifi.usePeriodFrom ? new Date(wifi.usePeriodFrom).toISOString() : null,
        usePeriodTo: wifi.usePeriodTo ? new Date(wifi.usePeriodTo).toISOString() : null,
        purpose: wifi.purpose.trim() || null,
        requesterName: account?.displayName ?? null,
        requesterEmail: account?.email ?? null,
        globalId: isUser ? account?.username ?? null : null,
      });
      setDone({ kind: 'wifi', res });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const submitShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!share.directoryPath.trim()) { setError('Directory path is required.'); return; }
    setBusy(true);
    try {
      const accessList = share.bulk
        ? share.accessList.filter((r) => r.name.trim()).map((r) => ({
            division: r.division.trim() || null,
            name: r.name.trim(),
            globalId: r.globalId.trim() || null,
            permission: r.permission,
          }))
        : null;
      if (share.bulk && (!accessList || accessList.length === 0)) {
        setError('Bulk modification needs at least one named row on the access list.');
        setBusy(false);
        return;
      }
      const res = await api.forms.shareFolder({
        directoryPath: share.directoryPath.trim(),
        folderName: share.folderName.trim() || null,
        accessType: share.accessType,
        bulk: share.bulk,
        accessList,
        targetName: share.bulk ? null : share.targetName.trim() || null,
        targetDept: share.bulk ? null : share.targetDept.trim() || null,
        targetGlobalId: share.bulk ? null : share.targetGlobalId.trim() || null,
        justification: share.justification.trim() || null,
        requesterName: account?.displayName ?? null,
        requesterEmail: account?.email ?? null,
        globalId: isUser ? account?.username ?? null : null,
      });
      setDone({ kind: 'share', res });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const submitNet = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const guests = net.guests.filter((g) => g.name.trim());
    if (!net.venue.trim()) { setError('Venue is required.'); return; }
    if (guests.length === 0) { setError('At least one non-SEID user row is required.'); return; }
    setBusy(true);
    try {
      const res = await api.forms.net({
        venue: net.venue.trim(),
        companyName: net.companyName.trim() || null,
        purpose: net.purpose.trim() || null,
        usePeriodFrom: net.usePeriodFrom ? new Date(net.usePeriodFrom).toISOString() : null,
        usePeriodTo: net.usePeriodTo ? new Date(net.usePeriodTo).toISOString() : null,
        needPrinter: net.needPrinter,
        needEmail: net.needEmail,
        needInternet: net.needInternet,
        qtyUtpCable: net.qtyUtpCable ? Number(net.qtyUtpCable) : null,
        qtyHub: net.qtyHub ? Number(net.qtyHub) : null,
        guests: guests.map((g) => ({
          name: g.name.trim(),
          employeeNo: g.employeeNo.trim() || null,
          macAddress: g.macAddress.trim() || null,
          antivirus: g.antivirus,
        })),
        requesterName: account?.displayName ?? null,
        requesterEmail: account?.email ?? null,
        globalId: isUser ? account?.username ?? null : null,
      });
      setDone({ kind: 'net', res });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const submitVpn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!vpn.purpose.trim()) { setError('Purpose is required for FortiClient access.'); return; }
    if (vpn.mode === 'ACTIVATE' && !vpn.targetGlobalId.trim()) { setError('Enter the Global ID (GAY) of the VPN account to activate.'); return; }
    setBusy(true);
    try {
      const res = await api.forms.vpn({
        mode: vpn.mode,
        targetGlobalId: vpn.targetGlobalId.trim() || null,
        purpose: vpn.purpose.trim() || null,
        usePeriodFrom: vpn.usePeriodFrom ? new Date(vpn.usePeriodFrom).toISOString() : null,
        usePeriodTo: vpn.usePeriodTo ? new Date(vpn.usePeriodTo).toISOString() : null,
        requesterName: account?.displayName ?? null,
        requesterEmail: account?.email ?? null,
        globalId: isUser ? account?.username ?? null : vpn.targetGlobalId.trim() || null,
      });
      setDone({ kind: 'vpn', res });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  // ---------------------------------------------------------------- success --
  if (done) {
    const ost = done.res.notification.osticket;
    const n = done.kind === 'dmr' ? done.res.notification : null;
    return (
      <div className="mx-auto max-w-xl py-16">
        <div className="apple-card lift p-8 text-center">
          <div className="pop mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#e8f7ec] text-2xl text-[#1b7e3b]">✓</div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#1d1d1f]">
            {done.kind === 'dmr' ? 'DMR submitted.'
              : done.kind === 'wifi' ? 'Wi-Fi request filed.'
              : done.kind === 'share' ? 'Share Folder request filed.'
              : done.kind === 'net' ? 'Network request filed.'
              : 'FortiClient request filed.'}
          </h1>
          <p className="mt-1 font-mono text-[15px] font-semibold text-[#0071e3]">{done.res.requestNumber}</p>
          <p className="mt-4 text-[15px] leading-relaxed text-[#6e6e73]">
            Your request is in the MIS queue as <span className="font-semibold text-[#1d1d1f]">Pending</span>.
            {done.kind === 'dmr'
              ? ' You will be notified by 2 e-mails: the helpdesk ticketing mail and the relay confirmation.'
              : ' Follow its progress any time from “My requests”.'}
          </p>

          <div className="mt-6 space-y-3 text-left">
            {ost?.configured && (
              <div className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13px] font-semibold text-[#1d1d1f]">osTicket job ticket</p>
                  <Badge tone={ost.created ? 'green' : 'red'}>{ost.created ? `#${ost.ticketId} opened` : 'push failed'}</Badge>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#6e6e73]">
                  {ost.created
                    ? 'This request was filed as a ticket in the company osTicket helpdesk; the number above references it.'
                    : 'The helpdesk did not accept the ticket push; the request itself is recorded and MIS will file it manually.'}
                </p>
              </div>
            )}
            {n && (
              <>
                <div className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">1 · Ticketing e-mail — MIS Helpdesk</p>
                    <Badge tone={n.ticketed ? 'green' : 'amber'}>{n.ticketed ? 'ticket created' : 'queued'}</Badge>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[#6e6e73]">
                    A job ticket was opened automatically at{' '}
                    <span className="font-mono font-semibold text-[#1d1d1f]">{n.helpdesk ?? 'helpdesk@sharp.co.id'}</span>{' '}
                    carrying request number {done.res.requestNumber}.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">2 · Relay confirmation — your inbox</p>
                    <Badge tone={n.emailed ? 'green' : n.to ? 'red' : 'slate'}>
                      {n.emailed ? 'sent' : n.to ? 'failed' : 'no address'}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[#6e6e73]">
                    {n.to
                      ? <>A confirmation relay with your submission copy was sent to <span className="font-semibold text-[#1d1d1f]">{n.to}</span>.</>
                      : <>No e-mail address was filled in — add an “Email prefix” next time to receive the relay copy.</>}
                  </p>
                </div>
                {done.kind === 'dmr' && (done as { mailFailed?: boolean }).mailFailed && (
                  <p className="rounded-xl bg-[#fff4e0] px-4 py-2.5 text-[13px] font-medium text-[#b25000]">
                    The mail server did not accept the relay notification; your request and the helpdesk ticket were still recorded.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button variant="secondary" onClick={resetAll}>Submit another request</Button>
            {account ? (
              <a href="/my-requests" className="inline-flex items-center rounded-full bg-[#0071e3] px-5 py-2.5 text-[14px] font-medium text-white transition hover:bg-[#0077ed]">
                My requests ›
              </a>
            ) : (
              <a href="/login" className="inline-flex items-center rounded-full px-5 py-2.5 text-[14px] font-medium text-[#0071e3] hover:underline">
                MIS staff login ›
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------ form --
  return (
    <div key={formKey}>
      <PageHero
        align="center"
        eyebrow="MIS INFRA FORM · IT service requests"
        title="Pick a form."
        highlight="File it in minutes."
        subtitle="DMR (MIS-FORM-006), Wi-Fi access and Share Folder access — every submission opens an osTicket job ticket and lands in the MIS queue as Pending."
      />

      {/* Segmented form switch */}
      <div className="mx-auto mt-8 flex w-fit rounded-full border border-[#d2d2d7] bg-white p-1">
        {([['dmr', 'DMR'], ['wifi', 'Wi-Fi (010)'], ['share', 'Share Folder (027)'], ['net', 'Network non-SEID (012)'], ['vpn', 'FortiClient (024)']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => { setTab(key); setError(null); }}
            className={`relative rounded-full px-5 py-2 text-[13px] font-medium transition ${tab === key ? 'text-white' : 'text-[#1d1d1f]/70 hover:text-[#1d1d1f]'}`}
          >
            {tab === key && (
              <motion.span layoutId="portal-tab" className="absolute inset-0 rounded-full bg-[#1d1d1f]" transition={{ type: 'spring', bounce: 0.25, duration: 0.5 }} />
            )}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      {isUser && account && (
        <p className="mx-auto mt-3 w-fit rounded-full bg-[#e8f1fd] px-4 py-1.5 text-[12px] font-medium text-[#0058b0]">
          Signed in as {account.displayName} — requests you file here appear under “My requests”.
        </p>
      )}

      {/* Enter-only transitions: swapping steps/tabs never waits on an exit
          animation, so the form stays responsive even if the browser tab is
          backgrounded mid-transition. */}
      <div>
        {tab === 'dmr' && (
          <motion.div key="dmr" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <DmrStepper
              v={v} set={set} branches={branches} suggestedName={suggestedName}
              step={step} dir={dir} maxStep={maxStep} goto={goto} next={next}
              error={error} busy={busy} submit={submitDmr}
            />
          </motion.div>
        )}
        {tab === 'wifi' && (
          <motion.form key="wifi" onSubmit={submitWifi} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto mt-8 max-w-2xl space-y-5 pb-10">
            <SectionCard title="MIS-FORM-010 · Network Wireless" subtitle="Wireless onboarding for a SEID-owned device">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Device name" required>
                  <TextInput value={wifi.deviceName} onChange={(e) => setWifi((w) => ({ ...w, deviceName: e.target.value }))} placeholder="ThinkPad T14 — meeting rooms" />
                </Field>
                <Field label="Computer model">
                  <TextInput value={wifi.computerModel} onChange={(e) => setWifi((w) => ({ ...w, computerModel: e.target.value }))} placeholder="Lenovo ThinkPad T14 Gen 4" />
                </Field>
                <Field label="Computer ID / name">
                  <TextInput value={wifi.computerId} onChange={(e) => setWifi((w) => ({ ...w, computerId: e.target.value.toUpperCase() }))} placeholder="SEID-81MIS86254" />
                </Field>
                <Field label="MAC address">
                  <TextInput value={wifi.macAddress} onChange={(e) => setWifi((w) => ({ ...w, macAddress: e.target.value.toUpperCase() }))} placeholder="A4-BB-6D-…" />
                </Field>
                <Field label="Location">
                  <TextInput value={wifi.location} onChange={(e) => setWifi((w) => ({ ...w, location: e.target.value }))} placeholder="Karawang Office — 2nd floor" />
                </Field>
                <Field label="Use period (from / to)">
                  <div className="flex gap-2">
                    <TextInput type="date" value={wifi.usePeriodFrom} onChange={(e) => setWifi((w) => ({ ...w, usePeriodFrom: e.target.value }))} />
                    <TextInput type="date" value={wifi.usePeriodTo} onChange={(e) => setWifi((w) => ({ ...w, usePeriodTo: e.target.value }))} />
                  </div>
                </Field>
                <Field label="Purpose" className="sm:col-span-2">
                  <TextArea rows={3} value={wifi.purpose} onChange={(e) => setWifi((w) => ({ ...w, purpose: e.target.value }))} placeholder="Why does this device need wireless access?" />
                </Field>
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-[#86868b]">
                MIS fills the bottom of the paper form (assigned 192.168.x IP and the issued password) when the request
                is approved — you will see them on “My requests”.
              </p>
            </SectionCard>
            {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}
            <div className="flex justify-center">
              <Button type="submit" className="px-8 py-3 text-[16px]" disabled={busy}>{busy ? 'Filing…' : 'Submit Wi-Fi request'}</Button>
            </div>
          </motion.form>
        )}
        {tab === 'share' && (
          <motion.form key="share" onSubmit={submitShare} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto mt-8 max-w-2xl space-y-5 pb-10">
            <SectionCard title="MIS-FORM-027 · Sharing Folder Permission" subtitle="Access to a server share — single person or a bulk list">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Sharing folder address" required className="sm:col-span-2">
                  <TextInput value={share.directoryPath} onChange={(e) => setShare((s) => ({ ...s, directoryPath: e.target.value }))} placeholder="\\192.168.180.205\mis$" className="font-mono" />
                </Field>
                <Field label="Folder name">
                  <TextInput value={share.folderName} onChange={(e) => setShare((s) => ({ ...s, folderName: e.target.value }))} placeholder="Projects 2026" />
                </Field>
                <Field label="Permission requested">
                  <Select value={share.accessType} onChange={(e) => setShare((s) => ({ ...s, accessType: e.target.value as typeof s.accessType }))}>
                    <option value="READ_ONLY">Read Only (RO)</option>
                    <option value="WRITE_ONLY">Write Only (WO)</option>
                    <option value="FULL_ACCESS">Full Access (FA)</option>
                  </Select>
                </Field>
                <div className="sm:col-span-2">
                  <Check label="Bulk modification (more than one person)" checked={share.bulk} onChange={(c) => setShare((s) => ({ ...s, bulk: c }))} />
                </div>
              </div>

              {share.bulk ? (
                <div className="mt-4 space-y-2">
                  <p className="text-[12px] font-medium text-[#6e6e73]">Bulk access list (FA = Full Access · RO = Read Only · WO = Write Only)</p>
                  {share.accessList.map((row, i) => (
                    <div key={i} className="grid gap-2 rounded-xl border border-[#e4e4e7] bg-[#fbfbfd] p-3 sm:grid-cols-[1fr_1fr_1fr_120px_auto]">
                      <TextInput value={row.division} placeholder="Division / Dept" onChange={(e) => setShare((s) => ({ ...s, accessList: s.accessList.map((r, j) => (j === i ? { ...r, division: e.target.value } : r)) }))} />
                      <TextInput value={row.name} placeholder="Name" onChange={(e) => setShare((s) => ({ ...s, accessList: s.accessList.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)) }))} />
                      <TextInput value={row.globalId} placeholder="Global ID" onChange={(e) => setShare((s) => ({ ...s, accessList: s.accessList.map((r, j) => (j === i ? { ...r, globalId: e.target.value } : r)) }))} />
                      <Select value={row.permission} onChange={(e) => setShare((s) => ({ ...s, accessList: s.accessList.map((r, j) => (j === i ? { ...r, permission: e.target.value as 'FA' | 'RO' | 'WO' } : r)) }))}>
                        <option value="RO">RO</option>
                        <option value="WO">WO</option>
                        <option value="FA">FA</option>
                      </Select>
                      <button
                        type="button"
                        onClick={() => setShare((s) => ({ ...s, accessList: s.accessList.filter((_, j) => j !== i) }))}
                        className="rounded-full bg-[#f5f5f7] px-3 text-[13px] text-[#6e6e73] transition hover:bg-[#ffeceb] hover:text-[#c62828]"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <Button type="button" variant="secondary" onClick={() => setShare((s) => ({ ...s, accessList: [...s.accessList, { division: '', name: '', globalId: '', permission: 'RO' }] }))}>
                    Add person
                  </Button>
                </div>
              ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <Field label="Person receiving access">
                    <TextInput value={share.targetName} onChange={(e) => setShare((s) => ({ ...s, targetName: e.target.value }))} placeholder="Name" />
                  </Field>
                  <Field label="Dept.">
                    <TextInput value={share.targetDept} onChange={(e) => setShare((s) => ({ ...s, targetDept: e.target.value }))} />
                  </Field>
                  <Field label="Global ID">
                    <TextInput value={share.targetGlobalId} onChange={(e) => setShare((s) => ({ ...s, targetGlobalId: e.target.value }))} placeholder="GAY000000" />
                  </Field>
                </div>
              )}

              <div className="mt-4">
                <Field label="Purpose">
                  <TextArea rows={3} value={share.justification} onChange={(e) => setShare((s) => ({ ...s, justification: e.target.value }))} placeholder="What work needs this folder?" />
                </Field>
              </div>
            </SectionCard>
            {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}
            <div className="flex justify-center">
              <Button type="submit" className="px-8 py-3 text-[16px]" disabled={busy}>{busy ? 'Filing…' : 'Submit Share Folder request'}</Button>
            </div>
          </motion.form>
        )}
        {tab === 'net' && (
          <motion.form key="net" onSubmit={submitNet} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto mt-8 max-w-3xl space-y-5 pb-10">
            <SectionCard title="MIS-FORM-012 · Network Connection (non-SEID)" subtitle="Guest / vendor devices that need SEID network access">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Company name">
                  <TextInput value={net.companyName} onChange={(e) => setNet((n) => ({ ...n, companyName: e.target.value }))} placeholder="Vendor / contractor" />
                </Field>
                <Field label="Venue" required>
                  <TextInput value={net.venue} onChange={(e) => setNet((n) => ({ ...n, venue: e.target.value }))} placeholder="Meeting room 2F / Factory HA" />
                </Field>
                <Field label="Use period (from / to)">
                  <div className="flex gap-2">
                    <TextInput type="date" value={net.usePeriodFrom} onChange={(e) => setNet((n) => ({ ...n, usePeriodFrom: e.target.value }))} />
                    <TextInput type="date" value={net.usePeriodTo} onChange={(e) => setNet((n) => ({ ...n, usePeriodTo: e.target.value }))} />
                  </div>
                </Field>
                <Field label="QTY of UTP cable / HUB">
                  <div className="flex gap-2">
                    <TextInput type="number" min={0} value={net.qtyUtpCable} onChange={(e) => setNet((n) => ({ ...n, qtyUtpCable: e.target.value }))} placeholder="UTP" />
                    <TextInput type="number" min={0} value={net.qtyHub} onChange={(e) => setNet((n) => ({ ...n, qtyHub: e.target.value }))} placeholder="HUB" />
                  </div>
                </Field>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <span className="text-[12px] font-medium text-[#6e6e73]">Needs:</span>
                  <Check label="Printer" checked={net.needPrinter} onChange={(c) => setNet((n) => ({ ...n, needPrinter: c }))} />
                  <Check label="Email" checked={net.needEmail} onChange={(c) => setNet((n) => ({ ...n, needEmail: c }))} />
                  <Check label="Internet" checked={net.needInternet} onChange={(c) => setNet((n) => ({ ...n, needInternet: c }))} />
                </div>
                <Field label="Purpose" className="sm:col-span-2">
                  <TextArea rows={2} value={net.purpose} onChange={(e) => setNet((n) => ({ ...n, purpose: e.target.value }))} placeholder="On-site support, audit, installation…" />
                </Field>
              </div>

              <div className="mt-4 space-y-2">
                <p className="text-[12px] font-medium text-[#6e6e73]">
                  Non-SEID users (max 5) — each confirms up-to-date anti-virus and OS security patches
                </p>
                {net.guests.map((g, i) => (
                  <div key={i} className="grid gap-2 rounded-xl border border-[#e4e4e7] bg-[#fbfbfd] p-3 sm:grid-cols-[1.2fr_1fr_1fr_auto_auto]">
                    <TextInput value={g.name} placeholder="Name" onChange={(e) => setNet((n) => ({ ...n, guests: n.guests.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)) }))} />
                    <TextInput value={g.employeeNo} placeholder="Employee / ID no." onChange={(e) => setNet((n) => ({ ...n, guests: n.guests.map((r, j) => (j === i ? { ...r, employeeNo: e.target.value } : r)) }))} />
                    <TextInput value={g.macAddress} placeholder="MAC address" onChange={(e) => setNet((n) => ({ ...n, guests: n.guests.map((r, j) => (j === i ? { ...r, macAddress: e.target.value.toUpperCase() } : r)) }))} />
                    <Check label="AV + patches ok" checked={g.antivirus} onChange={(c) => setNet((n) => ({ ...n, guests: n.guests.map((r, j) => (j === i ? { ...r, antivirus: c } : r)) }))} />
                    <button
                      type="button"
                      onClick={() => setNet((n) => ({ ...n, guests: n.guests.filter((_, j) => j !== i) }))}
                      className="rounded-full bg-[#f5f5f7] px-3 text-[13px] text-[#6e6e73] transition hover:bg-[#ffeceb] hover:text-[#c62828]"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {net.guests.length < 5 && (
                  <Button type="button" variant="secondary" onClick={() => setNet((n) => ({ ...n, guests: [...n.guests, { name: '', employeeNo: '', macAddress: '', antivirus: true }] }))}>
                    Add user
                  </Button>
                )}
              </div>
            </SectionCard>
            {error && tab === 'net' && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}
            <div className="flex justify-center">
              <Button type="submit" className="px-8 py-3 text-[16px]" disabled={busy}>{busy ? 'Filing…' : 'Submit network request'}</Button>
            </div>
          </motion.form>
        )}
        {tab === 'vpn' && (
          <motion.form key="vpn" onSubmit={submitVpn} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto mt-8 max-w-2xl space-y-5 pb-10">
            <SectionCard title="MIS-FORM-024 · FortiClient usage" subtitle="VPN account creation or activation">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="FortiClient application category" className="sm:col-span-2">
                  <div className="flex flex-wrap gap-3">
                    <Check label="Create new ID" checked={vpn.mode === 'CREATE_NEW'} onChange={(c) => c && setVpn((v2) => ({ ...v2, mode: 'CREATE_NEW' }))} />
                    <Check label="Activate existing ID" checked={vpn.mode === 'ACTIVATE'} onChange={(c) => c && setVpn((v2) => ({ ...v2, mode: 'ACTIVATE' }))} />
                  </div>
                </Field>
                <Field label="Global ID (GAY) of the VPN account" className="sm:col-span-2">
                  <TextInput value={vpn.targetGlobalId} onChange={(e) => setVpn((v2) => ({ ...v2, targetGlobalId: e.target.value.toUpperCase() }))} placeholder="GAY000000" />
                </Field>
                <Field label="Use period (from / to)" className="sm:col-span-2">
                  <div className="flex gap-2">
                    <TextInput type="date" value={vpn.usePeriodFrom} onChange={(e) => setVpn((v2) => ({ ...v2, usePeriodFrom: e.target.value }))} />
                    <TextInput type="date" value={vpn.usePeriodTo} onChange={(e) => setVpn((v2) => ({ ...v2, usePeriodTo: e.target.value }))} />
                  </div>
                </Field>
                <Field label="Purpose" required className="sm:col-span-2">
                  <TextArea rows={3} value={vpn.purpose} onChange={(e) => setVpn((v2) => ({ ...v2, purpose: e.target.value }))} placeholder="Remote support for branch servers, work from home…" />
                </Field>
              </div>
            </SectionCard>
            {error && tab === 'vpn' && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}
            <div className="flex justify-center">
              <Button type="submit" className="px-8 py-3 text-[16px]" disabled={busy}>{busy ? 'Filing…' : 'Submit FortiClient request'}</Button>
            </div>
          </motion.form>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Multi-step DMR: User info → Hardware → Network → Software & request, with a
// numbered stepper and framer-motion slide transitions between the steps.
// ---------------------------------------------------------------------------
function DmrStepper({
  v, set, branches, suggestedName, step, dir, maxStep, goto, next, error, busy, submit,
}: {
  v: PortalValues;
  set: <K extends keyof PortalValues>(key: K, value: PortalValues[K]) => void;
  branches: Branch[];
  suggestedName: string | null;
  step: number;
  dir: number;
  maxStep: number;
  goto: (i: number) => void;
  next: () => void;
  error: string | null;
  busy: boolean;
  submit: (e: React.FormEvent) => Promise<void>;
}) {
  const printer = (i: number, key: 'ip' | 'name' | 'pin', value: string) =>
    set('printers', v.printers.map((y, j) => (j === i ? { ...y, [key]: value } : y)));

  return (
    <form onSubmit={submit} className="mx-auto mt-8 max-w-4xl space-y-5 pb-10">
      {/* Stepper header */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {STEPS.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={i > maxStep}
            onClick={() => goto(i)}
            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-[12px] font-medium transition ${
              i === step
                ? 'border-[#0071e3] bg-[#0071e3] text-white'
                : i <= maxStep
                  ? 'border-[#d2d2d7] bg-white text-[#1d1d1f] hover:border-[#0071e3]/60 hover:text-[#0071e3]'
                  : 'border-[#e4e4e7] bg-[#f5f5f7] text-[#86868b]'
            }`}
          >
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${i === step ? 'bg-white/25' : i < step ? 'bg-[#e8f7ec] text-[#1b7a37]' : 'bg-black/5'}`}>
              {i < step ? '✓' : i + 1}
            </span>
            {label}
          </button>
        ))}
      </div>

      <motion.div
        key={step}
        initial={{ opacity: 0, x: dir * 48 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
          {step === 0 && (
            <SectionCard title="User info" subtitle="Identitas pengguna — nantinya disinkronkan dari Active Directory">
              <div className="space-y-6">
                <div>
                  <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#86868b]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0071e3]" />
                    Filled by — who submits this request
                  </p>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Nama Pembuat (filled by)" required>
                      <TextInput value={v.filledByName} onChange={(e) => set('filledByName', e.target.value)} placeholder="Nama yang mengisi formulir" />
                    </Field>
                    <Field label="Date">
                      <TextInput type="date" value={v.requestDate} onChange={(e) => set('requestDate', e.target.value)} />
                    </Field>
                    <Field label="E-mail for confirmation (optional)">
                      <TextInput type="email" value={v.notifyEmail} onChange={(e) => set('notifyEmail', e.target.value)} placeholder={`name@${EMAIL_DOMAIN}`} />
                    </Field>
                  </div>
                </div>

                <div className="border-t border-[#e4e4e7] pt-6">
                  <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#86868b]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#34c759]" />
                    Target user — the unit being set up
                  </p>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="User name" required>
                      <TextInput value={v.userName} onChange={(e) => set('userName', e.target.value)} placeholder="Nama pengguna unit" />
                    </Field>
                    <Field label="Global ID (GAY) / Windows login">
                      <TextInput value={v.globalId} onChange={(e) => set('globalId', e.target.value)} placeholder="GAY000000" />
                    </Field>
                    <Field label="Site" className="sm:col-span-2">
                      <Select value={v.branchId} onChange={(e) => set('branchId', e.target.value)}>
                        <option value="">Pilih site…</option>
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}{b.code ? ` (${b.code})` : ''}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Department">
                      <DeptSelect
                        value={v.department}
                        onChange={(d) => {
                          set('department', d);
                          // Mirror the dept's primary code right away so the
                          // Hardware step and its computer name regenerate
                          // immediately (both are read-only there).
                          if (!d) return set('deptCode', '');
                          const apply = (r: DeptCodeReference) => set('deptCode', r.primary[d] ?? '');
                          const cached = cachedDeptRef();
                          if (cached) apply(cached);
                          else loadDeptRef().then(apply).catch(() => {});
                        }}
                      />
                    </Field>
                    <Field label="Email prefix" className="sm:col-span-3">
                      <div className="flex items-center gap-2">
                        <TextInput value={v.emailPrefix} onChange={(e) => set('emailPrefix', e.target.value)} placeholder="nama.dep.an" className="max-w-xs" />
                        <span className="text-sm text-slate-500">@{EMAIL_DOMAIN}</span>
                      </div>
                    </Field>
                  </div>
                </div>
              </div>
            </SectionCard>
          )}

          {step === 1 && (
            <SectionCard title="Network" subtitle="Bagian jaringan yang diketahui pengguna — dasar untuk membuat Computer Name">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="IP Address" required>
                  <TextInput value={v.ipAddress} onChange={(e) => set('ipAddress', e.target.value)} placeholder="192.168.xx.xx" />
                </Field>
                <Field label="WireLess Group">
                  <TextInput value={v.wirelessGroup} onChange={(e) => set('wirelessGroup', e.target.value)} />
                </Field>
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-[#86868b]">
                SEID‑&lt;loc code&gt;&lt;dept&gt;&lt;vlan+host&gt; · contoh 192.168.186.254 → 86254. Subnet, gateway dan DNS
                diisi otomatis oleh MIS dari referensi branch setelah submission.
              </p>
            </SectionCard>
          )}

          {step === 2 && (
            <SectionCard title="Hardware" subtitle="Unit yang dimasukan — department dan computer name terisi otomatis dari User info">
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#e4e4e7] bg-[#fbfbfd] px-4 py-4">
                  <DeptCodePicker
                    id="portal"
                    dept={v.department}
                    value={v.deptCode}
                    onChange={(c) => set('deptCode', c)}
                    locked
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Computer Name · otomatis" className="sm:col-span-2">
                    <TextInput value={v.computerName} disabled placeholder="SEID-81MIS86254" />
                  </Field>
                  <div className="flex items-end gap-4 pb-2">
                    <Check label="PC" checked={v.deviceType === 'PC'} onChange={(c) => set('deviceType', c ? 'PC' : '')} />
                    <Check label="NoteBook" checked={v.deviceType === 'NOTEBOOK'} onChange={(c) => set('deviceType', c ? 'NOTEBOOK' : '')} />
                  </div>
                </div>

                <p className="text-[12px] leading-relaxed text-[#86868b]">
                  Dibuat dari Site ({branches.find((b) => b.id === v.branchId)?.lc || '—'}) + kode dept ({v.deptCode || '—'}) +
                  IP ({v.ipAddress || '—'}):{' '}
                  <span className="font-mono text-[13px] font-semibold text-[#0071e3]">{suggestedName ?? 'isi IP di step Network dulu'}</span>
                  {' '}— ubah Department di step User info untuk memperbarui semuanya.
                </p>
              </div>

              <div className="mt-4 space-y-3">
                {v.printers.map((p, i) => (
                  <div key={i} className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-3">
                    <Field label={`IP printer ${i + 1}`}>
                      <TextInput value={p.ip} onChange={(e) => printer(i, 'ip', e.target.value)} placeholder="192.168.00." />
                    </Field>
                    <Field label="Printer Name/Type">
                      <TextInput value={p.name} onChange={(e) => printer(i, 'name', e.target.value)} />
                    </Field>
                    <Field label="PIN">
                      <TextInput value={p.pin} onChange={(e) => printer(i, 'pin', e.target.value)} />
                    </Field>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {step === 3 && (
            <>
              <SectionCard title="Software checklist" subtitle="Aplikasi yang diminta — dicentang oleh pengguna, dipasang oleh MIS">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {SOFTWARE_OPTIONS.map(([key, label]) => (
                    <Check key={key} label={label} checked={!!v.software[key]} onChange={(c) => set('software', { ...v.software, [key]: c })} />
                  ))}
                </div>
              </SectionCard>
              <SectionCard title="Problem & special request">
                <div className="space-y-4">
                  <Field label="Problem">
                    <TextArea rows={4} value={v.problem} onChange={(e) => set('problem', e.target.value)} placeholder="Jelaskan masalah / kebutuhan (repair, replace, new installation…)" />
                  </Field>
                  <Field label="Special request (applications, access, etc.)">
                    <TextArea rows={3} value={v.specialRequest} onChange={(e) => set('specialRequest', e.target.value)} placeholder="Contoh: akses SAP module FI, migrasi data dari HDD lama…" />
                  </Field>
                </div>
              </SectionCard>
            </>
          )}
      </motion.div>

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <div className="flex items-center justify-center gap-3 pt-2">
        {step > 0 && (
          <Button type="button" variant="secondary" onClick={() => goto(step - 1)}>Back</Button>
        )}
        {step < STEPS.length - 1 ? (
          <Button type="button" onClick={next}>Continue</Button>
        ) : (
          <Button type="submit" className="px-8 py-3 text-[16px]" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit DMR'}
          </Button>
        )}
      </div>
      <p className="text-center text-[12px] text-[#86868b]">
        Bagian MIS (hardware completion, OS, security, software install) diisi oleh engineer setelah login staff.
      </p>
    </form>
  );
}
