import { ApiError, createClient, pesanError } from '@laksamana/api';
import { apiBaseUrl, TOKEN_KEY } from './konfig';
import { PERISTIWA_PIN_WAJIB } from './peristiwa';

export { ApiError, pesanError };
export { humanAlasan } from '@laksamana/api';

const DASAR = {
  baseUrl: apiBaseUrl(),
  getToken: () => localStorage.getItem(TOKEN_KEY),
  onError: (e: ApiError) => {
    if (e.status === 403 && e.code === 'pin_wajib_ganti') window.dispatchEvent(new Event(PERISTIWA_PIN_WAJIB));
  },
};

// Long enough for a photo on a slow phone, short enough that a stuck call shows "Coba lagi" instead of a blank page.
export const klien = createClient({ ...DASAR, timeoutMs: 45_000 });

/** For calls that wait on the AI; the server itself gives up after 100 seconds. */
export const klienAi = createClient({ ...DASAR, timeoutMs: 125_000 });

export interface Sesi {
  id: string;
  nama: string;
  email?: string;
  noHp?: string;
  no_hp?: string;
  talentaId?: string;
  /** The PIN is the default 1111, a weak one, or was set by someone else: it must be changed before anything else. */
  harusGantiPin?: boolean;
  /** Set only for a Pekerja Harian: the username they picked, '' while the account is still on the phone number. */
  usernameDw?: string;
}

interface LoginUser {
  id?: unknown;
  name?: unknown;
  nama?: unknown;
  email?: unknown;
  noHp?: unknown;
  no_hp?: unknown;
  talentaId?: unknown;
  talenta_id?: unknown;
  harusGantiPin?: unknown;
  jenis?: unknown;
  username?: unknown;
}

// A new DW account signs in with the phone number or dw.<id>; neither is a chosen username.
const usernamePilihan = (v: unknown) => {
  const u = String(v ?? '');
  return /[a-z]/.test(u) && !u.startsWith('dw.') ? u : '';
};

interface LoginData {
  token: string;
  email?: unknown;
  noHp?: unknown;
  no_hp?: unknown;
  talentaId?: unknown;
  talenta_id?: unknown;
  user?: LoginUser;
}

/** POST /auth/login {login, pin}; stores the Bearer token. Throws ApiError. */
export async function masuk(login: string, pin: string): Promise<Sesi> {
  const data = await klien.post<LoginData>('/auth/login', { login, pin });
  if (!data.token) throw new ApiError(500, { code: 'unknown', message: 'Token tidak ada di jawaban server.' });
  localStorage.setItem(TOKEN_KEY, data.token);
  const u = data.user ?? {};
  const nama = String(u.name ?? u.nama ?? login);
  // Backend lama tidak mengirim kontak: fallback '' agar UI tampil '—' tanpa throw.
  const email = String(u.email ?? data.email ?? '');
  const noHp = String(u.noHp ?? u.no_hp ?? data.noHp ?? data.no_hp ?? '');
  const talenta = u.talentaId ?? u.talenta_id ?? data.talentaId ?? data.talenta_id;
  return {
    id: String(u.id ?? login),
    nama,
    email,
    noHp,
    no_hp: noHp,
    ...(talenta === undefined || talenta === null || talenta === '' ? {} : { talentaId: String(talenta) }),
    ...(u.harusGantiPin === true ? { harusGantiPin: true } : {}),
    ...(u.jenis === 'DW' ? { usernameDw: usernamePilihan(u.username) } : {}),
  };
}

/** PUT /me/pin: the current PIN is checked by the server, and weak or default PINs are refused. */
export async function gantiPin(pinLama: string, pinBaru: string, username?: string): Promise<void> {
  await klien.put('/me/pin', { currentPin: pinLama, newPin: pinBaru, ...(username ? { username } : {}) });
}

export async function keluar(): Promise<void> {
  try {
    await klien.post('/auth/logout', {});
  } catch {
    // Logout lokal tetap jalan walau server tidak menjawab.
  }
  localStorage.removeItem(TOKEN_KEY);
}

/** True when the error means the session is dead (caller routes to /masuk). */
export function sesiMati(e: unknown): boolean {
  return e instanceof ApiError && (e.status === 401 || e.code === 'unauthenticated');
}
