import { useId, useState } from 'react';
import { CaretDown, CheckCircle, Warning, XCircle } from '@phosphor-icons/react';
import { Link } from 'react-router';
import type { BarisAnalisaCv } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { cn } from '@/lib/utils';
import { BarisHasil } from './HasilAnalisaCv';
import { CatatanPelamar, LencanaKelompok, NilaiSaring, RincianSaring } from './SaringCepat';
import { labelSumberLamaran, TANPA_LOWONGAN } from './rekrutmen-status';

/** One set of columns for the heading and every row, so nothing shifts from row to row. */
export const KOLOM_CALON =
  'grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 lg:grid-cols-[1.25rem_minmax(0,1fr)_6.5rem_6.5rem_8.5rem_8.5rem_6rem] lg:gap-x-4 lg:px-5';

/** One applicant on one line. The reasons, warnings and bot reading open underneath. */
export function BarisCalon({ calon: b, saring, dicentang, centang, sesudahPindah }: {
  calon: BarisAnalisaCv;
  /** The vacancy the list is filtered by. */
  saring: string;
  dicentang: boolean;
  centang: (ya: boolean) => void;
  sesudahPindah: (pesan: string) => void;
}) {
  const [buka, setBuka] = useState(false);
  const idRincian = useId();
  const lamaran = `/kelola/rekrutmen/lamaran/${b.lamaran_id}?dari=calon`;
  const gagal = b.saring?.syarat.some((s) => s.status === 'TIDAK');
  const tanda = b.tanda?.length ?? 0;

  return (
    <li className={cn('hover:bg-surface/70', (dicentang || buka) && 'bg-surface-soft')}>
      <div className={cn(KOLOM_CALON, 'py-3')}>
        <Checkbox aria-label={`Pilih ${b.nama}`} isSelected={dicentang} onChange={centang} />
        <div className="min-w-0">
          <Link aria-label={`Buka lamaran ${b.nama}`} to={lamaran} className="font-semibold break-words text-ink hover:text-gold-deep hover:underline">
            {b.nama}
          </Link>
          <p className="text-xs break-words text-steel">{b.posisi ?? TANPA_LOWONGAN} · {labelSumberLamaran(b.sumber)}</p>
          {b.saring?.kena_posisi && <p className="text-xs font-medium break-words text-moss-dark">Pengalaman sesuai: {b.saring.posisi}</p>}
        </div>
        <div>{b.saring && <NilaiSaring saring={b.saring} />}</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm max-lg:col-span-2 max-lg:col-start-1 lg:contents">
          <span><LencanaKelompok kelompok={b.kelompok} /></span>
          <span className="flex flex-col gap-x-3 max-lg:flex-row max-lg:flex-wrap max-lg:empty:hidden">
            {gagal && (
              <span className="inline-flex items-center gap-1 text-coral-dark">
                <XCircle aria-hidden size={16} weight="fill" className="shrink-0" />
                Gagal syarat
              </span>
            )}
            {tanda > 0 && (
              <span className="inline-flex items-center gap-1 text-yellow-dark">
                <Warning aria-hidden size={16} weight="fill" className="shrink-0" />
                {tanda} perlu dicek
              </span>
            )}
          </span>
          {b.analisa ? (
            <span className="inline-flex items-center gap-1 text-moss-dark">
              <CheckCircle aria-hidden size={16} weight="fill" className="shrink-0" />
              Sudah
            </span>
          ) : (
            <span className="text-steel">Belum dianalisa</span>
          )}
        </div>
        <Button variant="ghost" size="sm" className="justify-self-end text-gold-deep" aria-label={`Rincian ${b.nama}`} aria-expanded={buka} aria-controls={idRincian} onClick={() => setBuka(!buka)}>
          Rincian
          <CaretDown aria-hidden size={16} className={cn('transition-transform motion-reduce:transition-none', buka && 'rotate-180')} />
        </Button>
      </div>
      {buka && (
        <div id={idRincian} className="flex flex-col gap-3 px-4 pb-4 text-sm lg:pr-5 lg:pl-14">
          {b.alasan_kelompok && <p className="text-ink">{b.alasan_kelompok}</p>}
          {!b.analisa && !b.cv_terbaca && <p className="text-steel">{b.ada_cv === false ? 'Belum ada CV.' : 'Teks CV belum bisa dibaca.'}</p>}
          <CatatanPelamar saring={b.saring} tanda={b.tanda} />
          {b.analisa && <BarisHasil hasil={b} ringkas sesudahPindah={sesudahPindah} />}
          {b.saring && (
            <div>
              <p className="mb-2 font-semibold text-ink">Alasan nilai untuk {b.saring.lowongan_id === saring ? 'lowongan ini' : b.saring.posisi}</p>
              <RincianSaring saring={b.saring} />
            </div>
          )}
          <Button asChild variant="outline" size="sm" className="self-start">
            <Link to={lamaran}>Buka lamaran</Link>
          </Button>
        </div>
      )}
    </li>
  );
}
