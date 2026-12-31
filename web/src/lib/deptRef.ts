import { api } from '../api/client';
import type { DeptCodeReference } from '../types';

let cache: DeptCodeReference | null = null;
let pending: Promise<DeptCodeReference> | null = null;

/** Shared loader for the official department / section-code reference. */
export function loadDeptRef(): Promise<DeptCodeReference> {
  if (cache) return Promise.resolve(cache);
  pending ??= api.deptCodes().then(
    (r) => (cache = r),
    (e) => {
      pending = null; // allow a retry after a failed fetch
      throw e;
    },
  );
  return pending;
}

export function cachedDeptRef(): DeptCodeReference | null {
  return cache;
}

/** Option label from the master list: "Name — CODE" or "Name (A · B)". */
export function deptOptionLabel(name: string, ref: DeptCodeReference): string {
  const list = ref.departments[name] ?? [];
  return list.length > 1 ? `${name} (${list.join(' · ')})` : `${name}${list[0] ? ` — ${list[0]}` : ''}`;
}
