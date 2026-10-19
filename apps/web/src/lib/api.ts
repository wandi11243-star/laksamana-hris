import { ApiError, createClient, pesanError } from '@laksamana/api';
import { apiBaseUrl, TOKEN_KEY } from './konfig';

export { ApiError, pesanError };
export { humanAlasan } from '@laksamana/api';

export const klien = createClient({
  baseUrl: apiBaseUrl(),
  getToken: () => localStorage.getItem(TOKEN_KEY),
});

export interface Sesi {
  id: string;
  nama: string;
  email?: string;
  noHp?: string;
  no_hp?: string;
  talentaId?: string;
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
}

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
  };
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
