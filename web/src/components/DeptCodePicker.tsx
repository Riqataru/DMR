import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { DeptCodeReference } from '../types';
import { Field, Select, TextInput } from './ui';

let cache: DeptCodeReference | null = null;

/**
 * Department → code picker for the SEID computer-name generator.
 * Choosing a department pre-fills its most-used code (from the real asset
 * list); the datalist offers every code that department has used.
 */
export default function DeptCodePicker({ value, onChange, id }: { value: string; onChange: (code: string) => void; id: string }) {
  const [ref, setRef] = useState<DeptCodeReference | null>(cache);
  const [dept, setDept] = useState('');

  useEffect(() => {
    if (cache) return;
    api
      .deptCodes()
      .then((r) => {
        cache = r;
        setRef(r);
      })
      .catch(() => setRef(null));
  }, []);

  const depts = ref ? Object.keys(ref.departments).sort() : [];
  const codes = dept && ref ? ref.departments[dept] ?? [] : [];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Department (reference)">
        <Select
          value={dept}
          onChange={(e) => {
            const d = e.target.value;
            setDept(d);
            if (d && ref?.primary[d]) onChange(ref.primary[d]);
          }}
        >
          <option value="">— custom code —</option>
          {depts.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Dept code">
        <TextInput
          value={value}
          list={`${id}-codes`}
          onChange={(e) => onChange(e.target.value.toUpperCase().slice(0, 4))}
          placeholder="MIS"
        />
        <datalist id={`${id}-codes`}>
          {codes.map(([c, n]) => (
            <option key={c} value={c}>
              {c} ({n}×)
            </option>
          ))}
        </datalist>
      </Field>
    </div>
  );
}
