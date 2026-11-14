import { ArrowClockwise, ArrowCounterClockwise, Copy, Eraser, FloppyDisk, Stamp } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import type { Shift } from '@laksamana/api';
import { cn } from '@/lib/utils';
import { warnaShift } from './warna-shift';

export const KOSONGKAN_ROSTER = '__kosongkan__';

interface AlatIsiProps {
  shift: Shift[];
  isiCepat: string;
  setIsiCepat: (kode: string) => void;
  selesaiIsi: () => void;
  mulaiIsi: () => void;
  undo: () => void;
  redo: () => void;
  langkahUndo: number;
  langkahRedo: number;
  duplikat: () => void;
  simpan: () => void;
  perubahan: number;
  sibuk: boolean;
}

// Phosphor icons mark each tool's intent: Stamp stamps the chosen shift
// onto cells, Copy duplicates a week or month, the circular arrows walk
// the edit history, FloppyDisk saves. Only press and status feedback
// animate (gaya/gerak.css), per the calm-motion brief.
function jamShift(s: Shift): string {
  if (s.libur) return 'Libur';
  if (s.mulai !== '' && s.selesai !== '') return `${s.mulai}–${s.selesai}`;
  if (s.blok.length > 0) return s.blok.map((b) => `${b.mulai}–${b.selesai}`).join(', ');
  return 'Jam khusus';
}

export function AlatIsi(props: AlatIsiProps) {
  return (
    <>
      <div className="hidden flex-wrap items-center gap-2 md:flex" aria-label="Alat pengisian roster">
        <Button variant={props.isiCepat ? 'default' : 'outline'} onClick={props.isiCepat ? props.selesaiIsi : props.mulaiIsi}>
          <Stamp size={16} aria-hidden />
          {props.isiCepat ? 'Selesai mengisi' : 'Isi cepat'}
        </Button>
        <Button variant="outline" onClick={props.duplikat}>
          <Copy size={16} aria-hidden />
          Duplikat jadwal
        </Button>
        <Button variant="outline" onClick={props.undo} disabled={props.langkahUndo === 0}>
          <ArrowCounterClockwise size={16} aria-hidden />
          Urungkan
        </Button>
        <Button variant="outline" onClick={props.redo} disabled={props.langkahRedo === 0}>
          <ArrowClockwise size={16} aria-hidden />
          Ulangi
        </Button>
        <Button className="bg-primary text-on-primary" onClick={props.simpan} disabled={props.sibuk || props.perubahan === 0}>
          <FloppyDisk size={16} aria-hidden />
          {props.sibuk ? 'Menyimpan…' : `Simpan ${props.perubahan} perubahan`}
        </Button>
      </div>
      {props.isiCepat !== '' && (
        <div className="flex flex-col gap-2 rounded-xl border border-hairline bg-canvas p-3">
          <div className="flex items-center justify-between gap-2">
            <p id="label-isi-cepat" className="text-sm font-medium text-ink">
              {props.isiCepat === KOSONGKAN_ROSTER ? 'Ketuk atau tarik pada sel untuk mengosongkan jadwal' : 'Pilih shift atau Kosongkan, lalu ketuk atau tarik pada sel'}
            </p>
            <Button variant="ghost" size="sm" onClick={props.selesaiIsi}>
              Selesai
            </Button>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="label-isi-cepat">
            {props.shift.map((s) => {
              // Same tint source as the "Pola Shift" legend, so HR sees the
              // exact color that will land on the cells.
              const tint = warnaShift(s.kode, s.libur);
              const aktif = props.isiCepat === s.kode;
              return (
                <button
                  key={s.kode}
                  type="button"
                  onClick={() => props.setIsiCepat(s.kode)}
                  aria-pressed={aktif}
                  className={cn(
                    'tombol flex min-h-11 items-center gap-2 rounded-full border px-3 py-2 text-left text-sm transition-colors',
                    aktif
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-input bg-transparent text-ink hover:bg-accent',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn('grid h-7 min-w-9 place-items-center rounded-md px-1 text-xs font-bold', tint.latar, tint.teks)}
                  >
                    {s.kode.slice(0, 2)}
                  </span>
                  <span className="leading-tight">
                    {s.kode} · {s.nama}
                    <span className={cn('block text-xs', aktif ? 'text-primary-foreground/80' : 'text-steel')}>
                      {jamShift(s)}
                    </span>
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => props.setIsiCepat(KOSONGKAN_ROSTER)}
              aria-label="Kosongkan jadwal"
              aria-pressed={props.isiCepat === KOSONGKAN_ROSTER}
              className={cn(
                'tombol flex min-h-11 items-center gap-2 rounded-full border px-3 py-2 text-left text-sm transition-colors',
                props.isiCepat === KOSONGKAN_ROSTER ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-transparent text-ink hover:bg-accent',
              )}
            >
              <Eraser size={22} aria-hidden />
              <span className="leading-tight">Kosongkan<span className={cn('block text-xs', props.isiCepat === KOSONGKAN_ROSTER ? 'text-primary-foreground/80' : 'text-steel')}>Tidak terjadwal</span></span>
            </button>
          </div>
        </div>
      )}
      <div className="fixed inset-x-0 bottom-[var(--tinggi-nav-kelola,0px)] z-30 grid grid-cols-5 gap-1 border-t border-hairline bg-canvas p-2 md:hidden">
        <Button className="min-h-11 px-1 text-xs" variant={props.isiCepat ? 'default' : 'outline'} onClick={props.isiCepat ? props.selesaiIsi : props.mulaiIsi}>{props.isiCepat ? 'Selesai' : 'Isi'}</Button>
        <Button className="min-h-11 px-1 text-xs" variant="outline" onClick={props.duplikat}>Duplikat</Button>
        <Button className="min-h-11 px-1 text-xs" variant="outline" onClick={props.undo} disabled={props.langkahUndo === 0}>Urungkan</Button>
        <Button className="min-h-11 px-1 text-xs" variant="outline" onClick={props.redo} disabled={props.langkahRedo === 0}>Ulangi</Button>
        <Button className="min-h-11 bg-brand-yellow px-1 text-xs text-ink" onClick={props.simpan} disabled={props.sibuk || props.perubahan === 0}>Simpan</Button>
      </div>
    </>
  );
}
