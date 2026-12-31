import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  HardwareSection,
  NetworkSection,
  PrinterSecuritySection,
  SoftwareSection,
  UserSection,
} from '../components/dmr-form/sections';
import { emptyForm, formFromAsset, type FormValues } from '../components/dmr-form/types';
import { Badge, Button, PageHero, statusTone } from '../components/ui';
import type { Asset, Branch } from '../types';

const nil = (v: string) => (v.trim() === '' ? null : v.trim());

/** Convert form strings/booleans into the API payload (null = not provided). */
function buildAssetPayload(f: FormValues) {
  const a = f.asset;
  const sw = a.software;
  return {
    computerName: a.computerName.trim(),
    deviceType: a.deviceType || null,
    model: nil(a.model),
    cpuVendor: a.cpuVendor || null,
    cpuModel: nil(a.cpuModel),
    ramGb: a.ramGb === '' || a.ramGb == null ? null : Number(a.ramGb),
    serialNumber: nil(a.serialNumber),
    storageC: nil(a.storageC),
    storageD: nil(a.storageD),
    macLan: nil(a.macLan),
    macWireless: nil(a.macWireless),
    ipAddress: nil(a.ipAddress),
    subnetMask: nil(a.subnetMask),
    defaultGateway: nil(a.defaultGateway),
    dnsPrimary: nil(a.dnsPrimary),
    dnsSecondary: nil(a.dnsSecondary),
    proxy: nil(a.proxy),
    wirelessGroup: nil(a.wirelessGroup),
    osFamily: a.osFamily || null,
    osVersion: nil(a.osVersion),
    osArch: a.osArch || null,
    activated: a.activated,
    productKey: nil(a.productKey),
    printers: a.printers
      .map((p) => ({ name: nil(p.name), type: nil(p.type), ip: nil(p.ip), pin: nil(p.pin) }))
      .filter((p) => p.name || p.ip),
    joinAd: a.joinAd,
    createLocalAdminPassword: a.createLocalAdminPassword,
    windowsFirewall: a.windowsFirewall,
    bitlocker: a.bitlocker,
    remoteDesktop: a.remoteDesktop,
    remoteRadmin: a.remoteRadmin,
    remoteItdm: a.remoteItdm,
    remoteVnc: a.remoteVnc,
    remotePin: nil(a.remotePin),
    uninstallUnusedApps: a.uninstallUnusedApps,
    copyDataFromOldHdd: a.copyDataFromOldHdd,
    status: a.status,
    branchId: f.user.branchId || null,
    software: {
      pdfReader: sw.pdfReader,
      printPdf: sw.printPdf,
      sevenZip: sw.sevenZip,
      wsus: sw.wsus,
      symantec: sw.symantec,
      officeVersion: nil(sw.officeVersion),
      officeBit: sw.officeBit || null,
      officeSp: nil(sw.officeSp),
      sapLogon: sw.sapLogon,
      fortiClientVpn: sw.fortiClientVpn,
      teleOffice: sw.teleOffice,
      kb40Patch: sw.kb40Patch,
      autoCad: sw.autoCad,
      max3ds: sw.max3ds,
      adobeCreativeCloud: sw.adobeCreativeCloud,
      corelDraw: sw.corelDraw,
      browserIe: sw.browserIe,
      browserMozilla: sw.browserMozilla,
      browserChrome: sw.browserChrome,
      emailDataLocation: nil(sw.emailDataLocation),
      microsoftExchange: sw.microsoftExchange,
      certLevel: sw.certLevel || null,
      certIe: sw.certIe,
      certMozilla: sw.certMozilla,
      certWireless: sw.certWireless,
    },
    user: {
      globalId: nil(f.user.globalId),
      userName: nil(f.user.userName),
      email: nil(f.user.email),
      // Windows login is the Global ID (single identity at SEID)
      windowLogin: nil(f.user.globalId),
      department: nil(f.user.department),
      branchId: f.user.branchId || null,
    },
  };
}

/**
 * MIS/engineer completion of an asset — locked behind staff login.
 * Shows the portal request (problem, special request) as read-only context.
 */
export default function DmrFormPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { account } = useAuth();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [asset, setAsset] = useState<Asset | null>(null);
  const [tab, setTab] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({ defaultValues: emptyForm() });
  const { watch, setValue, handleSubmit, formState } = form;

  useEffect(() => {
    api.branches().then(setBranches).catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    if (!id) return;
    api
      .asset(id)
      .then((a) => {
        setAsset(a);
        form.reset(formFromAsset(a));
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const branchId = watch('user.branchId');
  useEffect(() => {
    if (!branchId) return;
    const b = branches.find((x) => x.id === branchId);
    if (!b) return;
    // Mirror the paper form's VLOOKUP: branch choice fills network defaults
    if (b.defaultSubnet && !watch('asset.subnetMask')) setValue('asset.subnetMask', b.defaultSubnet);
    if (b.defaultGateway && !watch('asset.defaultGateway')) setValue('asset.defaultGateway', b.defaultGateway);
    if (b.defaultDns && !watch('asset.dnsPrimary')) setValue('asset.dnsPrimary', b.defaultDns);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, branches, setValue]);

  const latestDmr = asset?.dmrRequests?.[0];

  const tabs = useMemo(
    () => [
      { label: '1 · User & Site', node: <UserSection form={form} branches={branches} /> },
      { label: '2 · Hardware', node: <HardwareSection form={form} branches={branches} /> },
      { label: '3 · Network & OS', node: <NetworkSection form={form} branches={branches} /> },
      { label: '4 · Printers & Security', node: <PrinterSecuritySection form={form} branches={branches} /> },
      { label: '5 · Software', node: <SoftwareSection form={form} branches={branches} /> },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [branches, form],
  );

  const onSubmit = handleSubmit(async (values) => {
    if (!id) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.updateAsset(id, buildAssetPayload(values));
      navigate('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSubmitting(false);
    }
  });

  const errors = formState.errors;
  const errorSummary = [
    errors.asset?.computerName ? `Computer name: ${errors.asset.computerName.message}` : null,
    errors.user?.userName ? `User name: ${errors.user.userName.message}` : null,
    errors.user?.email ? `Email: ${errors.user.email.message}` : null,
    errors.asset?.ipAddress ? `IP address: ${errors.asset.ipAddress.message}` : null,
  ].filter(Boolean);

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-5xl space-y-4 pb-8">
      <PageHero
        eyebrow={`MIS completion · signed in as ${account?.displayName ?? ''} (${account?.role ?? ''})`}
        title={asset?.computerName ?? 'Asset'}
        highlight="completion."
        subtitle="Hardware, network, OS, security and software — the engineer half of MIS-FORM-006."
      >
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : 'Save changes'}
        </Button>
      </PageHero>

      {latestDmr && (
        <div className="apple-card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[13px] font-semibold text-[#1d1d1f]">{latestDmr.requestNumber}</span>
            <Badge tone="blue">{latestDmr.requestType}</Badge>
            <Badge tone={statusTone(latestDmr.status)}>{latestDmr.status}</Badge>
            <span className="text-[12px] text-[#86868b]">portal request by {latestDmr.filledByName ?? '—'}</span>
          </div>
          {latestDmr.problem && <p className="mt-3 text-[15px] leading-relaxed text-[#6e6e73]"><span className="font-semibold text-[#1d1d1f]">Problem:</span> {latestDmr.problem}</p>}
          {latestDmr.specialRequest && (
            <p className="mt-2 rounded-xl bg-[#fff8e6] px-4 py-2.5 text-[13px] font-medium text-[#8a6100]">
              Special request: {latestDmr.specialRequest}
            </p>
          )}
        </div>
      )}

      <div className="apple-card flex flex-wrap gap-1 p-1.5">
        {tabs.map((t, i) => (
          <button
            key={t.label}
            type="button"
            onClick={() => setTab(i)}
            className={`rounded-full px-4 py-2 text-[13px] font-medium transition ${
              tab === i ? 'bg-[#1d1d1f] text-white' : 'text-[#6e6e73] hover:bg-[#f5f5f7] hover:text-[#1d1d1f]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(error || errorSummary.length > 0) && (
        <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">
          {error && <p>{error}</p>}
          {errorSummary.map((m) => (
            <p key={m}>{m}</p>
          ))}
        </div>
      )}

      {tabs.map((t, i) => (
        <div key={t.label} className={tab === i ? 'block' : 'hidden'}>
          {t.node}
        </div>
      ))}

      <div className="flex justify-between">
        <Button type="button" variant="secondary" disabled={tab === 0} onClick={() => setTab((t) => t - 1)}>
          ← Previous
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={tab === tabs.length - 1} onClick={() => setTab((t) => t + 1)}>
            Next →
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </div>
    </form>
  );
}
