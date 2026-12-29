import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { keluar as apiKeluar, masuk as apiMasuk, type Sesi } from './api';
import { PERISTIWA_PIN_WAJIB } from './peristiwa';
import { berhentiLangganan } from './push';
import { queryClient } from './query';

interface Auth {
  sesi: Sesi | null;
  masuk: (login: string, pin: string) => Promise<void>;
  keluar: () => Promise<void>;
  /** The PIN was changed: lifts the "change your PIN first" gate. */
  pinSudahGanti: () => void;
}

const Konteks = createContext<Auth | null>(null);

const NAMA_KEY = 'hris_nama';
const EMAIL_KEY = 'hris_email';
const NOHP_KEY = 'hris_nohp';
const USERNAME_DW_KEY = 'hris_dw_username';
const GANTI_PIN_KEY = 'hris_ganti_pin';

function tandaGantiPin(nilai: boolean) {
  try {
    if (nilai) localStorage.setItem(GANTI_PIN_KEY, '1');
    else localStorage.removeItem(GANTI_PIN_KEY);
  } catch {
    // The gate still works for this tab without storage.
  }
}

function sesiAwal(): Sesi | null {
  const token = localStorage.getItem('hris_token');
  const nama = localStorage.getItem(NAMA_KEY);
  if (!token || !nama) return null;
  const email = localStorage.getItem(EMAIL_KEY) ?? '';
  const noHp = localStorage.getItem(NOHP_KEY) ?? '';
  const usernameDw = localStorage.getItem(USERNAME_DW_KEY);
  return { id: nama, nama, email, noHp, no_hp: noHp, ...(localStorage.getItem(GANTI_PIN_KEY) === '1' ? { harusGantiPin: true } : {}), ...(usernameDw === null ? {} : { usernameDw }) };
}

export function PenyediaAuth({ children }: { children: React.ReactNode }) {
  const [sesi, setSesi] = useState<Sesi | null>(sesiAwal);

  const masuk = useCallback(async (login: string, pin: string) => {
    const s = await apiMasuk(login.trim(), pin);
    localStorage.setItem(NAMA_KEY, s.nama);
    localStorage.setItem(EMAIL_KEY, s.email ?? '');
    localStorage.setItem(NOHP_KEY, s.noHp ?? s.no_hp ?? '');
    tandaGantiPin(s.harusGantiPin === true);
    if (s.usernameDw === undefined) localStorage.removeItem(USERNAME_DW_KEY);
    else localStorage.setItem(USERNAME_DW_KEY, s.usernameDw);
    queryClient.clear();
    setSesi(s);
  }, []);

  // A session that started before the PIN became weak (or was reset) learns it
  // from the first call the server refuses with pin_wajib_ganti.
  useEffect(() => {
    const wajib = () => {
      tandaGantiPin(true);
      setSesi((s) => (s && !s.harusGantiPin ? { ...s, harusGantiPin: true } : s));
    };
    window.addEventListener(PERISTIWA_PIN_WAJIB, wajib);
    return () => window.removeEventListener(PERISTIWA_PIN_WAJIB, wajib);
  }, []);

  const pinSudahGanti = useCallback(() => {
    tandaGantiPin(false);
    setSesi((s) => {
      if (!s) return s;
      const sisa = { ...s };
      delete sisa.harusGantiPin;
      return sisa;
    });
  }, []);

  const keluar = useCallback(async () => {
    // Before the token goes: the push service only drops this device for its own account.
    await berhentiLangganan();
    await apiKeluar();
    localStorage.removeItem(NAMA_KEY);
    localStorage.removeItem(EMAIL_KEY);
    localStorage.removeItem(NOHP_KEY);
    localStorage.removeItem(USERNAME_DW_KEY);
    tandaGantiPin(false);
    queryClient.clear();
    setSesi(null);
  }, []);

  return <Konteks.Provider value={{ sesi, masuk, keluar, pinSudahGanti }}>{children}</Konteks.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(Konteks);
  if (!a) throw new Error('useAuth harus di dalam PenyediaAuth.');
  return a;
}
