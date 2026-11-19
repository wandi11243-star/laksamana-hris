import type { ReactNode } from 'react';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';

export interface KartuPertanyaanProps {
  tint: string;
  ikon: ReactNode;
  judul: string;
  jawab: ReactNode;
  isi?: ReactNode;
  onUbah?: () => void;
  teksUbah?: string;
  bisaUbah?: boolean;
  alasanTerkunci?: string;
  ekstra?: ReactNode;
  efek?: string;
  className?: string;
  // "tumpuk" puts the heading above tall content instead of beside it, so editors get the full measure.
  tata?: 'baris' | 'tumpuk';
}

// Consistent question card pattern (used across attendance, leave, and payroll settings).
// Displays the business question, current answer/status, an example/illustration, and an Ubah button.
export function KartuPertanyaan({
  tint,
  ikon,
  judul,
  jawab,
  isi,
  onUbah,
  teksUbah = 'Ubah',
  bisaUbah = true,
  alasanTerkunci = 'Hanya Admin Modul HRIS',
  ekstra,
  efek = 'Berlaku mulai disimpan; tidak mengubah catatan yang sudah ada.',
  className,
  tata = 'baris',
}: KartuPertanyaanProps) {
  const kepala = (
    <div>
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn('grid size-9 shrink-0 place-items-center rounded-full text-ink', tint)}
        >
          {ikon}
        </span>
        <h2 className="text-lg font-semibold tracking-tight text-ink">{judul}</h2>
      </div>
      <div className="mt-1 text-sm text-steel">{jawab}</div>
      {efek !== '' && <p className="mt-1 text-xs text-steel">{efek}</p>}
      {ekstra}
    </div>
  );

  const aksi = (
    <div className="flex flex-col items-start gap-1">
      {onUbah && (
        <Button
          variant="outline"
          onClick={onUbah}
          disabled={!bisaUbah}
          className="min-h-[44px]"
        >
          {teksUbah}
        </Button>
      )}
      {!bisaUbah && <span className="text-xs text-steel">{alasanTerkunci}</span>}
    </div>
  );

  if (tata === 'tumpuk') {
    return (
      <section className={cn(cardVariants(), 'flex flex-col gap-4', className)}>
        {kepala}
        <div className="min-w-0">{isi}</div>
        {(onUbah || !bisaUbah) && aksi}
      </section>
    );
  }

  return (
    <section
      className={cn(
        cardVariants(),
        'grid gap-4 xl:grid-cols-[minmax(14rem,0.85fr)_minmax(0,1.5fr)_auto] xl:items-center',
        className,
      )}
    >
      {kepala}
      <div className="min-w-0">{isi}</div>
      {aksi}
    </section>
  );
}
