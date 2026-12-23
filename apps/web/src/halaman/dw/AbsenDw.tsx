import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { Camera, Clock, SignIn, SignOut } from '@phosphor-icons/react';
import { pesanError } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../komponen/StatusAsync';
import { LencanaHadirSaya, RincianAbsenDw } from '../../komponen/KehadiranDw';
import { TautanLayar } from '../../komponen/TautanLayar';
import { KUNCI_JADWAL_SAYA } from '../../lib/akun-dw';
import { keadaanAbsenDw, labelDivisiDw, pesanAbsenDw } from '../../lib/dw';
import { STATUS_DADAKAN, VARIAN_DADAKAN, jamDadakan } from '../../lib/dw-dadakan';
import { hariIniWib } from '../../lib/tanggal-wib';
import { useToday } from '../../lib/today';
import { Badge } from '@/komponen/ui/badge';
import { Absen } from '../Absen';
import { tintDivisi } from '../kelola/organisasi/warna';

const KETERANGAN = {
  belum_masuk: 'Belum masuk',
  sudah_masuk: 'Sudah masuk',
  sudah_pulang: 'Sudah pulang',
} as const;

// The punch screen itself is the crew's: face, GPS and the reason sheet are
// not forked. A DW lands on this summary first, then `?arah=` opens the flow.
function AlurAbsen() {
  const qc = useQueryClient();
  // The schedule screen shows the result of the punch, so it must refetch.
  useEffect(() => () => void qc.invalidateQueries({ queryKey: KUNCI_JADWAL_SAYA }), [qc]);
  return <Absen />;
}

export function AbsenDw() {
  const [cari] = useSearchParams();
  if (cari.get('arah') !== null) return <AlurAbsen />;
  return <RingkasanAbsenDw />;
}

function RingkasanAbsenDw() {
  const q = useToday();
  const t = q.data;
  const aktif = t?.absen_dw?.aktif === true;
  // An old server sends no absen_dw at all: punching is closed there.
  const pesan = !t ? '' : t.absen_dw ? pesanAbsenDw(t.absen_dw) : 'Absen DW belum dibuka.';
  const ajuan = t?.ajuan_hari_ini ?? [];
  // A MASUK without PULANG means the next punch is the clock-out.
  // No assignment today: a punch becomes a "dadakan" day that HRD validates later.
  // Match on the server's work date: after midnight a night shift still belongs to yesterday.
  // HRD may add the shift after the DW punched: the waiting dadakan still counts until it is linked,
  // otherwise the screen would ask for a second clock-in and never offer the clock-out.
  const dadakanHariIni = (t?.dadakan ?? []).find((d) => d.tgl === (t?.tgl || hariIniWib()));
  const dadakan = ajuan.length === 0 || dadakanHariIni?.status === 'MENUNGGU' ? dadakanHariIni : undefined;
  const bukaPulang = (!!dadakan?.masuk && !dadakan.pulang) || ajuan.some((a) => keadaanAbsenDw(a.absen) === 'sudah_masuk');
  // A finished dadakan takes the place of one shift of the day.
  const jumlahSelesai = ajuan.filter((a) => keadaanAbsenDw(a.absen) === 'sudah_pulang').length + (dadakan?.pulang ? 1 : 0);
  const semuaSelesai = !bukaPulang && jumlahSelesai >= Math.max(1, ajuan.length);
  // Without an enrolled face the punch flow is locked: say so here, nav kept,
  // and only the enrolment itself goes full-screen.
  const perluWajah = t?.wajahTerdaftar === false;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="judul-halaman text-ink">Absen</h1>
      <StatusAsync
        status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Absen belum dapat dimuat.') : ''}
        cobaLagi={() => void q.refetch()}
        offline={!navigator.onLine}
      >
        {() => (
          <>
            {pesan !== '' && (
              <Card role="status" variant="kuning" className="flex flex-col gap-2">
                <Clock size={28} weight="duotone" aria-hidden />
                <p className="text-lg font-semibold text-ink">{pesan}</p>
                <p className="text-sm text-ink">Kamu belum perlu absen lewat aplikasi. Cek shiftmu di tab Jadwal.</p>
              </Card>
            )}

            <section aria-label="Shift hari ini" className="flex flex-col gap-3">
              <h2 className="text-ink text-lg font-bold lg:text-xl">Shift hari ini</h2>
              {dadakan && (
                <Card className="flex flex-col gap-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-ink">{ajuan.length === 0 ? 'Tidak ada shift hari ini.' : 'Absen sebelum shift dibuat'}</p>
                    <span className="ml-auto"><Badge variant={VARIAN_DADAKAN[dadakan.status]}>{dadakan.status === 'MENUNGGU' ? 'Menunggu disahkan HRD' : STATUS_DADAKAN[dadakan.status]}</Badge></span>
                  </div>
                  <span className="text-sm tabular-nums text-slate">{jamDadakan(dadakan.masuk, dadakan.pulang)}</span>
                  {dadakan.status === 'MENUNGGU' && <p className="text-sm text-steel">Absenmu sudah masuk. HRD akan mengecek dan mengesahkannya.</p>}
                  {dadakan.status === 'DITOLAK' && <p className="text-sm text-ink">Tidak dibayar.{dadakan.catatan !== '' ? ` ${dadakan.catatan}` : ''}</p>}
                </Card>
              )}
              {ajuan.length === 0 ? !dadakan && (
                <Card className="flex flex-col gap-1">
                  <p className="font-medium text-ink">Tidak ada shift hari ini.</p>
                  {aktif && <p className="text-sm text-steel">Kamu tetap bisa absen. Tulis alasannya, lalu absenmu diajukan ke HRD untuk disahkan.</p>}
                </Card>
              ) : (
                <ul className="flex flex-col gap-3">
                  {ajuan.map((a) => {
                    const keadaan = keadaanAbsenDw(a.absen);
                    return (
                      <li key={a.id}>
                        <Card className="flex flex-col gap-2 p-4">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                            <span className="font-semibold tabular-nums text-ink">{a.mulai}–{a.selesai}</span>
                            <span className={cn('rounded-md px-2.5 py-1 text-xs font-medium text-ink', tintDivisi(a.divisi))}>{labelDivisiDw(a.divisi)}</span>
                            {a.posisi && <span className="text-slate">{a.posisi}</span>}
                            <span className="ml-auto"><LencanaHadirSaya hadir={a.hadir} /></span>
                          </div>
                          <p className="text-sm font-medium text-ink">{KETERANGAN[keadaan]}</p>
                          <RincianAbsenDw absen={a.absen} />
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {aktif && !semuaSelesai && perluWajah && (
              <Card role="status" variant="kuning" className="flex flex-col gap-2">
                <p className="font-semibold text-ink">Daftarkan wajah dulu sebelum absen.</p>
                <p className="text-sm text-ink">Absen memakai cek wajah. Cukup sekali: tiga foto dari kamera depan.</p>
                <Button asChild className="w-full">
                  <TautanLayar ke="/daftar-wajah"><Camera size={18} aria-hidden />Daftar wajah</TautanLayar>
                </Button>
              </Card>
            )}
            {aktif && !semuaSelesai && !perluWajah && (
              <Button asChild className="w-full">
                <TautanLayar ke={`/absen?arah=${bukaPulang ? 'pulang' : 'masuk'}`}>
                  {bukaPulang ? <SignOut size={18} aria-hidden /> : <SignIn size={18} aria-hidden />}
                  {bukaPulang ? 'Absen pulang' : 'Absen masuk'}
                </TautanLayar>
              </Button>
            )}
            {aktif && semuaSelesai && <p role="status" className="text-sm text-steel">Absen hari ini sudah selesai.</p>}
          </>
        )}
      </StatusAsync>
    </div>
  );
}
