import { useEffect } from 'react';
import { Button } from '@/komponen/ui/button';
import { NativeSelect } from '@/komponen/ui/native-select';
import { cn } from '@/lib/utils';
import { jumlahHalaman, PILIHAN_PER, type AturHalaman } from '../lib/halaman';

// Page numbers around the current one, with gaps: 1 … 4 5 6 … 12.
export function nomorHalaman(aktif: number, akhir: number): (number | null)[] {
  const pakai = [1, aktif - 1, aktif, aktif + 1, akhir].filter((n) => n >= 1 && n <= akhir);
  const unik = [...new Set(pakai)].sort((a, b) => a - b);
  const hasil: (number | null)[] = [];
  for (const n of unik) {
    const lalu = hasil.length > 0 ? (hasil[hasil.length - 1] as number) : 0;
    if (n - lalu > 1) hasil.push(n - lalu === 2 ? n - 1 : null);
    hasil.push(n);
  }
  return hasil;
}

export function Paginasi({
  halaman,
  per,
  total,
  ubah,
  ubahPer,
  satuan = 'baris',
  sibuk = false,
  className,
}: AturHalaman & { total: number; satuan?: string; sibuk?: boolean; className?: string }) {
  const akhir = jumlahHalaman(total, per);
  const aktif = Math.min(halaman, akhir);
  // The URL can name a page that no longer exists; move it back quietly.
  useEffect(() => {
    if (!sibuk && total > 0 && halaman > akhir) ubah(akhir);
  }, [sibuk, total, halaman, akhir, ubah]);

  const dari = total === 0 ? 0 : (aktif - 1) * per + 1;
  const sampai = Math.min(aktif * per, total);
  const tombol = 'min-h-11 md:min-h-9';

  return (
    <nav aria-label="Halaman" className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-steel', className)}>
      <p aria-live="polite">
        {dari}–{sampai} dari {total} {satuan}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {total > (PILIHAN_PER[0] ?? 10) && (
          <label className="flex items-center gap-2">
            Per halaman
            <span className="block w-20">
              <NativeSelect value={String(per)} onChange={(e) => ubahPer(Number(e.target.value))}>
              {PILIHAN_PER.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </NativeSelect>
            </span>
          </label>
        )}
        {akhir > 1 && (
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" className={tombol} disabled={aktif <= 1 || sibuk} onClick={() => ubah(aktif - 1)}>
              Sebelumnya
            </Button>
            <span className="px-1 md:hidden">
              Hal {aktif}/{akhir}
            </span>
            {nomorHalaman(aktif, akhir).map((n, i) =>
              n === null ? (
                <span key={`sela-${i}`} aria-hidden className="hidden px-1 md:inline">
                  …
                </span>
              ) : (
                <Button
                  key={n}
                  variant={n === aktif ? 'default' : 'outline'}
                  size="sm"
                  className="hidden min-w-9 md:inline-flex"
                  aria-label={`Halaman ${n}`}
                  aria-current={n === aktif ? 'page' : undefined}
                  disabled={sibuk}
                  onClick={() => ubah(n)}
                >
                  {n}
                </Button>
              ),
            )}
            <Button variant="outline" size="sm" className={tombol} disabled={aktif >= akhir || sibuk} onClick={() => ubah(aktif + 1)}>
              Berikutnya
            </Button>
          </div>
        )}
      </div>
    </nav>
  );
}
