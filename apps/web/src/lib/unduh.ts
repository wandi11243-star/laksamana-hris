import { apiBaseUrl, TOKEN_KEY } from './konfig';

// Server file paths come in two shapes: relative to the API base
// (/hris/faces/... built client-side) and origin-rooted (/api/v1/hris/...
// from queue payloads). Normalise to the base so neither doubles nor 404s.
export function normalkanJalurServer(path: string): string {
  const dasar = apiBaseUrl();
  const potong = dasar.indexOf('/', dasar.indexOf('://') + 3);
  const awalan = potong < 0 ? '' : dasar.slice(potong);
  if (awalan !== '' && path.startsWith(`${awalan}/`)) return path.slice(awalan.length);
  return path;
}

function kepalaOtorisasi(): HeadersInit {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Authenticated download (audit photos, request attachments): <img> and
// plain anchors cannot send Bearer headers, so fetch as blob instead.
// no-store: biometric/audit files must never sit in the HTTP cache.
export async function unduhTerlindungi(path: string, nama: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl()}${normalkanJalurServer(path)}`, {
    headers: kepalaOtorisasi(),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(res.status === 404 ? 'Berkas tidak ada.' : 'Berkas gagal dimuat.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  // Jangkar wajib menempel di DOM saat diklik: Firefox dan Safari ketat
  // mengabaikan klik pada jangkar lepas (revoke-before-flush). Revoke
  // ditunda satu tick agar browser sempat membilas unduhan dulu.
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Blob URL for in-page preview (face photos). Caller revokes it. */
export async function pratinjauTerlindungi(path: string): Promise<string> {
  const res = await fetch(`${apiBaseUrl()}${normalkanJalurServer(path)}`, {
    headers: kepalaOtorisasi(),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(res.status === 404 ? 'Foto tidak ada.' : 'Foto gagal dimuat.');
  return URL.createObjectURL(await res.blob());
}
