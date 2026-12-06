import { useState } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import type { DwJadwalSayaBaris } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { LencanaHadirSaya, RincianAbsenDw } from '../../komponen/KehadiranDw';
import type { HariJadwal } from '../../lib/akun-dw';
import { labelDivisiDw } from '../../lib/dw';
import { geserBulan, labelBulan } from '../../lib/dw-riwayat';
import { labelTanggalPanjang } from '../../lib/tanggal-wib';
import { tintDivisi } from '../kelola/organisasi/warna';

const NAMA_HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

/** One shift line, shared by the list and the calendar's day detail. */
export function BarisShift({ b }: { b: DwJadwalSayaBaris }) {
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold tabular-nums text-ink">{b.mulai}–{b.selesai}</span>
        <span className={cn('rounded-md px-2.5 py-1 text-xs font-medium text-ink', tintDivisi(b.divisi))}>{labelDivisiDw(b.divisi)}</span>
        {b.posisi && <span className="text-slate">{b.posisi}</span>}
        <span className="ml-auto"><LencanaHadirSaya hadir={b.hadir} tegas /></span>
      </div>
      <RincianAbsenDw absen={b.absen} />
    </li>
  );
}

// The dot under a day: the outcome once it is known, gold while still ahead.
function titik(hadir: string | undefined): string {
  if (hadir === 'ALFA') return 'bg-coral-dark';
  if (hadir === 'TELAT') return 'bg-gold-bright';
  if (hadir === '' || hadir === undefined) return 'bg-steel';
  return 'bg-moss-dark';
}

/** All dates of a month as Monday-first weeks; null pads the edges. */
function sel(bulan: string): (string | null)[] {
  const tahun = Number(bulan.slice(0, 4));
  const bln = Number(bulan.slice(5, 7)) - 1;
  const awal = (new Date(Date.UTC(tahun, bln, 1)).getUTCDay() + 6) % 7;
  const jumlah = new Date(Date.UTC(tahun, bln + 1, 0)).getUTCDate();
  const hasil: (string | null)[] = Array.from({ length: awal }, () => null);
  for (let d = 1; d <= jumlah; d += 1) hasil.push(`${bulan}-${String(d).padStart(2, '0')}`);
  while (hasil.length % 7 !== 0) hasil.push(null);
  return hasil;
}

// Month view of "Jadwal shift saya": a dot per shift on each day, tap a day
// to read its shifts underneath.
export function KalenderJadwal({ hari, hariIni }: { hari: HariJadwal[]; hariIni: string }) {
  const awalBulan = hariIni.slice(0, 7);
  const [bulan, setBulan] = useState(awalBulan);
  const [pilih, setPilih] = useState(hariIni);
  const peta = new Map(hari.map((h) => [h.tgl, h.baris]));
  const terpilih = peta.get(pilih) ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" aria-label="Bulan sebelumnya" className="size-11 shrink-0" onClick={() => setBulan(geserBulan(bulan, -1))}><CaretLeft size={18} aria-hidden /></Button>
        <p role="status" className="text-base font-semibold text-ink">{labelBulan(bulan)}</p>
        <Button variant="outline" size="icon" aria-label="Bulan berikutnya" className="size-11 shrink-0" onClick={() => setBulan(geserBulan(bulan, 1))}><CaretRight size={18} aria-hidden /></Button>
      </div>

      <Card className="p-3">
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-steel">
          {NAMA_HARI.map((n) => <span key={n}>{n}</span>)}
        </div>
        <div role="grid" aria-label={`Kalender ${labelBulan(bulan)}`} className="mt-1 grid grid-cols-7 gap-1">
          {sel(bulan).map((tgl, i) => {
            if (tgl === null) return <span key={`k${i}`} />;
            const baris = peta.get(tgl) ?? [];
            const ini = tgl === hariIni;
            const aktif = tgl === pilih;
            return (
              <button
                key={tgl}
                type="button"
                onClick={() => setPilih(tgl)}
                aria-pressed={aktif}
                aria-label={`${labelTanggalPanjang(tgl)}${baris.length > 0 ? `, ${baris.length} shift` : ', tidak ada shift'}`}
                className={cn(
                  'flex min-h-12 flex-col items-center justify-start gap-1 rounded-lg border pt-1.5 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  baris.length > 0 ? 'bg-yellow-light font-semibold text-ink' : 'text-slate',
                  ini ? 'border-gold border-2' : 'border-transparent',
                  aktif && 'bg-ink text-on-dark',
                )}
              >
                {Number(tgl.slice(8))}
                <span aria-hidden className="flex h-1.5 gap-0.5">
                  {baris.slice(0, 3).map((b) => <span key={b.id} className={cn('size-1.5 rounded-full', aktif ? 'bg-on-dark' : titik(b.hadir))} />)}
                </span>
              </button>
            );
          })}
        </div>
        <ul aria-label="Arti warna" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate">
          {([['bg-moss-dark', 'Hadir'], ['bg-gold-bright', 'Telat'], ['bg-coral-dark', 'Tidak hadir'], ['bg-steel', 'Belum']] as const).map(([k, l]) => (
            <li key={l} className="flex items-center gap-1.5"><span aria-hidden className={cn('size-2 rounded-full', k)} />{l}</li>
          ))}
        </ul>
      </Card>

      <section aria-label={`Shift ${labelTanggalPanjang(pilih)}`} className="flex flex-col gap-2">
        <h2 className="text-ink text-lg font-bold lg:text-xl">{labelTanggalPanjang(pilih)}</h2>
        {terpilih.length === 0 ? (
          <Card role="status"><p className="text-sm text-steel">Tidak ada shift di tanggal ini.</p></Card>
        ) : (
          <Card className="p-4"><ul className="flex flex-col gap-3">{terpilih.map((b) => <BarisShift key={b.id} b={b} />)}</ul></Card>
        )}
      </section>
    </div>
  );
}
