// Mirrors the server's weak-PIN rules (PinWajibGanti) so the form can say why
// a PIN is refused before sending it. The server stays the judge.

const UMUM = ['1212', '1122', '2580', '1004', '2468', '1357', '1010', '2020', '1313', '6969', '0852', '1478', '3690'];

export const PIN_BAWAAN = '1111';

/** Why a new PIN is not acceptable, or '' when it is. */
export function alasanPinDitolak(pin: string): string {
  if (!/^\d{4,8}$/.test(pin)) return 'PIN baru harus 4 sampai 8 angka.';
  if (pin === PIN_BAWAAN) return 'PIN 1111 adalah PIN bawaan. Pilih PIN lain.';
  if (/^(\d)\1+$/.test(pin)) return 'PIN tidak boleh angka yang sama semua. Pilih PIN lain.';
  let naik = true;
  let turun = true;
  for (let i = 1; i < pin.length; i++) {
    const d = Number(pin[i]) - Number(pin[i - 1]);
    naik = naik && d === 1;
    turun = turun && d === -1;
  }
  if (naik || turun) return 'PIN tidak boleh berurutan seperti 1234 atau 9876. Pilih PIN lain.';
  if (UMUM.includes(pin)) return 'PIN itu terlalu mudah ditebak. Pilih PIN lain.';
  return '';
}

/** Server error code of PUT /me/pin as a sentence. */
export function pesanGantiPin(kode: string): string | null {
  switch (kode) {
    case 'invalid_credentials': return 'PIN lama salah.';
    case 'bad_username': return 'Username 3 sampai 30 karakter: huruf, angka, titik, garis. Tanpa spasi dan harus ada hurufnya.';
    case 'username_taken': return 'Username itu sudah dipakai. Pilih yang lain.';
    case 'same_pin': return 'PIN baru harus berbeda dari PIN lama.';
    case 'default_pin': return 'PIN 1111 adalah PIN bawaan. Pilih PIN lain.';
    case 'weak_pin': return 'PIN itu terlalu mudah ditebak (angka berulang atau berurutan). Pilih PIN lain.';
    case 'validation_failed': return 'PIN baru harus 4 sampai 8 angka.';
    default: return null;
  }
}
