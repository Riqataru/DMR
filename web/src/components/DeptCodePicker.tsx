import { useEffect, useState } from 'react';
import { cachedDeptRef, deptOptionLabel, loadDeptRef } from '../lib/deptRef';
import type { DeptCodeReference } from '../types';
import { Field, Select, TextInput } from './ui';

/**
 * Department → code picker for the SEID computer-name generator.
 * The list is the official MIS master (department -> section codes);
 * choosing a department pre-fills its default code, and the datalist
 * offers every official code that department carries.
 *
 * `dept` lets a parent drive the selection (e.g. the portal's User info
 * step) — a new department pre-fills its code; `onDeptChange` reports
 * changes made here so the two fields can stay in sync.
 *
 * `locked` renders both fields greyed out (portal Hardware step): the values
 * are generated from the Department picked in User info and cannot be edited.
 */
export default function DeptCodePicker({
  value,
  onChange,
  id,
  dept: deptProp,
  onDeptChange,
  locked = false,
}: {
  value: string;
  onChange: (code: string) => void;
  id: string;
  dept?: string;
  onDeptChange?: (dept: string) => void;
  locked?: boolean;
}) {
  const [ref, setRef] = useState<DeptCodeReference | null>(cachedDeptRef());
  const [dept, setDept] = useState('');

  useEffect(() => {
    if (ref) return;
    loadDeptRef()
      .then(setRef)
      .catch(() => setRef(null));
  }, [ref]);

  // Follow the department chosen elsewhere (portal User info step).
  useEffect(() => {
    if (!deptProp || !ref || !ref.departments[deptProp]) return;
    setDept(deptProp);
    const primary = ref.primary[deptProp];
    if (primary) onChange(primary);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptProp, ref]);

  const depts = ref ? Object.keys(ref.departments).sort((a, b) => a.localeCompare(b)) : [];
  const codes = dept && ref ? ref.departments[dept] ?? [] : [];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={locked ? 'Department (reference) · dari User info' : 'Department (reference)'}>
        <Select
          value={dept}
          disabled={locked}
          onChange={(e) => {
            const d = e.target.value;
            setDept(d);
            if (d) onDeptChange?.(d);
            if (d && ref?.primary[d]) onChange(ref.primary[d]);
          }}
        >
          <option value="">— pick a department —</option>
          {depts.map((d) => (
            <option key={d} value={d}>
              {deptOptionLabel(d, ref!)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={locked ? 'Dept code · otomatis' : 'Dept code'}>
        <TextInput
          value={value}
          list={locked ? undefined : `${id}-codes`}
          disabled={locked}
          onChange={(e) => onChange(e.target.value.toUpperCase().slice(0, 4))}
          placeholder="MIS"
        />
        <datalist id={`${id}-codes`}>
          {codes.map((c) => (
            <option key={c} value={c}>
              {dept}
            </option>
          ))}
        </datalist>
      </Field>
    </div>
  );
}
