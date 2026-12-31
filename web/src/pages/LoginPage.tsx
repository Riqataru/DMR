import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Button, Field, UncontrolledInput } from '../components/ui';

export default function LoginPage() {
  const { account, login, ready } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (ready && account) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f5f7] p-6">
      <div className="mb-8 text-center">
        <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0071e3] to-[#5e5ce6] text-2xl font-bold text-white shadow-lg">
          M
        </span>
        <h1 className="text-4xl font-semibold tracking-tight text-[#1d1d1f]">
          MIS <span className="apple-gradient-text">INFRA FORM.</span>
        </h1>
        <p className="mt-2 text-[15px] text-[#6e6e73]">Sign in to file and follow IT service requests — staff roles unlock the MIS worklists.</p>
      </div>

      <form onSubmit={submit} className="apple-card w-full max-w-sm p-7">
        <div className="space-y-4">
          <Field label="Username">
            <UncontrolledInput autoFocus onValue={setUsername} />
          </Field>
          <Field label="Password">
            <UncontrolledInput type="password" onValue={setPassword} />
          </Field>
        </div>
        {error && <p className="mt-4 rounded-xl bg-[#ffeceb] px-4 py-2.5 text-[13px] font-medium text-[#c62828]">{error}</p>}
        <Button type="submit" className="mt-5 w-full" disabled={busy || !username || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <div className="mt-5 border-t border-[#e8e8ed] pt-4 text-center">
          <p className="text-[13px] text-[#6e6e73]">Need to file a DMR, Wi-Fi or Share Folder request?</p>
          <a
            href="/portal"
            className="mt-2 inline-flex w-full items-center justify-center rounded-full border border-[#0071e3] px-5 py-2.5 text-[14px] font-medium text-[#0071e3] transition-all duration-200 hover:-translate-y-px hover:bg-[#0071e3] hover:text-white active:translate-y-0"
          >
            Open the request forms ›
          </a>
        </div>
      </form>
    </div>
  );
}
