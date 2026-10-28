// Single client-side text filter idiom for Kelola.
// Rule: paged lists filter server-side (e.g. PerubahanProfilKelola sends `q`
// as a query param because the full list never reaches the client); short
// lists already fully loaded on the client use `saringTeks`.
export function saringTeks<T>(baris: T[], q: string, ambil: (item: T) => string): T[] {
  const cari = q.trim().toLocaleLowerCase('id');
  if (cari === '') return baris;
  return baris.filter((item) => ambil(item).toLocaleLowerCase('id').includes(cari));
}
