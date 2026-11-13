import Papa from 'papaparse';
import { useRef, useState } from 'react';
import { api } from '../api/client';
import type { ImportReport } from '../types';
import { Button, Field, SectionCard, Select } from './ui';

interface Preview {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  fileName: string;
}

const MATCH_KEY_HINTS = ['computer name', 'computername', 'hostname', 'serial number', 'serialnumber', 'sn'];

/**
 * Bulk CSV maintenance panel: client-side preview with PapaParse, then a
 * server-side upsert matched by Computer Name or Serial Number.
 */
export default function CsvImportPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'upsert' | 'update' | 'create'>('upsert');
  const [uploading, setUploading] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onFile = (f: File) => {
    setError(null);
    setReport(null);
    setFile(f);
    // Parse locally for a fast preview; the server re-parses authoritatively.
    Papa.parse<Record<string, string>>(f, {
      header: true,
      skipEmptyLines: true,
      preview: 8,
      complete: (res) => {
        const headers = (res.meta.fields ?? []).filter(Boolean);
        setPreview({
          headers,
          rows: res.data.slice(0, 8),
          totalRows: res.data.length,
          fileName: f.name,
        });
      },
      error: (e) => setError(`Could not parse CSV: ${e.message}`),
    });
  };

  const hasMatchKey = preview?.headers.some((h) => MATCH_KEY_HINTS.includes(h.trim().toLowerCase()));

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      setReport(await api.importCsv(file, mode));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard title="1 · Choose a CSV file" subtitle="Export from Active Directory or download the template below">
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            className="block text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-blue-700"
          />
          <a href={api.templateUrl} className="text-sm font-medium text-blue-600 hover:underline">
            Download CSV template
          </a>
          {fileRef.current?.value && (
            <Button variant="secondary" onClick={() => { setFile(null); setPreview(null); if (fileRef.current) fileRef.current.value = ''; }}>
              Clear
            </Button>
          )}
        </div>
      </SectionCard>

      {preview && (
        <SectionCard title={`2 · Preview — ${preview.fileName}`} subtitle={`${preview.totalRows} data row(s) detected`}>
          {!hasMatchKey && (
            <p className="mb-4 rounded-xl bg-[#fff4e0] px-4 py-2.5 text-[13px] font-medium text-[#b25000]">
              No “Computer Name” or “Serial Number” column detected — rows cannot be matched for update, and new records require Computer Name.
            </p>
          )}
          <div className="overflow-x-auto rounded-2xl border border-[#e8e8ed]">
            <table className="min-w-full text-[12px]">
              <thead className="bg-[#f5f5f7] text-left font-semibold text-[#86868b]">
                <tr>
                  {preview.headers.map((h) => (
                    <th key={h} className="whitespace-nowrap px-3 py-2">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {preview.rows.map((r, i) => (
                  <tr key={i}>
                    {preview.headers.map((h) => (
                      <td key={h} className="whitespace-nowrap px-3 py-1.5 text-slate-600">{r[h] ?? ''}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Field label="Import mode">
              <Select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-56">
                <option value="upsert">Upsert — update matched, insert new</option>
                <option value="update">Update only — skip unknown rows</option>
                <option value="create">Create only — skip matched rows</option>
              </Select>
            </Field>
            <Button onClick={upload} disabled={uploading}>
              {uploading ? 'Importing…' : `Import ${preview.totalRows} row(s)`}
            </Button>
          </div>
        </SectionCard>
      )}

      {error && <div className="rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      {report && (
        <SectionCard title="3 · Import result">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-[#f5f5f7] p-4 text-center">
              <p className="text-3xl font-semibold tracking-tight text-[#1d1d1f]">{report.totalRows}</p>
              <p className="mt-1 text-[12px] text-[#86868b]">rows processed</p>
            </div>
            <div className="rounded-2xl bg-[#e8f7ec] p-4 text-center">
              <p className="text-3xl font-semibold tracking-tight text-[#1b7e3b]">{report.created}</p>
              <p className="mt-1 text-[12px] text-[#1b7e3b]">created</p>
            </div>
            <div className="rounded-2xl bg-[#e8f1fd] p-4 text-center">
              <p className="text-3xl font-semibold tracking-tight text-[#0071e3]">{report.updated}</p>
              <p className="mt-1 text-[12px] text-[#0071e3]">updated</p>
            </div>
            <div className="rounded-2xl bg-[#fff4e0] p-4 text-center">
              <p className="text-3xl font-semibold tracking-tight text-[#b25000]">{report.skipped + report.failed.length}</p>
              <p className="mt-1 text-[12px] text-[#b25000]">skipped / failed</p>
            </div>
          </div>
          {report.failed.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-red-600">
              {report.failed.map((f, i) => (
                <li key={i}>Row {f.row}{f.computerName ? ` (${f.computerName})` : ''}: {f.reason}</li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-400">Matched columns: {report.columns.join(', ') || 'none'}</p>
        </SectionCard>
      )}
    </div>
  );
}
