import { createContext, useCallback, useContext, useState } from 'react';
import { keluar as apiKeluar, masuk as apiMasuk, type Sesi } from './api';

interface Auth {
  sesi: Sesi | null;
  masuk: (login: string, pin: string) => Promise<void>;
  keluar: () => Promise<void>;
}

const Konteks = createContext<Auth | null>(null);

const NAMA_KEY = 'hris_nama';

function sesiAwal(): Sesi | null {
  const token = localStorage.getItem('hris_token');
  const nama = localStorage.getItem(NAMA_KEY);
  return token && nama ? { id: nama, nama } : null;
}

export function PenyediaAuth({ children }: { children: React.ReactNode }) {
  const [sesi, setSesi] = useState<Sesi | null>(sesiAwal);

  const masuk = useCallback(async (login: string, pin: string) => {
    const s = await apiMasuk(login.trim(), pin);
    localStorage.setItem(NAMA_KEY, s.nama);
    setSesi(s);
  }, []);

  const keluar = useCallback(async () => {
    await apiKeluar();
    localStorage.removeItem(NAMA_KEY);
    setSesi(null);
  }, []);

  return <Konteks.Provider value={{ sesi, masuk, keluar }}>{children}</Konteks.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(Konteks);
  if (!a) throw new Error('useAuth harus di dalam PenyediaAuth.');
  return a;
}
