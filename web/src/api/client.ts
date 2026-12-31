import type {
  AdStatus, Asset, AssetProfile, AssetQuery, Branch, DeptCodeReference, DmrRequest, HamOverview, ImportReport,
  LabelItem, LoginAccount, MaintenanceLog, Paginated, ProcurementRecord, SettingsMap, User,
} from '../types';
import type { LabelProfileStore } from '../lib/labelProfiles';

const BASE = '/api';

export type Role = 'USER' | 'ENGINEER' | 'ADMIN' | 'PROCUREMENT';

// Staff session token (login). Absent for public portal visitors.
export function getToken(): string | null {
  return localStorage.getItem('dmr.token');
}
export function setToken(token: string | null) {
  if (token) localStorage.setItem('dmr.token', token);
  else localStorage.removeItem('dmr.token');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (!(init?.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...init, headers: { ...headers, ...(init?.headers ?? {}) } });
  if (res.status === 401 && token) {
    // Token expired or revoked — drop it so the UI routes to the login screen.
    setToken(null);
    window.dispatchEvent(new Event('dmr:unauthorized'));
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.details ? `: ${JSON.stringify(body.details)}` : '';
    throw new Error(`${body?.error ?? res.statusText}${detail}`);
  }
  return res.json() as Promise<T>;
}

export interface AccountInfo {
  username: string;
  role: Role;
  displayName: string;
  email: string | null;
}

export interface DmrSubmitResult extends DmrRequest {
  notification: {
    emailed: boolean; to: string | null; ticketed: boolean; helpdesk: string | null;
    osticket?: { configured: boolean; created: boolean; ticketId: string | null; error?: string };
  };
}

export type ServiceStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
export type ShareAccess = 'READ_ONLY' | 'WRITE_ONLY' | 'FULL_ACCESS';

/** MIS receipt / approval block shared by the paper-form queues. */
interface MisBlock {
  receivedDate: string | null;
  receivedBy: string | null;
  approved: boolean | null;
  rejectReason: string | null;
}

export interface WifiRequest extends MisBlock {
  id: string;
  requestNumber: string;
  requestDate: string;
  deviceName: string;
  computerModel: string | null;
  computerId: string | null;
  macAddress: string | null;
  location: string | null;
  usePeriodFrom: string | null;
  usePeriodTo: string | null;
  purpose: string | null;
  employeeNo: string | null;
  justification: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  globalId: string | null;
  department: string | null;
  branchName: string | null;
  status: ServiceStatus;
  statusHistory: { status: string; at: string; by: string }[] | null;
  createdAt: string;
  updatedAt: string;
  misEngineer: string | null;
  assignedIp: string | null;
  issuedPassword: string | null;
  registeredAt: string | null;
  osTicketId: string | null;
}

export interface ShareAccessRow { division: string | null; name: string; globalId: string | null; permission: 'FA' | 'RO' | 'WO' }

export interface ShareFolderRequest extends MisBlock {
  id: string;
  requestNumber: string;
  requestDate: string;
  directoryPath: string;
  folderName: string | null;
  accessType: ShareAccess;
  bulk: boolean;
  accessList: ShareAccessRow[] | null;
  targetName: string | null;
  targetDept: string | null;
  targetGlobalId: string | null;
  justification: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  globalId: string | null;
  department: string | null;
  branchName: string | null;
  status: ServiceStatus;
  statusHistory: { status: string; at: string; by: string }[] | null;
  createdAt: string;
  updatedAt: string;
  misEngineer: string | null;
  approvedAccess: ShareAccess | null;
  osTicketId: string | null;
}

export interface NetGuest { name: string; employeeNo: string | null; macAddress: string | null; antivirus?: boolean }

export interface NetworkConnectionRequest extends MisBlock {
  id: string;
  requestNumber: string;
  requestDate: string;
  venue: string;
  companyName: string | null;
  purpose: string | null;
  usePeriodFrom: string | null;
  usePeriodTo: string | null;
  employeeNo: string | null;
  needPrinter: boolean;
  needEmail: boolean;
  needInternet: boolean;
  qtyUtpCable: number | null;
  qtyHub: number | null;
  guests: NetGuest[] | null;
  requesterName: string | null;
  requesterEmail: string | null;
  department: string | null;
  branchName: string | null;
  status: ServiceStatus;
  statusHistory: { status: string; at: string; by: string }[] | null;
  createdAt: string;
  updatedAt: string;
  misEngineer: string | null;
  macAction: 'REGISTER' | 'DELETE' | null;
  osTicketId: string | null;
}

export interface ForticlientRequest extends MisBlock {
  id: string;
  requestNumber: string;
  requestDate: string;
  mode: 'CREATE_NEW' | 'ACTIVATE';
  targetGlobalId: string | null;
  purpose: string | null;
  usePeriodFrom: string | null;
  usePeriodTo: string | null;
  employeeNo: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  globalId: string | null;
  department: string | null;
  branchName: string | null;
  status: ServiceStatus;
  statusHistory: { status: string; at: string; by: string }[] | null;
  createdAt: string;
  updatedAt: string;
  misEngineer: string | null;
  activatedAt: string | null;
  osTicketId: string | null;
}

export interface AccidentReport {
  id: string;
  reportNumber: string;
  incidentId: string | null;
  incidentStart: string;
  incidentEnd: string | null;
  affectedSystem: string;
  description: string | null;
  incidentType: 'HARDWARE' | 'APPLICATION' | 'MIXED';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  initialActions: string | null;
  assignedOwner: string | null;
  resolutionSteps: string | null;
  timeToResolution: string | null;
  incidentState: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  lessonsLearned: string | null;
  rootCause: string | null;
  actionTaken: string | null;
  downtimeMinutes: number | null;
  checklist: Record<string, boolean> | null;
  chronology: { time: string; note: string }[] | null;
  approvedBy: string | null;
  checkedBy: string | null;
  preparedBy: string | null;
  reportedBy: string | null;
  history: { at: string; by: string; action: string; detail?: string }[] | null;
  osTicketId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MyRequests {
  wifi: WifiRequest[];
  share: ShareFolderRequest[];
  net: NetworkConnectionRequest[];
  vpn: ForticlientRequest[];
  dmr: (DmrRequest & { asset: { computerName: string } | null })[];
}

export interface OsTicketNote { configured: boolean; created: boolean; ticketId: string | null; error?: string }

/** Admin › AD users: one directory user + the assets currently bound to them. */
export interface AdUserAsset {
  id: string;
  computerName: string;
  deviceType: 'PC' | 'NOTEBOOK' | null;
  status: string;
}

export interface AdUserRow {
  id: string;
  globalId: string | null;
  userName: string;
  email: string | null;
  department: string | null;
  site: string | null;
  adDistinguishedName: string | null;
  adLastSyncedAt: string | null;
  assets: AdUserAsset[];
}

export interface AdUsersReport {
  users: AdUserRow[];
  counts: { total: number; adSynced: number; bound: number };
  lastSync: string | null;
  autoRefreshMinutes: number;
}

/** One audit-feed row: who did what to which request, when. */
export interface AuditEvent {
  at: string;
  by: string;
  form: 'DMR' | 'Wi-Fi' | 'Share Folder' | 'Network' | 'FortiClient' | 'Incident';
  number: string;
  action: string;
  detail?: string;
}

export interface WifiStatusPatch {
  status: ServiceStatus;
  misEngineer?: string | null;
  receivedBy?: string | null;
  approved?: boolean | null;
  rejectReason?: string | null;
  assignedIp?: string | null;
  issuedPassword?: string | null;
}
export interface ShareStatusPatch extends Omit<WifiStatusPatch, 'assignedIp' | 'issuedPassword'> {
  approvedAccess?: ShareAccess | null;
}
export interface NetStatusPatch extends Omit<WifiStatusPatch, 'assignedIp' | 'issuedPassword'> {
  macAction?: 'REGISTER' | 'DELETE' | null;
}

export interface SyncReport {
  totalRows: number;
  assets: { created: number; updated: number; skipped: number; failed: { row: number; computerName?: string; reason: string }[] };
  users: { created: number; updated: number; failed: { row: number; reason: string }[] };
  columns: string[];
}

export const api = {
  health: () => request<{ ok: boolean; mail: string }>('/health'),
  /** This server's current LAN addresses (preferred = same subnet as caller). */
  netHost: () => request<{ ips: string[]; preferred: string | null }>('/net/host'),
  branches: () => request<Branch[]>('/branches'),
  deptCodes: () => request<DeptCodeReference>('/reference/dept-codes'),
  login: (username: string, password: string) =>
    request<{ token: string; account: AccountInfo }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<AccountInfo>('/auth/me'),

  assets: (q: AssetQuery = {}) => {
    const params = new URLSearchParams();
    if (q.page) params.set('page', String(q.page));
    if (q.pageSize) params.set('pageSize', String(q.pageSize));
    if (q.search) params.set('search', q.search);
    if (q.branch) params.set('branch', q.branch);
    if (q.status) params.set('status', q.status);
    if (q.category) params.set('category', q.category);
    if (q.warranty) params.set('warranty', q.warranty);
    return request<Paginated<Asset>>(`/assets?${params.toString()}`);
  },
  asset: (id: string) => request<Asset>(`/assets/${id}`),
  createAsset: (payload: unknown) => request<Asset>('/assets', { method: 'POST', body: JSON.stringify(payload) }),
  updateAsset: (id: string, payload: unknown) =>
    request<Asset>(`/assets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAsset: (id: string) => request<{ ok: boolean }>(`/assets/${id}`, { method: 'DELETE' }),

  /** Public portal submission of the "Filled By User" section. */
  createDmr: (payload: unknown) =>
    request<DmrSubmitResult>('/dmr', { method: 'POST', body: JSON.stringify(payload) }),
  dmrList: (page = 1, pageSize = 50) => request<Paginated<DmrRequest>>(`/dmr?page=${page}&pageSize=${pageSize}`),
  dmrSetStatus: (id: string, payload: { status: string; result?: string | null; misEngineer?: string | null }) =>
    request<DmrRequest>(`/dmr/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),

  users: () => request<LoginAccount[]>('/users'),
  createUser: (payload: { username: string; password: string; displayName: string; email?: string | null; role: Role }) =>
    request<LoginAccount>('/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id: string, payload: Partial<{ displayName: string; email: string; role: Role; password: string }>) =>
    request<LoginAccount>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteUser: (id: string) => request<{ ok: boolean }>(`/users/${id}`, { method: 'DELETE' }),

  settings: () => request<SettingsMap>('/settings'),
  saveSettings: (group: 'ad' | 'mail' | 'osticket', payload: SettingsMap) =>
    request<SettingsMap>(`/settings/${group}`, { method: 'PUT', body: JSON.stringify(payload) }),
  testAd: () => request<{ ok: boolean; message: string }>('/settings/ad/test', { method: 'POST', body: '{}' }),
  syncAd: () => request<{ synced: number; message: string }>('/settings/ad/sync', { method: 'POST', body: '{}' }),
  testMail: (to: string) => request<{ ok: boolean; message: string }>('/settings/mail/test', { method: 'POST', body: JSON.stringify({ to }) }),

  /** Authenticated CSV download (token cannot ride on a plain link). */
  downloadCsv: async (ids: string[], filename: string) => {
    const headers: Record<string, string> = {};
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${BASE}/csv/export${ids.length ? `?ids=${ids.join(',')}` : ''}`, { headers });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  templateUrl: `${BASE}/csv/template`,
  importCsv: (file: File, mode: string) => {
    const form = new FormData();
    form.append('file', file);
    form.append('mode', mode);
    return request<ImportReport>('/csv/import', { method: 'POST', body: form });
  },

  // ------------------------------------------- Digital IT forms (Wi-Fi etc.) --
  forms: {
    wifi: (payload: Record<string, unknown>) =>
      request<WifiRequest & { notification: { osticket: { configured: boolean; created: boolean; ticketId: string | null } } }>(
        '/forms/wifi', { method: 'POST', body: JSON.stringify(payload) }),
    shareFolder: (payload: Record<string, unknown>) =>
      request<ShareFolderRequest & { notification: { osticket: { configured: boolean; created: boolean; ticketId: string | null } } }>(
        '/forms/share-folder', { method: 'POST', body: JSON.stringify(payload) }),
    accident: (payload: Record<string, unknown>) =>
      request<AccidentReport & { notification: { osticket: { configured: boolean; created: boolean; ticketId: string | null } } }>(
        '/forms/accident', { method: 'POST', body: JSON.stringify(payload) }),
    net: (payload: Record<string, unknown>) =>
      request<NetworkConnectionRequest & { notification: { osticket: OsTicketNote } }>(
        '/forms/net', { method: 'POST', body: JSON.stringify(payload) }),
    vpn: (payload: Record<string, unknown>) =>
      request<ForticlientRequest & { notification: { osticket: OsTicketNote } }>(
        '/forms/vpn', { method: 'POST', body: JSON.stringify(payload) }),
    listWifi: () => request<WifiRequest[]>('/forms/wifi'),
    listShareFolder: () => request<ShareFolderRequest[]>('/forms/share-folder'),
    listNet: () => request<NetworkConnectionRequest[]>('/forms/net'),
    listVpn: () => request<ForticlientRequest[]>('/forms/vpn'),
    listAccident: () => request<AccidentReport[]>('/forms/accident'),
    updateAccident: (id: string, payload: Record<string, unknown>) =>
      request<AccidentReport>(`/forms/accident/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    setWifiStatus: (id: string, payload: WifiStatusPatch) =>
      request<WifiRequest>(`/forms/wifi/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
    setShareFolderStatus: (id: string, payload: ShareStatusPatch) =>
      request<ShareFolderRequest>(`/forms/share-folder/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
    setNetStatus: (id: string, payload: NetStatusPatch) =>
      request<NetworkConnectionRequest>(`/forms/net/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
    setVpnStatus: (id: string, payload: { status: ServiceStatus; misEngineer?: string | null }) =>
      request<ForticlientRequest>(`/forms/vpn/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
    mine: () => request<MyRequests>('/forms/mine'),
    audit: (params: { form?: string; from?: string; to?: string } = {}) => {
      const q = new URLSearchParams();
      if (params.form) q.set('form', params.form);
      if (params.from) q.set('from', params.from);
      if (params.to) q.set('to', params.to);
      const qs = q.toString();
      return request<{ events: AuditEvent[]; total: number }>(`/forms/audit${qs ? `?${qs}` : ''}`);
    },
  },

  /** Settings › osTicket: probe the saved URL + API key with a test ticket. */
  testOsticket: () => request<{ ok: boolean; message: string; ticketId: string | null }>('/settings/osticket/test', { method: 'POST', body: '{}' }),

  /** AD-preparation sync: one CSV upserts users (Global ID / e-mail) and assets. */
  syncCsv: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<SyncReport>('/sync/csv', { method: 'POST', body: form });
  },
  syncTemplateUrl: `${BASE}/sync/csv/template`,

  adStatus: () => request<AdStatus>('/ad/status'),
  /** Admin › AD users: directory users matched by Global ID + their bound assets. */
  adUsers: () => request<AdUsersReport>('/ad/users'),

  // ---------------------------------------------- Hardware Asset Management --
  ham: {
    overview: () => request<HamOverview>('/ham/overview'),
    profile: (id: string) => request<AssetProfile>(`/ham/assets/${id}`),
    register: (payload: unknown) => request<Asset>('/ham/assets', { method: 'POST', body: JSON.stringify(payload) }),
    checkOut: (id: string, payload: unknown) => post<AssetProfile>(`/ham/assets/${id}/check-out`, payload),
    checkIn: (id: string, payload: unknown) => post<AssetProfile>(`/ham/assets/${id}/check-in`, payload),
    transfer: (id: string, payload: unknown) => post<AssetProfile>(`/ham/assets/${id}/transfer`, payload),
    setStatus: (id: string, payload: unknown) => post<AssetProfile>(`/ham/assets/${id}/status`, payload),
    addMaintenance: (id: string, payload: unknown) => post<MaintenanceLog>(`/ham/assets/${id}/maintenance`, payload),
    deleteMaintenance: (id: string, logId: string) =>
      request<{ ok: boolean }>(`/ham/assets/${id}/maintenance/${logId}`, { method: 'DELETE' }),
    addNote: (id: string, note: string) => post<{ ok: boolean }>(`/ham/assets/${id}/notes`, { note }),
    setParent: (id: string, parentId: string | null) =>
      request<{ ok: boolean }>(`/ham/assets/${id}/parent`, { method: 'PUT', body: JSON.stringify({ parentId }) }),
    holders: (q: string) => request<User[]>(`/ham/holders?q=${encodeURIComponent(q)}`),
    labels: (ids: string[]) => request<LabelItem[]>(`/ham/labels?ids=${ids.join(',')}`),
  },
  labelProfiles: {
    get: () => request<LabelProfileStore>('/label-profiles'),
    save: (store: LabelProfileStore) =>
      request<LabelProfileStore>('/label-profiles', { method: 'PUT', body: JSON.stringify(store) }),
  },
  procurement: {
    list: (unlinkedOnly = false) => request<ProcurementRecord[]>(`/procurement${unlinkedOnly ? '?unlinked=1' : ''}`),
    create: (payload: unknown) => request<ProcurementRecord>('/procurement', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id: string, payload: unknown) => request<ProcurementRecord>(`/procurement/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id: string) => request<{ ok: boolean }>(`/procurement/${id}`, { method: 'DELETE' }),
  },
};

function post<T>(path: string, payload: unknown) {
  return request<T>(path, { method: 'POST', body: JSON.stringify(payload ?? {}) });
}
