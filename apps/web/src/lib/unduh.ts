import { apiBaseUrl, TOKEN_KEY } from './konfig';

// Authenticated download (audit photos, request attachments): <img> and
// plain anchors cannot send Bearer headers, so fetch as blob instead.
export async function unduhTerlindungi(path: string, nama: string): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(`${apiBaseUrl()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(res.status === 404 ? 'Berkas tidak ada.' : 'Berkas gagal dimuat.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  a.click();
  URL.revokeObjectURL(url);
}

/** Blob URL for in-page preview (face photos). Caller revokes it. */
export async function pratinjauTerlindungi(path: string): Promise<string> {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(`${apiBaseUrl()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(res.status === 404 ? 'Foto tidak ada.' : 'Foto gagal dimuat.');
  return URL.createObjectURL(await res.blob());
}
