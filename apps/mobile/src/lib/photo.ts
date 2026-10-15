import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

// Audit photo for enrolment + punch (decision A3/A6): resized JPEG, EXIF/GPS
// stripped on device, returned as base64. manipulateAsync re-encodes the
// image, which drops EXIF (including GPS) — never send the raw camera file.
export const FOTO_LEBAR = 720;
export const FOTO_KOMPRES = 0.7;
// Server contract: base64 JPEG <= 5MB.
export const FOTO_MAKS_BYTE = 5 * 1024 * 1024;

function perkiraanByte(base64: string): number {
  return Math.floor((base64.length * 3) / 4);
}

/** Resize to max width + JPEG encode + strip metadata. Returns base64. */
export async function siapkanFoto(uri: string, lebar = FOTO_LEBAR): Promise<string> {
  const out = await manipulateAsync(
    uri,
    [{ resize: { width: lebar } }],
    { compress: FOTO_KOMPRES, format: SaveFormat.JPEG, base64: true },
  );
  if (!out.base64) throw new Error('Gagal membaca foto.');
  if (perkiraanByte(out.base64) > FOTO_MAKS_BYTE) {
    throw new Error('Foto terlalu besar. Coba lagi di tempat lebih terang.');
  }
  return out.base64;
}
