import { useState } from 'react';
import { Link } from 'react-router';
import { CalendarBlank, Camera, ListBullets } from '@phosphor-icons/react';
import { pesanError } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { DadakanSaya } from '../../komponen/DadakanSaya';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../komponen/StatusAsync';
import { kelompokkanJadwal, useJadwalSaya } from '../../lib/akun-dw';
import { pesanAbsenDw } from '../../lib/dw';
import { labelTanggalPanjang } from '../../lib/tanggal-wib';
import { useToday } from '../../lib/today';
import { BarisShift, KalenderJadwal } from './KalenderJadwal';

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function namaHari(tgl: string): string {
  return HARI[new Date(`${tgl}T00:00:00Z`).getUTCDay()] ?? '';
}

// "Jadwal shift saya" for a Pekerja Harian: the approved shifts from a week
// back to a month ahead, grouped by date, today marked. The server sends only
// this person's DISETUJUI rows.
export function JadwalSaya() {
  const q = useJadwalSaya(true);
  const [tampil, setTampil] = useState<'kalender' | 'daftar'>('kalender');
  const hari = q.data ? kelompokkanJadwal(q.data.rows) : [];
  const hariIni = q.data?.hari_ini ?? '';
  const pesanAbsen = pesanAbsenDw(q.data?.absen_dw);
  const dadakan = q.data?.dadakan ?? [];
  // This is the first screen after login, so an unenrolled face is raised here, not only on Absen.
  const today = useToday();
  const perluWajah = today.isSuccess && today.data?.wajahTerdaftar === false;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="judul-halaman text-ink">Jadwal shift saya</h1>
      {perluWajah && (
        <Card variant="kuning" role="status" className="flex flex-col gap-2">
          <p className="font-semibold text-ink">Daftarkan wajahmu dulu</p>
          <p className="text-sm text-ink">Wajah dipakai untuk absen. Cukup sekali: tiga foto dari kamera depan.</p>
          <Button asChild className="self-start">
            <Link to="/daftar-wajah"><Camera aria-hidden="true" />Daftar wajah</Link>
          </Button>
        </Card>
      )}
      {pesanAbsen !== '' && <p role="status" className="text-sm text-steel">{pesanAbsen}</p>}
      <div role="group" aria-label="Tampilan jadwal" className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
        {([['kalender', 'Kalender', CalendarBlank], ['daftar', 'Daftar', ListBullets]] as const).map(([k, label, Ikon]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tampil === k}
            onClick={() => setTampil(k)}
            className={cn('flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring', tampil === k ? 'bg-ink text-on-dark' : 'text-slate')}
          >
            <Ikon size={18} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <StatusAsync
        status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Jadwal shift belum dapat dimuat.') : ''}
        cobaLagi={() => void q.refetch()}
        offline={!navigator.onLine}
      >
        {() => hari.length === 0 && dadakan.length === 0 ? (
          <Card role="status" className="flex flex-col gap-1">
            <p className="font-medium text-ink">Belum ada shift.</p>
            <p className="text-sm text-steel">Shift yang disetujui HR untuk seminggu terakhir dan sebulan ke depan akan muncul di sini.</p>
          </Card>
        ) : (
          <>
          {tampil === 'kalender' ? <KalenderJadwal hari={hari} hariIni={hariIni} /> : (
          <ol className="flex flex-col gap-3">
            {hari.map((h) => {
              const ini = h.tgl === hariIni;
              const lewat = h.tgl < hariIni;
              return (
                <li key={h.tgl}>
                  <Card
                    asChild
                    className={cn('flex flex-col gap-3 p-4', ini && 'border-2 border-gold', lewat && 'opacity-70')}
                  >
                    <section aria-label={labelTanggalPanjang(h.tgl)} aria-current={ini ? 'date' : undefined}>
                      <h2 className="flex flex-wrap items-center gap-2 text-ink text-lg font-bold lg:text-xl">
                        <CalendarBlank size={18} aria-hidden />
                        {namaHari(h.tgl)}, {labelTanggalPanjang(h.tgl)}
                        {ini && <Badge variant="tunggu">Hari ini</Badge>}
                      </h2>
                      <ul className="flex flex-col gap-2">
                        {h.baris.map((b) => <BarisShift key={b.id} b={b} />)}
                      </ul>
                    </section>
                  </Card>
                </li>
              );
            })}
          </ol>
          )}
          <DadakanSaya baris={dadakan} />
          </>
        )}
      </StatusAsync>
    </div>
  );
}
