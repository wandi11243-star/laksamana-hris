// Test stand-in for useSaklarNominal with every amount already visible, so
// screen tests that check figures do not have to press the eye first.
export function useSaklarNominal() {
  return {
    tampil: true,
    rp: (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`,
    tombol: null,
    penutup: null,
  };
}
