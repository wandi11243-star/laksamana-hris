// Indonesian megabyte label with a comma decimal: 24390949 -> "24,4".
export function formatMB(byte: number): string {
  return `${(byte / 1_000_000).toFixed(1).replace('.', ',')} MB`;
}
