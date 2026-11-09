export function formatHpIndonesia(hp: string): string {
  const digit = hp.replace(/\D/g, '');
  const lokal = digit.startsWith('62') ? `0${digit.slice(2)}` : digit;
  return lokal.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}
