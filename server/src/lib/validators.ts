import { z } from 'zod';

// ---------------------------------------------------------------------------
// Zod schemas double as the API contract: they validate incoming payloads and
// their inferred types are reused by the services and (mirrored) by the web app.
// ---------------------------------------------------------------------------

export const osFamilyEnum = z.enum(['WINDOWS', 'LINUX', 'MACOS', 'OTHER']);
export const osArchEnum = z.enum(['BIT_32', 'BIT_64']);
export const cpuVendorEnum = z.enum(['INTEL', 'AMD', 'OTHER']);
export const deviceTypeEnum = z.enum(['PC', 'NOTEBOOK', 'PRINTER', 'MONITOR', 'UPS', 'NETWORK', 'SERVER', 'PERIPHERAL', 'OTHER']);
export const assetStatusEnum = z.enum(['IN_STOCK', 'ACTIVE', 'IN_REPAIR', 'REPLACED', 'RETIRED', 'DISPOSED', 'LOST']);
export const maintenanceTypeEnum = z.enum(['REPAIR', 'PREVENTIVE', 'UPGRADE', 'INSPECTION', 'CLEANING']);

/** Empty form values ('' / null) become undefined before coercion. */
const blank = (v: unknown) => (v === '' || v === null ? undefined : v);
export const optDate = z.preprocess(blank, z.coerce.date().nullish());
export const optNumber = z.preprocess(blank, z.coerce.number().min(0).nullish());
export const requestTypeEnum = z.enum(['NEW', 'REPAIR', 'REPLACE']);
export const dmrStatusEnum = z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED']);

/** Software checklist block of MIS-FORM-006 (stored as JSONB on Asset). */
export const softwareChecklistSchema = z.object({
  pdfReader: z.boolean().nullish(),
  printPdf: z.boolean().nullish(),
  sevenZip: z.boolean().nullish(),
  wsus: z.boolean().nullish(),
  symantec: z.boolean().nullish(),
  officeVersion: z.string().nullish(),
  officeBit: z.enum(['32', '64']).nullish(),
  officeSp: z.string().nullish(),
  sapLogon: z.boolean().nullish(),
  fortiClientVpn: z.boolean().nullish(),
  teleOffice: z.boolean().nullish(),
  kb40Patch: z.boolean().nullish(),
  autoCad: z.boolean().nullish(),
  max3ds: z.boolean().nullish(),
  adobeCreativeCloud: z.boolean().nullish(),
  corelDraw: z.boolean().nullish(),
  browserIe: z.boolean().nullish(),
  browserMozilla: z.boolean().nullish(),
  browserChrome: z.boolean().nullish(),
  emailDataLocation: z.string().nullish(),
  microsoftExchange: z.boolean().nullish(),
  certLevel: z.enum(['NONE', 'LEVEL1', 'LEVEL2']).nullish(),
  certIe: z.boolean().nullish(),
  certMozilla: z.boolean().nullish(),
  certWireless: z.boolean().nullish(),
});
export type SoftwareChecklist = z.infer<typeof softwareChecklistSchema>;

/** One printer row of the form (up to 3 on paper), stored as JSONB array. */
export const printerSchema = z.object({
  name: z.string().nullish(),
  type: z.string().nullish(),
  ip: z.string().nullish(),
  pin: z.string().nullish(),
});
export type Printer = z.infer<typeof printerSchema>;

export const userInputSchema = z.object({
  globalId: z.string().trim().nullish(),
  userName: z.string().trim().nullish(),
  email: z.string().trim().email().or(z.literal('')).nullish(),
  windowLogin: z.string().trim().nullish(),
  loginPassword: z.string().nullish(),
  department: z.string().trim().nullish(),
  branchId: z.string().nullish(),
});
export type UserInput = z.infer<typeof userInputSchema>;

export const assetInputSchema = z.object({
  computerName: z.string().trim().min(1, 'Computer Name is required'),
  deviceType: deviceTypeEnum.nullish(),
  model: z.string().trim().nullish(),
  cpuVendor: cpuVendorEnum.nullish(),
  cpuModel: z.string().trim().nullish(),
  ramGb: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.coerce.number().int().min(0).max(4096).nullish(),
  ),
  serialNumber: z.string().trim().nullish(),
  storageC: z.string().trim().nullish(),
  storageD: z.string().trim().nullish(),
  macLan: z.string().trim().nullish(),
  macWireless: z.string().trim().nullish(),
  ipAddress: z.string().trim().nullish(),
  subnetMask: z.string().trim().nullish(),
  defaultGateway: z.string().trim().nullish(),
  dnsPrimary: z.string().trim().nullish(),
  dnsSecondary: z.string().trim().nullish(),
  proxy: z.string().trim().nullish(),
  wirelessGroup: z.string().trim().nullish(),
  osFamily: osFamilyEnum.nullish(),
  osVersion: z.string().trim().nullish(),
  osArch: osArchEnum.nullish(),
  activated: z.boolean().nullish(),
  productKey: z.string().trim().nullish(),
  printers: z.array(printerSchema).nullish(),
  joinAd: z.boolean().nullish(),
  createLocalAdminPassword: z.boolean().nullish(),
  windowsFirewall: z.boolean().nullish(),
  bitlocker: z.boolean().nullish(),
  remoteDesktop: z.boolean().nullish(),
  remoteRadmin: z.boolean().nullish(),
  remoteItdm: z.boolean().nullish(),
  remoteVnc: z.boolean().nullish(),
  remotePin: z.string().trim().nullish(),
  uninstallUnusedApps: z.boolean().nullish(),
  copyDataFromOldHdd: z.boolean().nullish(),
  software: softwareChecklistSchema.nullish(),
  status: assetStatusEnum.nullish(),
  branchId: z.string().nullish(),
  user: userInputSchema.nullish(),
  // --- HAM ---
  assetTag: z.string().trim().nullish(),
  manufacturer: z.string().trim().nullish(),
  location: z.string().trim().nullish(),
  costCenter: z.string().trim().nullish(),
  supplier: z.string().trim().nullish(),
  poNumber: z.string().trim().nullish(),
  invoiceNumber: z.string().trim().nullish(),
  purchaseDate: optDate,
  purchaseCost: optNumber,
  warrantyExpiry: optDate,
  warrantyProvider: z.string().trim().nullish(),
  usefulLifeYears: z.preprocess(blank, z.coerce.number().int().min(1).max(30).nullish()),
  salvageValue: optNumber,
  notes: z.string().trim().nullish(),
  parentId: z.string().nullish(),
});
export type AssetInput = z.infer<typeof assetInputSchema>;

export const dmrInputSchema = z.object({
  requestType: requestTypeEnum,
  requestDate: z.coerce.date().nullish(),
  problem: z.string().trim().nullish(),
  specialRequest: z.string().trim().nullish(),
  requesterEmail: z.string().trim().email().nullish(),
  filledByName: z.string().trim().nullish(),
  misEngineer: z.string().trim().nullish(),
  misEngineerId: z.string().trim().nullish(),
  status: dmrStatusEnum.nullish(),
  signatureUser: z.string().trim().nullish(),
  signatureHeadDept: z.string().trim().nullish(),
  signatureEngineer: z.string().trim().nullish(),
  signatureMisHead: z.string().trim().nullish(),
  result: z.string().trim().nullish(),
  asset: assetInputSchema.nullish(),
  existingAssetId: z.string().nullish(),
});
export type DmrInput = z.infer<typeof dmrInputSchema>;

export const assetQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(20),
  search: z.string().trim().optional(),
  branch: z.string().trim().optional(),
  status: assetStatusEnum.optional(),
  category: deviceTypeEnum.optional(),
  /** warranty filter for HAM: expiring (<=90d) / expired */
  warranty: z.enum(['expiring', 'expired']).optional(),
});
export type AssetQuery = z.infer<typeof assetQuerySchema>;

// ---------------------------------------------------------------------------
// HAM actions
// ---------------------------------------------------------------------------

/** Register hardware into stock (monitors, UPS, spare notebooks…). Computer
 *  Name is optional here: non-computer hardware defaults to its asset tag. */
export const registerAssetSchema = assetInputSchema.extend({
  computerName: z.string().trim().min(1, 'Computer name is required'),
});
export type RegisterAssetInput = z.infer<typeof registerAssetSchema>;

export const checkOutSchema = z.object({
  userId: z.string().nullish(),
  user: userInputSchema.nullish(),
  dueBack: optDate,
  condition: z.string().trim().nullish(),
  notes: z.string().trim().nullish(),
});
export const checkInSchema = z.object({
  condition: z.string().trim().nullish(),
  notes: z.string().trim().nullish(),
  /** where the unit goes after return */
  nextStatus: z.enum(['IN_STOCK', 'IN_REPAIR', 'RETIRED']).default('IN_STOCK'),
});
export const transferSchema = z.object({
  branchId: z.string().min(1),
  location: z.string().trim().nullish(),
  notes: z.string().trim().nullish(),
});
export const statusChangeSchema = z.object({
  status: assetStatusEnum,
  reason: z.string().trim().nullish(),
  disposalMethod: z.string().trim().nullish(),
});
export const maintenanceSchema = z.object({
  type: maintenanceTypeEnum,
  performedAt: optDate,
  description: z.string().trim().min(1, 'Description is required'),
  vendor: z.string().trim().nullish(),
  cost: optNumber,
  performedBy: z.string().trim().nullish(),
  downtimeHours: optNumber,
  nextDueAt: optDate,
  markInRepair: z.boolean().nullish(),
});
export const noteSchema = z.object({ note: z.string().trim().min(1) });
