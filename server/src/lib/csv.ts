import csvParser from 'csv-parser';
import { Readable } from 'node:stream';

// ---------------------------------------------------------------------------
// CSV plumbing shared by import and export.
// COLUMN_ALIASES maps every accepted header spelling (paper-form labels,
// Active Directory export headers, previous CSV dumps) to a canonical field.
// ---------------------------------------------------------------------------

export type CsvRow = Record<string, string>;

export const COLUMN_ALIASES: Record<string, string[]> = {
  computerName: ['computer name', 'computername', 'hostname', 'pc name', 'nama komputer'],
  deviceType: ['device type', 'device', 'pc / notebook', 'pc/notebook', 'type pc', 'category', 'kategori'],
  manufacturer: ['manufacturer', 'brand', 'merk', 'vendor brand'],
  model: ['model', 'machine model', 'tipe'],
  serialNumber: ['serial number', 'serialnumber', 'sn', 'service tag', 'serial'],
  cpuVendor: ['cpu', 'cpu vendor', 'processor', 'ram / cpu'],
  cpuModel: ['cpu model'],
  ramGb: ['ram', 'ram gb', 'ram (gb)', 'memory', 'memory gb'],
  storageC: ['c:', 'partition c', 'storage c', 'hdd c', 'partition hdd c'],
  storageD: ['d:', 'partition d', 'storage d', 'hdd d', 'partition hdd d'],
  macLan: ['mac address', 'mac lan', 'mac ethernet', 'lan mac', 'mac address ethernet/lan'],
  macWireless: ['mac wireless', 'wireless mac', 'wifi mac', 'mac address wireless'],
  ipAddress: ['ip address', 'ip', 'ip address '],
  subnetMask: ['subnet mask', 'subnet', 'subnet mass'],
  defaultGateway: ['default gateway', 'gateway'],
  dnsPrimary: ['dns', 'dns 1', 'dns primary'],
  dnsSecondary: ['dns 2', 'dns secondary'],
  proxy: ['proxy'],
  wirelessGroup: ['wireless group', 'wifi group', 'wireless group '],
  osFamily: ['os', 'operating system', 'os family'],
  osVersion: ['os version', 'windows version'],
  osArch: ['architecture', 'os arch', 'bit', 'arch'],
  activated: ['activated', 'activation', 'activation status'],
  productKey: ['product key', 'prod key', 'prod. key'],
  printerName: ['printer', 'printer name', 'printer 1', 'printer name/type'],
  printerType: ['printer type'],
  printerIp: ['ip printer', 'printer ip'],
  printerPin: ['pin', 'printer pin'],
  userName: ['user name', 'username', 'user', 'pengguna', 'nama pembuat'],
  globalId: ['global id', 'global id (gay)', 'gay', 'employee id', 'no id'],
  windowLogin: ['window login', 'windows login', 'login user'],
  email: ['email', 'e-mail'],
  department: ['dept', 'department', 'dept / branch'],
  branch: ['branch', 'branch / dept', 'site', 'cabang'],
  status: ['status', 'asset status'],
  joinAd: ['join ad', 'join ad server', 'domain joined', 'join domain'],
  createLocalAdminPassword: ['local admin password', 'create local administrator password'],
  windowsFirewall: ['windows firewall', 'firewall'],
  bitlocker: ['bitlocker'],
  remoteDesktop: ['remote desktop'],
  remoteRadmin: ['radmin'],
  remoteItdm: ['itdm'],
  remoteVnc: ['vnc'],
  remotePin: ['remote pin'],
  pdfReader: ['pdf reader'],
  printPdf: ['print pdf'],
  sevenZip: ['7zip', '7 zip'],
  wsus: ['wsus'],
  symantec: ['symantec'],
  officeVersion: ['office ver', 'office version', 'office'],
  officeBit: ['office bit'],
  sapLogon: ['sap logon', 'sap'],
  fortiClientVpn: ['forticlient vpn', 'forticlient', 'vpn'],
  teleOffice: ['teleoffice'],
  kb40Patch: ['kb40', 'kb40 patch'],
  autoCad: ['autocad', 'auto cad'],
  max3ds: ['3ds max', '3d max'],
  adobeCreativeCloud: ['adobe cc', 'creative cloud adobe', 'adobe creative cloud'],
  corelDraw: ['corel draw', 'coreldraw'],
  browserIe: ['ie', 'internet explorer'],
  browserMozilla: ['mozilla', 'firefox'],
  browserChrome: ['chrome'],
  // --- HAM (procurement / warranty / finance) ---
  location: ['location', 'room', 'lokasi', 'ruang'],
  costCenter: ['cost center', 'cost centre', 'cc'],
  notes: ['notes', 'remark', 'remarks', 'keterangan'],
};

/** Canonical header row used by /import/template and /export. */
export const TEMPLATE_COLUMNS = Object.keys(COLUMN_ALIASES);

const aliasIndex = new Map<string, string>();
for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
  for (const a of aliases) aliasIndex.set(a, field);
  aliasIndex.set(field.toLowerCase(), field);
}

/** Normalize a raw header cell to its canonical field name (or undefined). */
export function normalizeHeader(header: string): string | undefined {
  const cleaned = header.trim().toLowerCase().replace(/\s+/g, ' ');
  return aliasIndex.get(cleaned);
}

const TRUTHY = new Set(['yes', 'y', 'true', '1', 'x', 'v', '√', 'checked', 'ya', 'ada']);
const FALSY = new Set(['no', 'n', 'false', '0', '-', 'tidak']);

/** Parse checkbox-style CSV values ("x", "yes", "1") into booleans. */
export function parseBool(value: string | undefined): boolean | undefined {
  if (value == null) return undefined;
  const v = value.trim().toLowerCase();
  if (!v) return undefined;
  if (TRUTHY.has(v)) return true;
  if (FALSY.has(v)) return false;
  return undefined;
}

/** Stream-parse a CSV buffer into rows keyed by canonical field names. */
export function parseCsvBuffer(buffer: Buffer): Promise<{ rows: CsvRow[]; headers: string[] }> {
  return new Promise((resolve, reject) => {
    const rows: CsvRow[] = [];
    let headers: string[] = [];
    Readable.from(buffer)
      .pipe(csvParser({ mapHeaders: ({ header }) => normalizeHeader(header) ?? header.trim().toLowerCase() }))
      .on('headers', (h: string[]) => (headers = h.filter(Boolean)))
      .on('data', (row: Record<string, string>) => {
        // drop completely empty rows
        if (Object.values(row).some((v) => v && v.trim() !== '')) rows.push(row);
      })
      .on('end', () => resolve({ rows, headers }))
      .on('error', reject);
  });
}

const esc = (value: unknown): string => {
  if (value == null) return '';
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Minimal RFC-4180 serializer (avoids pulling papaparse into the hot path). */
export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.join(',')];
  for (const r of rows) lines.push(r.map(esc).join(','));
  return lines.join('\r\n');
}
