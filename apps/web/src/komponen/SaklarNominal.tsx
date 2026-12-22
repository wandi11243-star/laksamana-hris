import { useState } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';

const TUTUP = 'Rp••••••';

// Salary figures start hidden on every screen visit. One eye button reveals
// all amounts on that screen, so HR reading a list does not tap per number.
// `rp` formats a number, or returns the mask while hidden.
export function useSaklarNominal(label = 'nominal gaji') {
  const [tampil, setTampil] = useState(false);
  const rp = (n: number): string => (tampil ? `Rp${Math.round(n).toLocaleString('id-ID')}` : TUTUP);
  const tombol = (
    <button
      type="button"
      onClick={() => setTampil((v) => !v)}
      aria-label={`${tampil ? 'Sembunyikan' : 'Lihat'} ${label}`}
      aria-pressed={tampil}
      className="inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-steel hover:bg-surface hover:text-ink"
    >
      {tampil ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
    </button>
  );
  // For editors where every field is an amount: show this card instead of the
  // fields while hidden, so the numbers are not in the page at all.
  const penutup = (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-white p-4 text-sm text-steel">
      <span>Gaji dan nomor rekening disembunyikan.</span>
      <button
        type="button"
        onClick={() => setTampil(true)}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-hairline px-3 font-medium text-ink hover:bg-surface"
      >
        <Eye size={18} aria-hidden /> Tampilkan
      </button>
    </div>
  );
  return { tampil, rp, tombol, penutup };
}
