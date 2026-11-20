export function tanggalDalamCakupan(allowedDates: string[] | undefined, date: string): boolean {
  return allowedDates === undefined || allowedDates.includes(date);
}

export function adaPerubahanDiLuarCakupan(
  isi: Array<{ u: string; d: string }>,
  hapus: Array<{ u: string; d: string }>,
  kru: Array<{ user_id: string; allowed_dates?: string[] }>,
): boolean {
  const allowed = (userId: string, date: string) => {
    const person = kru.find((item) => item.user_id === userId);
    return person != null && tanggalDalamCakupan(person.allowed_dates, date);
  };
  return isi.some((cell) => !allowed(cell.u, cell.d)) || hapus.some((cell) => !allowed(cell.u, cell.d));
}
