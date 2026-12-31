import { useCallback, useEffect, useState } from 'react';
import { api, type Role } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Badge, Button, Field, Modal, PageHero, Select, TextInput } from '../components/ui';
import type { LoginAccount } from '../types';

const blank = { username: '', password: '', displayName: '', email: '', role: 'ENGINEER' as Role };

/** User Management: who can log in and with which role (admin only). */
export default function UsersPage() {
  const { account } = useAuth();
  const [users, setUsers] = useState<LoginAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<LoginAccount | null>(null);
  const [editForm, setEditForm] = useState<{ displayName: string; email: string; role: Role; password: string }>({ displayName: '', email: '', role: 'ENGINEER', password: '' });
  const [toDelete, setToDelete] = useState<LoginAccount | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await api.users());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createUser({ ...form, email: form.email || null });
      setCreating(false);
      setForm(blank);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      await api.updateUser(editing.id, {
        displayName: editForm.displayName,
        email: editForm.email,
        role: editForm.role,
        ...(editForm.password ? { password: editForm.password } : {}),
      });
      setEditing(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteUser(toDelete.id);
      setToDelete(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHero eyebrow="Administration" title="User" highlight="Management." subtitle="Login accounts and roles for the MIS application.">
        <Button onClick={() => setCreating(true)}>+ Add user</Button>
      </PageHero>

      {error && <div className="mt-4 rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}

      <div className="apple-card mt-6 overflow-hidden">
        <table className="stagger-rows min-w-full divide-y divide-[#e8e8ed] text-[14px]">
          <thead className="text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#86868b]">
            <tr>
              <th className="px-5 py-3.5">Username</th>
              <th className="px-5 py-3.5">Display name</th>
              <th className="px-5 py-3.5">Email</th>
              <th className="px-5 py-3.5">Role</th>
              <th className="px-5 py-3.5">Created</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0f0f2] bg-white">
            {loading && (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-[#86868b]">Loading…</td></tr>
            )}
            {!loading && users.map((u) => (
              <tr key={u.id} className="transition hover:bg-[#f5f5f7]">
                <td className="px-5 py-3 font-semibold text-[#1d1d1f]">
                  {u.username}
                  {u.username === account?.username && <span className="ml-2 text-[11px] font-normal text-[#86868b]">(you)</span>}
                </td>
                <td className="px-5 py-3">{u.displayName}</td>
                <td className="px-5 py-3 text-[#6e6e73]">{u.email ?? '—'}</td>
                <td className="px-5 py-3"><Badge tone={u.role === 'ADMIN' ? 'blue' : u.role === 'PROCUREMENT' ? 'amber' : 'slate'}>{u.role}</Badge></td>
                <td className="px-5 py-3 text-[#6e6e73]">{new Date(u.createdAt).toLocaleDateString()}</td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-4">
                    <button
                      onClick={() => {
                        setEditing(u);
                        setEditForm({ displayName: u.displayName, email: u.email ?? '', role: u.role, password: '' });
                      }}
                      className="text-[13px] font-medium text-[#0071e3] hover:underline"
                    >
                      Edit
                    </button>
                    <button onClick={() => setToDelete(u)} className="text-[13px] font-medium text-[#ff3b30] hover:underline">
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={creating} onClose={() => setCreating(false)} title="Add login account">
        <form onSubmit={create} className="space-y-3">
          <Field label="Username" required>
            <TextInput value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
          </Field>
          <Field label="Display name" required>
            <TextInput value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required />
          </Field>
          <Field label="Email">
            <TextInput type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Password (min 8 chars)" required>
            <TextInput type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
          </Field>
          <Field label="Role">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="USER">USER — file Wi-Fi / Share Folder requests, follow own status</option>
              <option value="ENGINEER">ENGINEER — complete DMRs, manage assets</option>
              <option value="PROCUREMENT">PROCUREMENT — goods-receipt register</option>
              <option value="ADMIN">ADMIN — everything + users, settings, bulk import</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create account'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Edit ${editing?.username ?? ''}`}>
        <div className="space-y-3">
          <Field label="Display name">
            <TextInput value={editForm.displayName} onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })} />
          </Field>
          <Field label="Email">
            <TextInput value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
          </Field>
          <Field label="Role">
            <Select value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value as Role })}>
              <option value="USER">USER</option>
              <option value="ENGINEER">ENGINEER</option>
              <option value="PROCUREMENT">PROCUREMENT</option>
              <option value="ADMIN">ADMIN</option>
            </Select>
          </Field>
          <Field label="New password (leave blank to keep)">
            <TextInput type="password" value={editForm.password} onChange={(e) => setEditForm({ ...editForm, password: e.target.value })} minLength={8} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Remove account">
        <p className="text-[15px] leading-relaxed text-[#6e6e73]">
          Remove login <span className="font-semibold text-[#1d1d1f]">{toDelete?.username}</span> ({toDelete?.role})? They will no longer be able to sign in.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setToDelete(null)}>Cancel</Button>
          <Button variant="danger" onClick={remove} disabled={busy}>Remove</Button>
        </div>
      </Modal>
    </div>
  );
}
