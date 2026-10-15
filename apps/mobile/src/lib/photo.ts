import { Image } from 'react-native';
import { manipulateAsync, SaveFormat, type Action } from 'expo-image-manipulator';
import type { FaceBounds } from './face';

// Audit photo for enrolment + punch (decision A3/A6): resized JPEG, EXIF/GPS
// stripped on device, returned as base64. manipulateAsync re-encodes the
// image, which drops EXIF (including GPS) — never send the raw camera file.
export const FOTO_LEBAR = 720;
export const FOTO_KOMPRES = 0.7;
// Server contract: base64 JPEG <= 5MB.
export const FOTO_MAKS_BYTE = 5 * 1024 * 1024;
// Model input size for the embedding crop (MobileFaceNet-style 112x112;
// must match the licensed model finally bundled — see README "Model wajah").
export const CROP_UKURAN = 112;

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

export interface FrameUkuran {
  width: number;
  height: number;
}

function ukuranFoto(uri: string): Promise<FrameUkuran> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (e) => reject(e instanceof Error ? e : new Error('Gagal membaca ukuran foto.')),
    );
  });
}

/**
 * Crop the detected face and resize to model input.
 * Detector bounds are in frame pixels; they are scaled to photo pixels.
 * Geometry (mirror/rotation mapping) must be validated on a real device
 * during calibration — see app/dev/kalibrasi.tsx + README.
 */
export async function cropWajah(
  uri: string,
  bounds: FaceBounds,
  frame: FrameUkuran,
  ukuran = CROP_UKURAN,
): Promise<string> {
  const foto = await ukuranFoto(uri);
  const sx = foto.width / frame.width;
  const sy = foto.height / frame.height;
  const x = Math.max(0, Math.floor(bounds.x * sx));
  const y = Math.max(0, Math.floor(bounds.y * sy));
  const w = Math.min(foto.width - x, Math.floor(bounds.width * sx));
  const h = Math.min(foto.height - y, Math.floor(bounds.height * sy));
  if (w <= 0 || h <= 0) throw new Error('Wajah di luar bingkai. Posisikan wajah di tengah.');
  const actions: Action[] = [{ crop: { originX: x, originY: y, width: w, height: h } }];
  if (w !== ukuran || h !== ukuran) actions.push({ resize: { width: ukuran, height: ukuran } });
  const out = await manipulateAsync(uri, actions, {
    compress: 1,
    format: SaveFormat.JPEG,
    base64: true,
  });
  if (!out.base64) throw new Error('Gagal memotong wajah.');
  return out.base64;
}
