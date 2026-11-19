import { Link } from 'react-router';
import { CalendarBlank, Camera } from '@phosphor-icons/react';
import { pesanError } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { DadakanSaya } from '../../komponen/DadakanSaya';
import { LencanaHadirSaya, RincianAbsenDw } from '../../komponen/KehadiranDw';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../komponen/StatusAsync';
import { kelompokkanJadwal, useJadwalSaya } from '../../lib/akun-dw';
import { labelDivisiDw, pesanAbsenDw } from '../../lib/dw';
import { labelTanggalPanjang } from '../../lib/tanggal-wib';
import { useToday } from '../../lib/today';
import { tintDivisi } from '../kelola/organisasi/warna';

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function namaHari(tgl: string): string {
  return HARI[new Date(`${tgl}T00:00:00Z`).getUTCDay()] ?? '';
}

// "Jadwal shift saya" for a Pekerja Harian: the approved shifts from a week
// back to a month ahead, grouped by date, today marked. The server sends only
// this person's DISETUJUI rows.
export function JadwalSaya() {
  const q = useJadwalSaya(true);
  const hari = q.data ? kelompokkanJadwal(q.data.rows) : [];
  const hariIni = q.data?.hari_ini ?? '';
  const pesanAbsen = pesanAbsenDw(q.data?.absen_dw);
  const dadakan = q.data?.dadakan ?? [];
  // This is the first screen after login, so an unenrolled face is raised here, not only on Absen.
  const today = useToday();
  const perluWajah = today.isSuccess && today.data?.wajahTerdaftar === false;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Jadwal shift saya</h1>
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
          <ol className="flex flex-col gap-3">
            {hari.map((h) => {
              const ini = h.tgl === hariIni;
              const lewat = h.tgl < hariIni;
              return (
                <li key={h.tgl}>
                  <Card
                    asChild
                    className={cn('flex flex-col gap-3 p-4', ini && 'border-2 border-ink', lewat && 'opacity-70')}
                  >
                    <section aria-label={labelTanggalPanjang(h.tgl)} aria-current={ini ? 'date' : undefined}>
                      <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
                        <CalendarBlank size={18} aria-hidden />
                        {namaHari(h.tgl)}, {labelTanggalPanjang(h.tgl)}
                        {ini && <Badge variant="tunggu">Hari ini</Badge>}
                      </h2>
                      <ul className="flex flex-col gap-2">
                        {h.baris.map((b) => (
                          <li key={b.id} className="flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                              <span className="font-semibold tabular-nums text-ink">{b.mulai}–{b.selesai}</span>
                              <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium text-ink', tintDivisi(b.divisi))}>
                                {labelDivisiDw(b.divisi)}
                              </span>
                              {b.posisi && <span className="text-slate">{b.posisi}</span>}
                              <span className="ml-auto"><LencanaHadirSaya hadir={b.hadir} /></span>
                            </div>
                            <RincianAbsenDw absen={b.absen} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  </Card>
                </li>
              );
            })}
          </ol>
          <DadakanSaya baris={dadakan} />
          </>
        )}
      </StatusAsync>
    </div>
  );
}
