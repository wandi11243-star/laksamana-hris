/** "9 jam" or "8 jam 30 mnt". */
export function formatDurasi(totalMenit: number): string {
  const h = Math.floor(totalMenit / 60);
  const m = Math.round(totalMenit % 60);
  return m === 0 ? `${h} jam` : `${h} jam ${m} mnt`;
}
