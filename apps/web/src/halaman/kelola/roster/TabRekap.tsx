import type { RekapRoster } from '@laksamana/api';
import { Card } from '@/komponen/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { StatusAsync } from '../../../komponen/StatusAsync';

// Tab Rekap: hitungan per shift per kru. Murni tampil; query milik Roster.
export function TabRekap({ menunggu, gagal, salah, data, muatUlang }: {
  menunggu: boolean;
  gagal: boolean;
  salah: string;
  data: RekapRoster | undefined;
  muatUlang: () => void;
}) {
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
  if (data.kru.length === 0) {
    return (
      <Card asChild>
        <p role="status" className="text-sm text-steel">Belum ada rekap bulan ini.</p>
      </Card>
    );
  }
  return (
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
  );
}
