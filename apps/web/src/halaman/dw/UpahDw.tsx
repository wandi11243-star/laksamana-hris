import { useState } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { pesanError, type DwUpahRincian } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { LencanaHadirSaya } from '../../komponen/KehadiranDw';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { labelDivisiDw, rupiahDw, seninWib } from '../../lib/dw';
import { jamPendek, useUpahSaya } from '../../lib/dw-riwayat';
import { hariIniWib, labelTanggalPanjang } from '../../lib/tanggal-wib';
import { geserMinggu, labelMinggu } from '../../lib/upah-harian-api';

// "Upah mingguan" of a Pekerja Harian: Monday to Sunday, what each shift
// pays and the total. The server computes every amount; this only shows it.
export function UpahDw() {
  const seninIni = seninWib(hariIniWib());
  const [senin, setSenin] = useState(seninIni);
  const q = useUpahSaya(senin);
  const daring = useDaring();
  const d = q.data;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="judul-halaman text-ink">Upah mingguan</h1>

      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" aria-label="Minggu sebelumnya" className="size-11 shrink-0" onClick={() => setSenin(geserMinggu(senin, -1))}><CaretLeft size={18} aria-hidden /></Button>
        <p role="status" className="text-center text-base font-semibold text-ink">{labelMinggu(senin)}</p>
        <Button variant="outline" size="icon" aria-label="Minggu berikutnya" className="size-11 shrink-0" disabled={senin >= seninIni} onClick={() => setSenin(geserMinggu(senin, 1))}><CaretRight size={18} aria-hidden /></Button>
      </div>

      <StatusAsync
        status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Upah belum dapat dimuat.') : ''}
        cobaLagi={() => void q.refetch()}
        offline={!daring}
      >
        {() => d && (
          <>
            <Card className="flex flex-col gap-2">
              <p className="text-sm text-steel">Total upah</p>
              <p className="text-[32px] font-semibold leading-tight tracking-tight tabular-nums text-ink">{rupiahDw(d.total)}</p>
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate">
                <Badge variant={d.status_bayar === 'LUNAS' ? 'sukses' : 'tunggu'}>{d.status_bayar === 'LUNAS' ? 'Lunas' : 'Belum dibayar'}</Badge>
                <span>{d.shift_dibayar} shift dibayar</span>
              </div>
              {(d.menunggu_setuju ?? 0) > 0 && (
                <p className="text-sm text-slate">{d.menunggu_setuju} shift menunggu disetujui HR. Upahnya tampil setelah disetujui.</p>
              )}
              {d.catatan_bayar && <p className="text-sm text-slate">{d.catatan_bayar}</p>}
            </Card>

            {d.rincian.length === 0 ? (
              <Card role="status"><p className="text-sm text-steel">Tidak ada shift di minggu ini.</p></Card>
            ) : (
              <ol aria-label="Rincian per shift" className="flex flex-col gap-3">
                {d.rincian.map((r) => <BarisUpah key={r.ajuan_id} r={r} />)}
              </ol>
            )}

            <p className="text-sm text-steel">Lupa absen pulang tetap dibayar sesuai jam shift. Shift yang tidak hadir tidak dibayar.</p>
          </>
        )}
      </StatusAsync>
    </div>
  );
}

function BarisUpah({ r }: { r: DwUpahRincian }) {
  return (
    <li>
      <Card className="flex flex-col gap-1.5 p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-ink text-lg font-bold lg:text-xl">{labelTanggalPanjang(r.tgl)}</h2>
          <span className="ml-auto"><LencanaHadirSaya hadir={r.hadir} /></span>
        </div>
        <p className="text-sm text-slate">
          {r.posisi || labelDivisiDw(r.divisi)} · <span className="tabular-nums">{jamPendek(r.mulai)}–{jamPendek(r.selesai)}</span> · {r.jam} jam
        </p>
        {r.jumlah === null ? (
          // HR has not approved this shift yet: hours only, no amount.
          <div className="flex items-center justify-between gap-x-3 text-sm">
            <span className="min-w-0 text-slate">{r.dibayar ? 'Upah tampil setelah disetujui HR.' : 'Tidak dibayar'}</span>
            {r.dibayar && <Badge variant="tunggu">Menunggu disetujui</Badge>}
          </div>
        ) : r.dibayar ? (
          <div className="flex items-baseline justify-between gap-x-3 text-sm">
            <span className="min-w-0 text-slate">
              Tarif {rupiahDw(r.tarif ?? 0)}{(r.tambahan ?? 0) > 0 ? ` + tambahan ${rupiahDw(r.tambahan ?? 0)}` : ''}
            </span>
            <span className="shrink-0 text-base font-semibold tabular-nums text-ink">{rupiahDw(r.jumlah)}</span>
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-x-3 text-sm">
            <span className="min-w-0 font-medium text-coral-dark">Tidak dibayar</span>
            <span className={cn('shrink-0 tabular-nums text-steel line-through')}>{rupiahDw(r.jumlah)}</span>
          </div>
        )}
      </Card>
    </li>
  );
}
