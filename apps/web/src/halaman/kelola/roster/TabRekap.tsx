import { Link } from 'react-router';
import type { DwOverview, RekapRoster } from '@laksamana/api';
import { Card } from '@/komponen/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { namaDw, ringkasDwDivisi } from '../../../lib/dw';
import { type AturHalaman, useHalamanLokal } from '../../../lib/halaman';
import { Paginasi } from '../../../komponen/Paginasi';

// Tab Rekap: hitungan per shift per kru. Murni tampil; query milik Roster.
export function TabRekap({ menunggu, gagal, salah, data, hal, total, sibuk, muatUlang, dw, divisiKunci, bulan }: {
  menunggu: boolean;
  gagal: boolean;
  salah: string;
  /** One page of crew; `total` counts the whole division. */
  data: RekapRoster | undefined;
  hal: AturHalaman;
  total: number;
  sibuk?: boolean;
  muatUlang: () => void;
  /** DW of the month and the names this division goes by; DW hours stay apart from crew. */
  dw?: DwOverview | null;
  divisiKunci?: (string | undefined)[];
  bulan?: string;
}) {
  const r = dw ? ringkasDwDivisi(dw.ajuan, divisiKunci ?? [], bulan) : null;
  const halDw = useHalamanLokal(r?.perOrang ?? [], bulan);
  if (menunggu || gagal || !data) {
    return (
      <StatusAsync
        status={menunggu ? 'memuat' : 'gagal'}
        kosong={false}
        salah={salah}
        cobaLagi={muatUlang}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
  }
  const bagianDw = dw && r && r.perOrang.length > 0 ? (
    <section aria-label="Jam DW" className="flex flex-col gap-2">
      <h2 className="text-ink text-lg font-bold lg:text-xl">Pekerja harian (DW) · {r.jam} jam · {r.perOrang.reduce((n, o) => n + o.shift, 0)} shift</h2>
      <div className="w-full max-w-full overflow-x-auto rounded-xl border border-hairline bg-canvas">
        <Table className="min-w-[24rem]">
          <TableHeader>
            <TableRow><TableHead>Daily Worker</TableHead><TableHead className="text-right">Shift</TableHead><TableHead className="text-right">Jam</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {halDw.tampil.map((o) => (
              <TableRow key={o.dwId}>
                <TableCell className="font-medium"><Link to={`/kelola/karyawan/dw/${o.dwId}`} className="hover:underline">{namaDw(dw.pekerja, o.dwId)}</Link></TableCell>
                <TableCell className="text-right">{o.shift}</TableCell>
                <TableCell className="text-right">{o.jam}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Paginasi {...halDw} satuan="DW" />
      <p className="text-xs text-steel">Jam shift DW yang disetujui, tanpa yang tidak hadir. Tidak dihitung ke jam kru di atas.</p>
    </section>
  ) : null;
  if (total === 0) {
    return (
      <div className="flex flex-col gap-4">
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada rekap bulan ini.</p>
        </Card>
        {bagianDw}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
    <div className="w-full max-w-full overflow-x-auto rounded-xl border border-hairline bg-canvas">
      <Table className="min-w-[40rem]">
        <TableHeader>
          <TableRow>
            <TableHead>Kru</TableHead>
            {(data.shift ?? []).map((s) => (
              <TableHead key={s.kode} className="text-right">{s.kode}</TableHead>
            ))}
            <TableHead className="text-right">Kerja</TableHead>
            <TableHead className="text-right">Libur</TableHead>
            <TableHead className="text-right">Kosong</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.kru.map((k) => (
            <TableRow key={k.user_id}>
              <TableCell className="font-medium">{k.nama}</TableCell>
              {(data?.shift ?? []).map((s) => (
                <TableCell key={s.kode} className="text-right">{k.per_shift[s.kode] ?? 0}</TableCell>
              ))}
              <TableCell className="text-right">{k.hari_kerja}</TableCell>
              <TableCell className="text-right">{k.hari_libur}</TableCell>
              <TableCell className="text-right">{k.kosong}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
    <Paginasi {...hal} total={total} satuan="kru" sibuk={sibuk} />
    {bagianDw}
    </div>
  );
}
