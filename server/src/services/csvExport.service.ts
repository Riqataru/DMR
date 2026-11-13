import type { Asset, Branch, User } from '@prisma/client';
import { TEMPLATE_COLUMNS, toCsv } from '../lib/csv.js';

type AssetWithRelations = Asset & { user: (User & { branch: Branch | null }) | null; branch: Branch | null };

const yn = (v: boolean | null | undefined) => (v == null ? '' : v ? 'yes' : 'no');

/** Flatten one asset to the canonical CSV column order (same as the template). */
function assetToRow(a: AssetWithRelations): Record<string, unknown> {
  const software = (a.software ?? {}) as Record<string, unknown>;
  const printers = Array.isArray(a.printers) ? (a.printers as Record<string, unknown>[]) : [];
  const p0 = printers[0] ?? {};
  return {
    computerName: a.computerName,
    deviceType: a.deviceType,
    manufacturer: a.manufacturer,
    model: a.model,
    serialNumber: a.serialNumber,
    cpuVendor: a.cpuVendor,
    cpuModel: a.cpuModel,
    ramGb: a.ramGb,
    storageC: a.storageC,
    storageD: a.storageD,
    macLan: a.macLan,
    macWireless: a.macWireless,
    ipAddress: a.ipAddress,
    subnetMask: a.subnetMask,
    defaultGateway: a.defaultGateway,
    dnsPrimary: a.dnsPrimary,
    dnsSecondary: a.dnsSecondary,
    proxy: a.proxy,
    wirelessGroup: a.wirelessGroup,
    osFamily: a.osFamily,
    osVersion: a.osVersion,
    osArch: a.osArch,
    activated: yn(a.activated),
    productKey: a.productKey,
    printerName: p0.name,
    printerType: p0.type,
    printerIp: p0.ip,
    printerPin: p0.pin,
    userName: a.user?.userName,
    globalId: a.user?.globalId,
    windowLogin: a.user?.windowLogin,
    email: a.user?.email,
    department: a.user?.department,
    branch: a.branch?.name ?? a.user?.branch?.name,
    status: a.status,
    joinAd: yn(a.joinAd),
    createLocalAdminPassword: yn(a.createLocalAdminPassword),
    windowsFirewall: yn(a.windowsFirewall),
    bitlocker: yn(a.bitlocker),
    remoteDesktop: yn(a.remoteDesktop),
    remoteRadmin: yn(a.remoteRadmin),
    remoteItdm: yn(a.remoteItdm),
    remoteVnc: yn(a.remoteVnc),
    remotePin: a.remotePin,
    pdfReader: yn(software.pdfReader as boolean | null),
    printPdf: yn(software.printPdf as boolean | null),
    sevenZip: yn(software.sevenZip as boolean | null),
    wsus: yn(software.wsus as boolean | null),
    symantec: yn(software.symantec as boolean | null),
    officeVersion: software.officeVersion,
    officeBit: software.officeBit,
    sapLogon: yn(software.sapLogon as boolean | null),
    fortiClientVpn: yn(software.fortiClientVpn as boolean | null),
    teleOffice: yn(software.teleOffice as boolean | null),
    kb40Patch: yn(software.kb40Patch as boolean | null),
    autoCad: yn(software.autoCad as boolean | null),
    max3ds: yn(software.max3ds as boolean | null),
    adobeCreativeCloud: yn(software.adobeCreativeCloud as boolean | null),
    corelDraw: yn(software.corelDraw as boolean | null),
    browserIe: yn(software.browserIe as boolean | null),
    browserMozilla: yn(software.browserMozilla as boolean | null),
    browserChrome: yn(software.browserChrome as boolean | null),
    location: a.location,
    costCenter: a.costCenter,
    notes: a.notes,
  };
}

export function buildAssetsCsv(assets: AssetWithRelations[]): string {
  const rows = assets.map((a) => {
    const flat = assetToRow(a);
    return TEMPLATE_COLUMNS.map((c) => flat[c] ?? '');
  });
  return toCsv(TEMPLATE_COLUMNS, rows);
}

export function buildTemplateCsv(): string {
  // Header + one commented example row so users see expected formats.
  const example: Record<string, string> = {
    computerName: 'SEID-13MIS45012',
    deviceType: 'PC',
    manufacturer: 'Dell',
    model: 'OptiPlex 7010',
    location: 'Lt.2 MIS room',
    serialNumber: 'XYZ1234',
    cpuVendor: 'Intel',
    ramGb: '8',
    ipAddress: '192.168.45.11',
    subnetMask: '255.255.255.192',
    defaultGateway: '192.168.45.001',
    dnsPrimary: '192.168.45.036',
    osFamily: 'Windows',
    osArch: '64',
    activated: 'yes',
    userName: 'Siti Aminah',
    globalId: 'GAY000456',
    email: 'siti.aminah@seid.sharp-world.com',
    branch: 'Brc.Bandung',
    status: 'ACTIVE',
    joinAd: 'yes',
    windowsFirewall: 'yes',
    bitlocker: 'no',
    pdfReader: 'x',
    sevenZip: 'x',
    wsus: 'x',
    symantec: 'x',
    officeVersion: '2021',
    officeBit: '64',
    sapLogon: 'x',
    fortiClientVpn: 'x',
    browserChrome: 'x',
    printerName: 'Kyocera ECOSYS M3645idn',
    printerIp: '192.168.45.51',
    printerPin: '1234',
  };
  const rows = [TEMPLATE_COLUMNS.map((c) => example[c] ?? '')];
  return toCsv(TEMPLATE_COLUMNS, rows);
}
