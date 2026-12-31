import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, getToken, setToken, type AccountInfo } from '../api/client';

interface AuthState {
  account: AccountInfo | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isStaff: boolean;
  isAdmin: boolean;
  isMis: boolean;
  isProcurement: boolean;
  /** General employee login: files requests and follows their own status. */
  isUser: boolean;
}

const AuthContext = createContext<AuthState>({
  account: null,
  ready: false,
  login: async () => {},
  logout: () => {},
  isStaff: false,
  isAdmin: false,
  isMis: false,
  isProcurement: false,
  isUser: false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const onUnauthorized = () => {
      setAccount(null);
      setToken(null);
    };
    window.addEventListener('dmr:unauthorized', onUnauthorized);
    if (getToken()) {
      api
        .me()
        .then((a) => alive && setAccount(a))
        .catch(() => setToken(null))
        .finally(() => alive && setReady(true));
    } else {
      setReady(true);
    }
    return () => {
      alive = false;
      window.removeEventListener('dmr:unauthorized', onUnauthorized);
    };
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      account,
      ready,
      login: async (username, password) => {
        const res = await api.login(username, password);
        setToken(res.token);
        setAccount(res.account);
      },
      logout: () => {
        setToken(null);
        setAccount(null);
      },
      isStaff: account?.role === 'ENGINEER' || account?.role === 'ADMIN' || account?.role === 'PROCUREMENT',
      isAdmin: account?.role === 'ADMIN',
      isMis: account?.role === 'ENGINEER' || account?.role === 'ADMIN',
      isProcurement: account?.role === 'PROCUREMENT',
      isUser: account?.role === 'USER',
    }),
    [account, ready],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
