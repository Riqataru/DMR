// Mirrors the server DTOs (server/src/lib/validators.ts + Prisma models).

export interface Branch {
  id: string;
  name: string;
  code: string | null;
  lc: string | null;
  branchType: string | null;
  defaultGateway: string | null;
  defaultSubnet: string | null;
  defaultDns: string | null;
}

export interface User {
  id: string;
  globalId: string | null;
  userName: string;
  email: string | null;
  windowLogin: string | null;
  department: string | null;
  branchId: string | null;
  branch: Branch | null;
  adDistinguishedName: string | null;
  adLastSyncedAt: string | null;
}

export interface Printer {
  name: string | null;
  type: string | null;
  ip: string | null;
  pin: string | null;
}

export interface SoftwareChecklist {
  pdfReader?: boolean | null;
  printPdf?: boolean | null;
  sevenZip?: boolean | null;
  wsus?: boolean | null;
  symantec?: boolean | null;
  officeVersion?: string | null;
  officeBit?: '32' | '64' | null;
  officeSp?: string | null;
  sapLogon?: boolean | null;
  fortiClientVpn?: boolean | null;
  teleOffice?: boolean | null;
  kb40Patch?: boolean | null;
  autoCad?: boolean | null;
  max3ds?: boolean | null;
  adobeCreativeCloud?: boolean | null;
  corelDraw?: boolean | null;
  browserIe?: boolean | null;
  browserMozilla?: boolean | null;
  browserChrome?: boolean | null;
  emailDataLocation?: string | null;
  microsoftExchange?: boolean | null;
  certLevel?: 'NONE' | 'LEVEL1' | 'LEVEL2' | null;
  certIe?: boolean | null;
  certMozilla?: boolean | null;
  certWireless?: boolean | null;
}

export type AssetStatus = 'IN_STOCK' | 'ACTIVE' | 'IN_REPAIR' | 'REPLACED' | 'RETIRED' | 'DISPOSED' | 'LOST';
export type DeviceType = 'PC' | 'NOTEBOOK' | 'PRINTER' | 'MONITOR' | 'UPS' | 'NETWORK' | 'SERVER' | 'PERIPHERAL' | 'OTHER';
export type MaintenanceType = 'REPAIR' | 'PREVENTIVE' | 'UPGRADE' | 'INSPECTION' | 'CLEANING';
export type AssetEventType =
  | 'CREATED' | 'UPDATED' | 'STATUS_CHANGE' | 'CHECK_OUT' | 'CHECK_IN' | 'TRANSFER'
  | 'MAINTENANCE' | 'DMR' | 'IMPORTED' | 'DISPOSED' | 'NOTE';
export type OsFamily = 'WINDOWS' | 'LINUX' | 'MACOS' | 'OTHER';
export type OsArch = 'BIT_32' | 'BIT_64';
export type CpuVendor = 'INTEL' | 'AMD' | 'OTHER';

/** Compact reference to another asset (parent / component). */
export interface AssetRef {
  id: string;
  computerName: string;
  deviceType: DeviceType | null;
  model?: string | null;
  serialNumber?: string | null;
  status?: AssetStatus;
}

export interface Asset {
  id: string;
  computerName: string;
  deviceType: DeviceType | null;
  // --- Hardware Asset Management ---
  manufacturer: string | null;
  location: string | null;
  costCenter: string | null;
  supplier: string | null;
  poNumber: string | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  warrantyProvider: string | null;
  usefulLifeYears: number | null;
  salvageValue: number | null;
  deployedAt: string | null;
  disposedAt: string | null;
  disposalMethod: string | null;
  notes: string | null;
  parentId: string | null;
  parent?: AssetRef | null;
  procurement?: ProcurementRecord | null;
  _count?: { components: number; maintenance: number; assignments: number };
  model: string | null;
  cpuVendor: CpuVendor | null;
  cpuModel: string | null;
  ramGb: number | null;
  serialNumber: string | null;
  storageC: string | null;
  storageD: string | null;
  macLan: string | null;
  macWireless: string | null;
  ipAddress: string | null;
  subnetMask: string | null;
  defaultGateway: string | null;
  dnsPrimary: string | null;
  dnsSecondary: string | null;
  proxy: string | null;
  wirelessGroup: string | null;
  osFamily: OsFamily | null;
  osVersion: string | null;
  osArch: OsArch | null;
  activated: boolean | null;
  productKey: string | null;
  printers: Printer[] | null;
  joinAd: boolean;
  createLocalAdminPassword: boolean;
  windowsFirewall: boolean;
  bitlocker: boolean;
  remoteDesktop: boolean;
  remoteRadmin: boolean;
  remoteItdm: boolean;
  remoteVnc: boolean;
  remotePin: string | null;
  uninstallUnusedApps: boolean;
  copyDataFromOldHdd: boolean;
  software: SoftwareChecklist | null;
  status: AssetStatus;
  userId: string | null;
  user: User | null;
  branchId: string | null;
  branch: Branch | null;
  adLastSyncedAt: string | null;
  dmrRequests: DmrRequest[];
  createdAt: string;
  updatedAt: string;
}

export type RequestType = 'NEW' | 'REPAIR' | 'REPLACE';
export type DmrStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';

export interface DmrRequest {
  id: string;
  requestNumber: string;
  requestDate: string;
  requestType: RequestType;
  problem: string | null;
  specialRequest: string | null;
  requesterEmail: string | null;
  filledByName: string | null;
  misEngineer: string | null;
  misEngineerId: string | null;
  status: DmrStatus;
  osTicketId: string | null;
  statusHistory: { status: string; at: string; by: string }[] | null;
  signatureUser: string | null;
  signatureHeadDept: string | null;
  signatureEngineer: string | null;
  signatureMisHead: string | null;
  result: string | null;
  assetId: string | null;
  asset?: Asset | null;
  user?: User | null;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AssetQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  branch?: string;
  status?: AssetStatus;
  category?: DeviceType;
  warranty?: 'expiring' | 'expired';
}

// ------------------------------------------------------------------ HAM --

export interface AssetEvent {
  id: string;
  assetId: string;
  type: AssetEventType;
  summary: string;
  details: Record<string, unknown> | null;
  by: string | null;
  at: string;
  asset?: { id: string; computerName: string };
}

export interface AssetAssignment {
  id: string;
  assetId: string;
  userId: string;
  user: User;
  assignedAt: string;
  dueBack: string | null;
  returnedAt: string | null;
  assignedBy: string | null;
  returnedBy: string | null;
  conditionOut: string | null;
  conditionIn: string | null;
  notes: string | null;
}

export interface MaintenanceLog {
  id: string;
  assetId: string;
  dmrRequestId: string | null;
  dmrRequest?: { id: string; requestNumber: string } | null;
  type: MaintenanceType;
  performedAt: string;
  description: string;
  vendor: string | null;
  cost: number | null;
  performedBy: string | null;
  downtimeHours: number | null;
  nextDueAt: string | null;
  asset?: { id: string; computerName: string };
}

export interface Depreciation {
  method: 'STRAIGHT_LINE';
  cost: number;
  salvage: number;
  lifeYears: number;
  ageYears: number;
  annual: number;
  accumulated: number;
  bookValue: number;
  percent: number;
  fullyDepreciated: boolean;
  schedule: { year: number; label: string; opening: number; depreciation: number; closing: number }[];
}

export type WarrantyState = 'NONE' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED';

export interface AssetProfile {
  asset: Asset;
  assignments: AssetAssignment[];
  maintenance: MaintenanceLog[];
  events: AssetEvent[];
  components: AssetRef[];
  finance: { depreciation: Depreciation | null; maintenanceCost: number };
  warranty: { state: WarrantyState; daysLeft: number | null };
}

export interface NameCount {
  name: string;
  count: number;
}

export interface HamOverview {
  totals: {
    assets: number;
    inService: number;
    deployed: number;
    inStock: number;
    inRepair: number;
    disposed: number;
    totalCost: number;
    bookValue: number;
    fullyDepreciated: number;
    maintenanceYtd: number;
    openAssignments: number;
    overdueReturns: number;
  };
  warranty: {
    expiring: number;
    expired: number;
    none: number;
    windowDays: number;
    soon: { id: string; computerName: string; model: string | null; branch: string | null; warrantyExpiry: string; daysLeft: number }[];
  };
  byCategory: NameCount[];
  byStatus: NameCount[];
  byBranch: NameCount[];
  topModels: NameCount[];
  aging: NameCount[];
  maintenanceByMonth: { key: string; label: string; cost: number; count: number }[];
  upcomingMaintenance: MaintenanceLog[];
  recentEvents: AssetEvent[];
}

export interface LabelItem {
  id: string;
  computerName: string;
  deviceType: DeviceType | null;
  model: string | null;
  manufacturer: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  branch: { name: string } | null;
  user: { userName: string } | null;
}

export interface ProcurementRecord {
  id: string;
  deviceType: DeviceType | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  computerName: string | null;
  supplier: string | null;
  poNumber: string | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  warrantyProvider: string | null;
  usefulLifeYears: number | null;
  salvageValue: number | null;
  notes: string | null;
  receivedBy: string | null;
  createdAt: string;
  asset: { id: string; computerName: string; status: string } | null;
}

export interface ImportReport {
  mode: string;
  totalRows: number;
  created: number;
  updated: number;
  skipped: number;
  failed: { row: number; computerName?: string; reason: string }[];
  columns: string[];
}

export interface AdStatus {
  configured: boolean;
  enabled: boolean;
  url: string | null;
  baseDn: string | null;
  domain: string;
  attributeMap: Record<string, string>;
  /** Background refresh cadence (minutes) the server re-pulls AD on. */
  autoSyncMinutes?: number;
  message: string;
}

export interface LoginAccount {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  role: 'ENGINEER' | 'ADMIN' | 'PROCUREMENT';
  createdAt: string;
}

export type SettingsMap = Record<string, string>;

/** dept name -> official section codes, first one is the default */
export interface DeptCodeReference {
  departments: Record<string, string[]>;
  primary: Record<string, string>;
}
