import { createContext, useCallback, useContext, useState } from 'react';
import { keluar as apiKeluar, masuk as apiMasuk, type Sesi } from './api';
import { queryClient } from './query';

interface Auth {
  sesi: Sesi | null;
  masuk: (login: string, pin: string) => Promise<void>;
  keluar: () => Promise<void>;
}

const Konteks = createContext<Auth | null>(null);

const NAMA_KEY = 'hris_nama';
const EMAIL_KEY = 'hris_email';
const NOHP_KEY = 'hris_nohp';

function sesiAwal(): Sesi | null {
  const token = localStorage.getItem('hris_token');
  const nama = localStorage.getItem(NAMA_KEY);
  if (!token || !nama) return null;
  const email = localStorage.getItem(EMAIL_KEY) ?? '';
  const noHp = localStorage.getItem(NOHP_KEY) ?? '';
  return { id: nama, nama, email, noHp, no_hp: noHp };
}

export function PenyediaAuth({ children }: { children: React.ReactNode }) {
  const [sesi, setSesi] = useState<Sesi | null>(sesiAwal);

  const masuk = useCallback(async (login: string, pin: string) => {
    const s = await apiMasuk(login.trim(), pin);
    localStorage.setItem(NAMA_KEY, s.nama);
    localStorage.setItem(EMAIL_KEY, s.email ?? '');
    localStorage.setItem(NOHP_KEY, s.noHp ?? s.no_hp ?? '');
    queryClient.clear();
    setSesi(s);
  }, []);

  const keluar = useCallback(async () => {
    await apiKeluar();
    localStorage.removeItem(NAMA_KEY);
    localStorage.removeItem(EMAIL_KEY);
    localStorage.removeItem(NOHP_KEY);
    queryClient.clear();
    setSesi(null);
  }, []);

  return <Konteks.Provider value={{ sesi, masuk, keluar }}>{children}</Konteks.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(Konteks);
  if (!a) throw new Error('useAuth harus di dalam PenyediaAuth.');
  return a;
}
