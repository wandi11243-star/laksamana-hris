import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import { getToken, setToken } from './auth-store';

interface Session {
  token: string;
  nama: string;
 userId: string;
}

interface AuthCtx {
  session: Session | null;
  loading: boolean;
  login: (nama: string, pin: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getToken().then((t) => {
      if (t) setSession({ token: t, nama: '', userId: '' });
      setLoading(false);
    });
  }, []);

  const login = useCallback(async (nama: string, pin: string) => {
    // Backend reuses POST /api/v1/auth/login {login, pin} (decision A9).
    const data = (await api().post('/auth/login', { login: nama.trim(), pin })) as {
      token: string;
      user?: { id?: string; name?: string };
    };
    await setToken(data.token);
    setSession({
      token: data.token,
      nama: data.user?.name ?? nama.trim(),
      userId: String(data.user?.id ?? ''),
    });
  }, []);

  const logout = useCallback(async () => {
    try {
      await api().post('/auth/logout', {});
    } catch {
      // Token may already be invalid; still clear locally.
    }
    await setToken(null);
    setSession(null);
  }, []);

  return <Ctx.Provider value={{ session, loading, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
