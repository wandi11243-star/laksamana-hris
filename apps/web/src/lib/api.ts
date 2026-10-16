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
}

interface LoginData {
  token: string;
  user?: { id?: unknown; name?: unknown; nama?: unknown };
}

/** POST /auth/login {login, pin}; stores the Bearer token. Throws ApiError. */
export async function masuk(login: string, pin: string): Promise<Sesi> {
  const data = await klien.post<LoginData>('/auth/login', { login, pin });
  if (!data.token) throw new ApiError(500, { code: 'unknown', message: 'Token tidak ada di jawaban server.' });
  localStorage.setItem(TOKEN_KEY, data.token);
  const u = data.user ?? {};
  const nama = String(u.name ?? u.nama ?? login);
  return { id: String(u.id ?? login), nama };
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
