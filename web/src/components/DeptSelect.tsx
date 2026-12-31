import { useEffect, useState } from 'react';
import { cachedDeptRef, deptOptionLabel, loadDeptRef } from '../lib/deptRef';
import type { DeptCodeReference } from '../types';
import { Select } from './ui';

/**
 * Department dropdown backed by the official MIS master list
 * (GET /api/reference/dept-codes). The stored value is the department
 * name; option labels also surface the matching section code(s).
 */
export default function DeptSelect({
  value,
  onChange,
  id,
}: {
  value?: string | null;
  onChange: (name: string) => void;
  id?: string;
}) {
  const [ref, setRef] = useState<DeptCodeReference | null>(cachedDeptRef());

  useEffect(() => {
    if (ref) return;
    loadDeptRef()
      .then(setRef)
      .catch(() => setRef(null));
  }, [ref]);

  const names = ref ? Object.keys(ref.departments).sort((a, b) => a.localeCompare(b)) : [];
  const current = value ?? '';
  // A saved department that predates the master list stays selectable.
  const extra = current && ref && !names.includes(current) ? current : null;

  return (
    <Select id={id} value={current} onChange={(e) => onChange(e.target.value)}>
      <option value="">{ref ? '— pick a department —' : 'Loading departments…'}</option>
      {extra && <option value={extra}>{extra}</option>}
      {names.map((n) => (
        <option key={n} value={n}>
          {deptOptionLabel(n, ref!)}
        </option>
      ))}
    </Select>
  );
}
