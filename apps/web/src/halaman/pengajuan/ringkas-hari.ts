export function hitungHariKerja(dari: string, sampai: string, tidakKerja: ReadonlySet<string>): number {
  if (dari === '' || sampai === '' || sampai < dari) return 0;
  const awal = new Date(`${dari}T12:00:00`);
  const akhir = new Date(`${sampai}T12:00:00`);
  let jumlah = 0;
  for (const d = new Date(awal); d <= akhir; d.setDate(d.getDate() + 1)) {
    const tgl = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (d.getDay() !== 0 && d.getDay() !== 6 && !tidakKerja.has(tgl)) jumlah += 1;
  }
  return jumlah;
}

export function sisaSaldo(saldo: number, hariDipakai: number): number {
  return Math.max(0, saldo - hariDipakai);
}
