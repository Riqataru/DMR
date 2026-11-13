import type {
  AdStatus, Asset, AssetProfile, AssetQuery, Branch, DeptCodeReference, DmrRequest, HamOverview, ImportReport,
  LabelItem, LoginAccount, MaintenanceLog, Paginated, ProcurementRecord, SettingsMap, User,
} from '../types';
import type { LabelProfileStore } from '../lib/labelProfiles';

const BASE = '/api';

export type Role = 'ENGINEER' | 'ADMIN' | 'PROCUREMENT';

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
  role: 'ENGINEER' | 'ADMIN' | 'PROCUREMENT';
  displayName: string;
  email: string | null;
}

export interface DmrSubmitResult extends DmrRequest {
  notification: { emailed: boolean; to: string | null; ticketed: boolean; helpdesk: string | null };
}

export const api = {
  health: () => request<{ ok: boolean; mail: string }>('/health'),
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
  saveSettings: (group: 'ad' | 'mail', payload: SettingsMap) =>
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

  adStatus: () => request<AdStatus>('/ad/status'),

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
