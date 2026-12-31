import type { ReactNode } from 'react';
import type { Asset } from '../types';
import { Badge, Modal, statusTone } from './ui';

/** `muted` renders the value greyed — used for AD-sourced fields that are
 *  read-only in this view (they come from the directory sync, not the form). */
function Row({ label, value, muted }: { label: string; value: ReactNode; muted?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-[13px]">
      <span className={`shrink-0 ${muted ? 'text-[#a1a1a6]' : 'text-[#6e6e73]'}`}>{label}</span>
      <span className={`text-right font-medium ${muted ? 'text-[#86868b]' : 'text-[#1d1d1f]'}`}>{value ?? '—'}</span>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-[#f5f5f7] p-4">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#86868b]">{title}</p>
      {children}
    </div>
  );
}

const yn = (v: boolean | null | undefined) => (v ? 'Yes' : v === false ? 'No' : '—');

export default function AssetDetailModal({ asset, onClose, onEdit }: { asset: Asset | null; onClose: () => void; onEdit: (a: Asset) => void }) {
  if (!asset) return null;
  const sw = asset.software ?? {};
  const printers = asset.printers ?? [];
  return (
    <Modal open onClose={onClose} title={`Asset · ${asset.computerName}`} wide>
      <div className="grid gap-3 sm:grid-cols-2">
        <Group title="User & Site · naming from AD (read-only)">
          <Row muted label="Naming in AD (computer object)" value={asset.computerName} />
          <Row muted label="User name (AD cn)" value={asset.user?.userName} />
          <Row muted label="Global ID (GAY) / Windows login" value={asset.user?.globalId} />
          <Row muted label="Email" value={asset.user?.email} />
          <Row muted label="Department" value={asset.user?.department} />
          <Row muted label="Site" value={asset.branch?.name ?? asset.user?.branch?.name} />
          <Row
            muted
            label="AD distinguished name"
            value={<span className="break-all font-mono text-[11px]">{asset.user?.adDistinguishedName ?? '—'}</span>}
          />
          <Row muted label="AD last sync" value={asset.adLastSyncedAt ? new Date(asset.adLastSyncedAt).toLocaleString() : 'never'} />
          <p className="mt-2 text-[11px] leading-relaxed text-[#86868b]">
            Greyed fields mirror the directory and refresh with the 5-minute AD sync — they are not edited here.
          </p>
        </Group>
        <Group title="Hardware">
          <Row label="Model" value={asset.model} />
          <Row label="CPU" value={[asset.cpuVendor, asset.cpuModel].filter(Boolean).join(' ')} />
          <Row label="RAM" value={asset.ramGb != null ? `${asset.ramGb} GB` : null} />
          <Row label="Serial number" value={asset.serialNumber} />
          <Row label="Partition C: / D:" value={[asset.storageC, asset.storageD].filter(Boolean).join(' / ')} />
          <Row label="MAC LAN" value={asset.macLan} />
          <Row label="MAC wireless" value={asset.macWireless} />
        </Group>
        <Group title="Network">
          <Row label="IP address" value={asset.ipAddress} />
          <Row label="Subnet mask" value={asset.subnetMask} />
          <Row label="Gateway" value={asset.defaultGateway} />
          <Row label="DNS" value={[asset.dnsPrimary, asset.dnsSecondary].filter(Boolean).join(', ')} />
          <Row label="Proxy" value={asset.proxy} />
          <Row label="Wireless group" value={asset.wirelessGroup} />
        </Group>
        <Group title="OS & Security">
          <Row label="OS" value={[asset.osVersion, asset.osArch].filter(Boolean).join(' ')} />
          <Row label="Activated" value={yn(asset.activated)} />
          <Row label="Join AD server" value={yn(asset.joinAd)} />
          <Row label="Local admin password" value={yn(asset.createLocalAdminPassword)} />
          <Row label="Windows Firewall" value={yn(asset.windowsFirewall)} />
          <Row label="Bitlocker" value={yn(asset.bitlocker)} />
          <Row label="Remote tools" value={[asset.remoteDesktop && 'RDP', asset.remoteRadmin && 'Radmin', asset.remoteItdm && 'ITDM', asset.remoteVnc && 'VNC'].filter(Boolean).join(', ') || '—'} />
        </Group>
        <Group title="Printers">
          {printers.length === 0 && <p className="text-sm text-slate-400">None recorded</p>}
          {printers.map((p, i) => (
            <Row key={i} label={p.name ?? `Printer ${i + 1}`} value={[p.type, p.ip, p.pin && `PIN ${p.pin}`].filter(Boolean).join(' · ')} />
          ))}
        </Group>
        <Group title="Software checklist">
          <div className="flex flex-wrap gap-1.5 pt-1">
            {Object.entries(sw)
              .filter(([, v]) => v === true)
              .map(([k]) => (
                <Badge key={k} tone="blue">{k}</Badge>
              ))}
            {sw.officeVersion && <Badge tone="slate">Office {sw.officeVersion}{sw.officeBit ? ` ${sw.officeBit}-bit` : ''}</Badge>}
            {Object.values(sw).every((v) => v !== true) && !sw.officeVersion && <span className="text-sm text-slate-400">None recorded</span>}
          </div>
        </Group>
      </div>

      {asset.dmrRequests?.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">DMR history</p>
          <ul className="space-y-1 text-sm">
            {asset.dmrRequests.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-xl bg-[#f5f5f7] px-3 py-2">
                <span className="font-mono text-xs text-slate-500">{d.requestNumber}</span>
                <Badge tone="blue">{d.requestType}</Badge>
                <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                <span className="truncate text-slate-600">{d.problem ?? ''}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-full border border-[#d2d2d7] px-5 py-2 text-[14px] font-medium text-[#1d1d1f] hover:border-[#0071e3]/60 hover:text-[#0071e3]">Close</button>
        <button onClick={() => onEdit(asset)} className="rounded-full bg-[#0071e3] px-5 py-2 text-[14px] font-medium text-white hover:bg-[#0077ed]">Edit asset</button>
      </div>
    </Modal>
  );
}
