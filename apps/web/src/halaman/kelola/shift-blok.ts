// Client mirror of HrisShiftService::blokDariInput block rules (J1-J4,
// issue #27): 1-3 ordered non-overlapping HH:MM blocks, only the last may
// end after midnight, and a libur shift has none. Returns the first problem
// as an Indonesian message, or null when the blocks are valid.

export interface BlokForm {
  mulai: string;
  selesai: string;
}

function keMenit(jam: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(jam.trim());
  if (!m) return -1;
  const h = Number(m[1]);
  const i = Number(m[2]);
  if (h > 23 || i > 59) return -1;
  return h * 60 + i;
}

export function validasiBlok(blok: BlokForm[], libur: boolean): string | null {
  if (libur) {
    return blok.length > 0 ? 'Shift libur tidak punya jam.' : null;
  }
  if (blok.length < 1 || blok.length > 3) return 'Shift butuh 1 sampai 3 blok jam.';
  let akhirSebelum = -1;
  for (let i = 0; i < blok.length; i += 1) {
    const baris = blok[i];
    if (!baris) continue;
    const mm = keMenit(baris.mulai);
    const ss = keMenit(baris.selesai);
    if (mm < 0 || ss < 0 || mm === ss) return `Jam blok ${i + 1} harus HH:MM dan mulai tidak sama dengan selesai.`;
    const terakhir = i === blok.length - 1;
    if (mm <= akhirSebelum || (!terakhir && ss < mm)) {
      return 'Blok harus berurutan dan tidak bertumpuk; hanya blok terakhir boleh lewat tengah malam.';
    }
    akhirSebelum = ss;
  }
  return null;
}

export function validasiWarna(warna: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(warna.trim());
}
