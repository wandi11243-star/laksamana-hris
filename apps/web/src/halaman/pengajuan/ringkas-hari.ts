import type { PratinjauHariPengajuan } from '@laksamana/api';

const bulatkan = (n: number): number => Math.round(n * 100) / 100;

/** Balance left after the filing; null when the kind has no balance (IZIN). */
export function sisaJadi(est: PratinjauHariPengajuan): number | null {
  return est.saldo === null ? null : Math.max(0, bulatkan(est.saldo - est.hari_saldo));
}

/** Days the balance falls short by; 0 when it covers the filing. */
export function kekurangan(est: PratinjauHariPengajuan): number {
  if (est.cukup) return 0;
  return Math.max(0, bulatkan(est.hari_saldo - (est.saldo ?? 0)));
}
