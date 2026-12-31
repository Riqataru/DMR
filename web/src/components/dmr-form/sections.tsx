import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { useWatch } from 'react-hook-form';
import type { Branch } from '../../types';
import { buildComputerName } from '../../lib/naming';
import { STATUSES } from '../../lib/ham';
import DeptCodePicker from '../DeptCodePicker';
import DeptSelect from '../DeptSelect';
import { Button, Field, RHFCheck, SectionCard, Select, TextInput } from '../ui';
import type { FormValues } from './types';

type Form = UseFormReturn<FormValues>;
interface Props {
  form: Form;
  branches: Branch[];
}

// ---------------------------------------------------------------------------
// One component per paper-form block. All sections stay mounted (hidden via
// CSS) so react-hook-form keeps every field registered across tab switches.
// ---------------------------------------------------------------------------

export function UserSection({ form, branches }: Props) {
  const { register, control, setValue } = form;
  const department = useWatch({ control, name: 'user.department' }) ?? '';
  return (
    <SectionCard title="User & Site Info" subtitle="AD sync target — Global ID, e-mail, department and site are refreshed from Active Directory later">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="User name" required>
          <TextInput {...register('user.userName', { required: 'User name is required' })} />
        </Field>
        <Field label="Global ID (GAY) / Windows login">
          <TextInput {...register('user.globalId')} placeholder="e.g. GAY000123" />
        </Field>
        <Field label="Email">
          <TextInput type="email" {...register('user.email', { pattern: { value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, message: 'Invalid e-mail' } })} placeholder="name@seid.sharp-world.com" />
        </Field>
        <Field label="Site" className="sm:col-span-2">
          <Select {...register('user.branchId')}>
            <option value="">— select site —</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}{b.code ? ` (${b.code})` : ''}</option>
            ))}
          </Select>
        </Field>
        <Field label="Department">
          <DeptSelect value={department} onChange={(d) => setValue('user.department', d, { shouldDirty: true })} />
        </Field>
      </div>
    </SectionCard>
  );
}

export function HardwareSection({ form, branches }: Props) {
  const { register, watch, setValue } = form;
  const [deptCode, setDeptCode] = useState('MIS');
  const branchId = watch('user.branchId');
  const ipAddress = watch('asset.ipAddress') ?? '';
  const branch = branches.find((b) => b.id === branchId);
  const suggested = buildComputerName(branch?.lc ?? '', deptCode, ipAddress);

  return (
    <SectionCard title="Hardware Specs" subtitle="“Filled by MIS Team” block of the paper form">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Computer name" required>
          <TextInput {...register('asset.computerName', { required: 'Computer name is required' })} placeholder="SEID-81MIS86254" />
        </Field>
        <Field label="Device type">
          <Select {...register('asset.deviceType')}>
            <option value="">—</option>
            <option value="PC">PC</option>
            <option value="NOTEBOOK">NoteBook</option>
            <option value="SERVER">Server</option>
          </Select>
        </Field>
        <Field label="Model">
          <TextInput {...register('asset.model')} />
        </Field>
        <Field label="Serial number">
          <TextInput {...register('asset.serialNumber')} />
        </Field>
        <Field label="CPU vendor">
          <Select {...register('asset.cpuVendor')}>
            <option value="">—</option>
            <option value="INTEL">Intel</option>
            <option value="AMD">AMD</option>
            <option value="OTHER">Other</option>
          </Select>
        </Field>
        <Field label="CPU model">
          <TextInput {...register('asset.cpuModel')} />
        </Field>
        <Field label="RAM (GB)">
          <TextInput type="number" min={0} {...register('asset.ramGb')} />
        </Field>
        <Field label="Partition C:">
          <TextInput {...register('asset.storageC')} placeholder="256 GB" />
        </Field>
        <Field label="Partition D:">
          <TextInput {...register('asset.storageD')} placeholder="512 GB" />
        </Field>
        <Field label="Asset status">
          <Select {...register('asset.status')}>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="MAC address — Ethernet/LAN">
          <TextInput {...register('asset.macLan')} placeholder="00-1A-2B-3C-4D-5E" />
        </Field>
        <Field label="MAC address — Wireless">
          <TextInput {...register('asset.macWireless')} />
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl bg-[#f5f5f7] px-4 py-3">
        <div className="min-w-[260px] flex-1">
          <DeptCodePicker id="mis" value={deptCode} onChange={setDeptCode} />
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={!suggested}
          onClick={() => suggested && setValue('asset.computerName', suggested, { shouldValidate: true })}
        >
          Generate name
        </Button>
        {suggested ? (
          <span className="mt-4 font-mono text-[14px] font-semibold text-[#0071e3]">{suggested}</span>
        ) : (
          <span className="mt-4 text-[12px] text-[#86868b]">
            Branch (loc code) + dept code + IP on the Network tab → SEID‑&lt;lc&gt;&lt;DEPT&gt;&lt;vlan+host&gt;
          </span>
        )}
      </div>
    </SectionCard>
  );
}

export function NetworkSection({ form }: Props) {
  const { register, control } = form;
  return (
    <div className="space-y-4">
      <SectionCard title="Network Setting" subtitle="Defaults auto-fill from the selected branch (like the VLOOKUP on the paper form)">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="IP address">
            <TextInput {...register('asset.ipAddress', { pattern: { value: /^(\d{1,3}\.){3}\d{1,3}$/, message: 'Invalid IPv4' } })} placeholder="192.168.x.x" />
          </Field>
          <Field label="Subnet mask">
            <TextInput {...register('asset.subnetMask')} placeholder="255.255.255.192" />
          </Field>
          <Field label="Default gateway">
            <TextInput {...register('asset.defaultGateway')} />
          </Field>
          <Field label="DNS primary">
            <TextInput {...register('asset.dnsPrimary')} />
          </Field>
          <Field label="DNS secondary">
            <TextInput {...register('asset.dnsSecondary')} />
          </Field>
          <Field label="Proxy">
            <TextInput {...register('asset.proxy')} placeholder="proxy3.seid.global.sharp.co.jp:3080" />
          </Field>
          <Field label="Wireless group">
            <TextInput {...register('asset.wirelessGroup')} />
          </Field>
        </div>
      </SectionCard>
      <SectionCard title="Operating System">
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="OS family">
            <Select {...register('asset.osFamily')}>
              <option value="">—</option>
              <option value="WINDOWS">Windows</option>
              <option value="LINUX">Linux</option>
              <option value="MACOS">macOS</option>
              <option value="OTHER">Other</option>
            </Select>
          </Field>
          <Field label="OS version">
            <TextInput {...register('asset.osVersion')} placeholder="Windows 11 Pro" />
          </Field>
          <Field label="Architecture">
            <Select {...register('asset.osArch')}>
              <option value="">—</option>
              <option value="BIT_32">32 bit</option>
              <option value="BIT_64">64 bit</option>
            </Select>
          </Field>
          <div className="flex items-end pb-1">
            <RHFCheck control={control} name="asset.activated" label="Activated" />
          </div>
          <Field label="Product key" className="sm:col-span-4">
            <TextInput {...register('asset.productKey')} placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" />
          </Field>
        </div>
      </SectionCard>
    </div>
  );
}

export function PrinterSecuritySection({ form }: Props) {
  const { register, control } = form;
  return (
    <div className="space-y-4">
      <SectionCard title="Printers" subtitle="Up to three printer rows, as on the paper form">
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-4">
              <Field label={`Printer ${i + 1} name/type`}>
                <TextInput {...register(`asset.printers.${i}.name` as const)} />
              </Field>
              <Field label="Type">
                <TextInput {...register(`asset.printers.${i}.type` as const)} placeholder="Network / USB" />
              </Field>
              <Field label="IP printer">
                <TextInput {...register(`asset.printers.${i}.ip` as const)} />
              </Field>
              <Field label="PIN">
                <TextInput {...register(`asset.printers.${i}.pin` as const)} />
              </Field>
            </div>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="Security & Domain">
        <div className="grid gap-2 sm:grid-cols-3">
          <RHFCheck control={control} name="asset.joinAd" label="Join AD server / domain" />
          <RHFCheck control={control} name="asset.createLocalAdminPassword" label="Create local admin password" />
          <RHFCheck control={control} name="asset.windowsFirewall" label="Windows Firewall" />
          <RHFCheck control={control} name="asset.bitlocker" label="Bitlocker" />
          <RHFCheck control={control} name="asset.remoteDesktop" label="Remote Desktop" />
          <RHFCheck control={control} name="asset.remoteRadmin" label="Radmin" />
          <RHFCheck control={control} name="asset.remoteItdm" label="ITDM" />
          <RHFCheck control={control} name="asset.remoteVnc" label="VNC" />
          <RHFCheck control={control} name="asset.uninstallUnusedApps" label="Uninstall unused apps" />
          <RHFCheck control={control} name="asset.copyDataFromOldHdd" label="Copy data from old HDD" />
          <Field label="Remote PIN">
            <TextInput {...register('asset.remotePin')} />
          </Field>
        </div>
      </SectionCard>
    </div>
  );
}

export function SoftwareSection({ form }: Props) {
  const { register, control } = form;
  return (
    <div className="space-y-4">
      <SectionCard title="Standard Software">
        <div className="grid gap-2 sm:grid-cols-4">
          <RHFCheck control={control} name="asset.software.pdfReader" label="PDF Reader" />
          <RHFCheck control={control} name="asset.software.printPdf" label="Print PDF" />
          <RHFCheck control={control} name="asset.software.sevenZip" label="7-Zip" />
          <RHFCheck control={control} name="asset.software.wsus" label="WSUS" />
          <RHFCheck control={control} name="asset.software.symantec" label="Symantec" />
          <Field label="Office version">
            <TextInput {...register('asset.software.officeVersion')} placeholder="2021" />
          </Field>
          <Field label="Office bit">
            <Select {...register('asset.software.officeBit')}>
              <option value="">—</option>
              <option value="32">32 bit</option>
              <option value="64">64 bit</option>
            </Select>
          </Field>
          <Field label="Office SP">
            <TextInput {...register('asset.software.officeSp')} />
          </Field>
        </div>
      </SectionCard>
      <SectionCard title="SAP, VPN & Browsers">
        <div className="grid gap-2 sm:grid-cols-4">
          <RHFCheck control={control} name="asset.software.sapLogon" label="SAP Logon" />
          <RHFCheck control={control} name="asset.software.fortiClientVpn" label="FortiClient VPN" />
          <RHFCheck control={control} name="asset.software.teleOffice" label="TeleOffice" />
          <RHFCheck control={control} name="asset.software.kb40Patch" label="KB40 patch" />
          <RHFCheck control={control} name="asset.software.browserIe" label="IE" />
          <RHFCheck control={control} name="asset.software.browserMozilla" label="Mozilla" />
          <RHFCheck control={control} name="asset.software.browserChrome" label="Chrome" />
          <RHFCheck control={control} name="asset.software.microsoftExchange" label="Microsoft Exchange" />
          <Field label="E-mail data location" className="sm:col-span-2">
            <TextInput {...register('asset.software.emailDataLocation')} />
          </Field>
        </div>
      </SectionCard>
      <SectionCard title="Design Software" subtitle="Special for Promotion/Design only">
        <div className="grid gap-2 sm:grid-cols-4">
          <RHFCheck control={control} name="asset.software.autoCad" label="AutoCad" />
          <RHFCheck control={control} name="asset.software.max3ds" label="3ds Max" />
          <RHFCheck control={control} name="asset.software.corelDraw" label="Corel Draw" />
          <RHFCheck control={control} name="asset.software.adobeCreativeCloud" label="Adobe Creative Cloud" />
        </div>
      </SectionCard>
      <SectionCard title="Certification">
        <div className="grid gap-2 sm:grid-cols-4">
          <Field label="Certified level">
            <Select {...register('asset.software.certLevel')}>
              <option value="">—</option>
              <option value="LEVEL1">Level 1</option>
              <option value="LEVEL2">Level 2</option>
              <option value="NONE">None</option>
            </Select>
          </Field>
          <RHFCheck control={control} name="asset.software.certIe" label="Cert — Internet Explorer" />
          <RHFCheck control={control} name="asset.software.certMozilla" label="Cert — Mozilla" />
          <RHFCheck control={control} name="asset.software.certWireless" label="Cert — Wireless" />
        </div>
      </SectionCard>
    </div>
  );
}
