import type { Asset, AssetStatus, CpuVendor, DeviceType, OsArch, OsFamily } from '../../types';

/** react-hook-form shape: strings for inputs, booleans for checkboxes.
 *  Staff (MIS) completion of the asset register — the request/user wrapper is
 *  collected on the public portal instead. */
export interface FormValues {
  user: {
    globalId: string;
    userName: string;
    email: string;
    windowLogin: string;
    department: string;
    branchId: string;
  };
  asset: {
    computerName: string;
    deviceType: '' | DeviceType;
    model: string;
    cpuVendor: '' | CpuVendor;
    cpuModel: string;
    ramGb: number | '';
    serialNumber: string;
    storageC: string;
    storageD: string;
    macLan: string;
    macWireless: string;
    ipAddress: string;
    subnetMask: string;
    defaultGateway: string;
    dnsPrimary: string;
    dnsSecondary: string;
    proxy: string;
    wirelessGroup: string;
    osFamily: '' | OsFamily;
    osVersion: string;
    osArch: '' | OsArch;
    activated: boolean;
    productKey: string;
    printers: { name: string; type: string; ip: string; pin: string }[];
    joinAd: boolean;
    createLocalAdminPassword: boolean;
    windowsFirewall: boolean;
    bitlocker: boolean;
    remoteDesktop: boolean;
    remoteRadmin: boolean;
    remoteItdm: boolean;
    remoteVnc: boolean;
    remotePin: string;
    uninstallUnusedApps: boolean;
    copyDataFromOldHdd: boolean;
    status: AssetStatus;
    software: {
      pdfReader: boolean;
      printPdf: boolean;
      sevenZip: boolean;
      wsus: boolean;
      symantec: boolean;
      officeVersion: string;
      officeBit: '' | '32' | '64';
      officeSp: string;
      sapLogon: boolean;
      fortiClientVpn: boolean;
      teleOffice: boolean;
      kb40Patch: boolean;
      autoCad: boolean;
      max3ds: boolean;
      adobeCreativeCloud: boolean;
      corelDraw: boolean;
      browserIe: boolean;
      browserMozilla: boolean;
      browserChrome: boolean;
      emailDataLocation: string;
      microsoftExchange: boolean;
      certLevel: '' | 'NONE' | 'LEVEL1' | 'LEVEL2';
      certIe: boolean;
      certMozilla: boolean;
      certWireless: boolean;
    };
  };
}

export const emptyForm = (): FormValues => ({
  user: { globalId: '', userName: '', email: '', windowLogin: '', department: '', branchId: '' },
  asset: {
    computerName: '',
    deviceType: '',
    model: '',
    cpuVendor: '',
    cpuModel: '',
    ramGb: '',
    serialNumber: '',
    storageC: '',
    storageD: '',
    macLan: '',
    macWireless: '',
    ipAddress: '',
    subnetMask: '',
    defaultGateway: '',
    dnsPrimary: '',
    dnsSecondary: '',
    proxy: '',
    wirelessGroup: '',
    osFamily: '',
    osVersion: '',
    osArch: '',
    activated: false,
    productKey: '',
    printers: [
      { name: '', type: '', ip: '', pin: '' },
      { name: '', type: '', ip: '', pin: '' },
      { name: '', type: '', ip: '', pin: '' },
    ],
    joinAd: false,
    createLocalAdminPassword: false,
    windowsFirewall: true,
    bitlocker: false,
    remoteDesktop: false,
    remoteRadmin: false,
    remoteItdm: false,
    remoteVnc: false,
    remotePin: '',
    uninstallUnusedApps: false,
    copyDataFromOldHdd: false,
    status: 'ACTIVE',
    software: {
      pdfReader: false,
      printPdf: false,
      sevenZip: false,
      wsus: false,
      symantec: false,
      officeVersion: '',
      officeBit: '',
      officeSp: '',
      sapLogon: false,
      fortiClientVpn: false,
      teleOffice: false,
      kb40Patch: false,
      autoCad: false,
      max3ds: false,
      adobeCreativeCloud: false,
      corelDraw: false,
      browserIe: false,
      browserMozilla: false,
      browserChrome: false,
      emailDataLocation: '',
      microsoftExchange: false,
      certLevel: '',
      certIe: false,
      certMozilla: false,
      certWireless: false,
    },
  },
});

const s = (v: string | null | undefined) => v ?? '';
const b = (v: boolean | null | undefined) => !!v;

/** Map a stored Asset (+User) back into form values for edit mode. */
export function formFromAsset(asset: Asset): FormValues {
  const f = emptyForm();
  const sw = asset.software ?? {};
  f.user = {
    globalId: s(asset.user?.globalId),
    userName: s(asset.user?.userName),
    email: s(asset.user?.email),
    windowLogin: s(asset.user?.windowLogin),
    department: s(asset.user?.department),
    branchId: asset.branchId ?? asset.user?.branchId ?? '',
  };
  f.asset = {
    ...f.asset,
    computerName: asset.computerName,
    deviceType: asset.deviceType ?? '',
    model: s(asset.model),
    cpuVendor: asset.cpuVendor ?? '',
    cpuModel: s(asset.cpuModel),
    ramGb: asset.ramGb ?? '',
    serialNumber: s(asset.serialNumber),
    storageC: s(asset.storageC),
    storageD: s(asset.storageD),
    macLan: s(asset.macLan),
    macWireless: s(asset.macWireless),
    ipAddress: s(asset.ipAddress),
    subnetMask: s(asset.subnetMask),
    defaultGateway: s(asset.defaultGateway),
    dnsPrimary: s(asset.dnsPrimary),
    dnsSecondary: s(asset.dnsSecondary),
    proxy: s(asset.proxy),
    wirelessGroup: s(asset.wirelessGroup),
    osFamily: asset.osFamily ?? '',
    osVersion: s(asset.osVersion),
    osArch: asset.osArch ?? '',
    activated: b(asset.activated),
    productKey: s(asset.productKey),
    printers: Array.isArray(asset.printers) && asset.printers.length
      ? [0, 1, 2].map((i) => ({
          name: s(asset.printers?.[i]?.name),
          type: s(asset.printers?.[i]?.type),
          ip: s(asset.printers?.[i]?.ip),
          pin: s(asset.printers?.[i]?.pin),
        }))
      : f.asset.printers,
    joinAd: b(asset.joinAd),
    createLocalAdminPassword: b(asset.createLocalAdminPassword),
    windowsFirewall: b(asset.windowsFirewall),
    bitlocker: b(asset.bitlocker),
    remoteDesktop: b(asset.remoteDesktop),
    remoteRadmin: b(asset.remoteRadmin),
    remoteItdm: b(asset.remoteItdm),
    remoteVnc: b(asset.remoteVnc),
    remotePin: s(asset.remotePin),
    uninstallUnusedApps: b(asset.uninstallUnusedApps),
    copyDataFromOldHdd: b(asset.copyDataFromOldHdd),
    status: asset.status,
    software: {
      pdfReader: b(sw.pdfReader),
      printPdf: b(sw.printPdf),
      sevenZip: b(sw.sevenZip),
      wsus: b(sw.wsus),
      symantec: b(sw.symantec),
      officeVersion: s(sw.officeVersion),
      officeBit: sw.officeBit ?? '',
      officeSp: s(sw.officeSp),
      sapLogon: b(sw.sapLogon),
      fortiClientVpn: b(sw.fortiClientVpn),
      teleOffice: b(sw.teleOffice),
      kb40Patch: b(sw.kb40Patch),
      autoCad: b(sw.autoCad),
      max3ds: b(sw.max3ds),
      adobeCreativeCloud: b(sw.adobeCreativeCloud),
      corelDraw: b(sw.corelDraw),
      browserIe: b(sw.browserIe),
      browserMozilla: b(sw.browserMozilla),
      browserChrome: b(sw.browserChrome),
      emailDataLocation: s(sw.emailDataLocation),
      microsoftExchange: b(sw.microsoftExchange),
      certLevel: sw.certLevel ?? '',
      certIe: b(sw.certIe),
      certMozilla: b(sw.certMozilla),
      certWireless: b(sw.certWireless),
    },
  };
  return f;
}

