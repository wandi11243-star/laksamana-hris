import type { ComponentProps } from 'react';
import type { DwAjuan, DwOverview } from '@laksamana/api';
import { Card } from '@/komponen/ui/card';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { Paginasi } from '../../../komponen/Paginasi';
import { useDaftarHalaman } from '../../../lib/daftar-halaman';
import { kelompokkanAjuan, KUNCI_DW } from '../../../lib/dw';
import { TabelPenugasan } from './TabelPenugasan';

// One page of assignments from the server, grouped like the full table.
export function PenugasanHalaman({ saring, kosong, data, ...aksi }: {
  saring: Record<string, string>;
  kosong: string;
  data: DwOverview;
} & Omit<ComponentProps<typeof TabelPenugasan>, 'hari' | 'data'>) {
  const { hal, q, baris, total } = useDaftarHalaman<DwAjuan>([...KUNCI_DW, 'penugasan'], '/dw/assignments', saring);
  if (q.isPending || q.isError) {
    return (
      <StatusAsync status={q.isPending ? 'memuat' : 'gagal'} kosong={false} salah="Penugasan DW belum dapat dimuat." cobaLagi={() => void q.refetch()} offline={!navigator.onLine}>
        {() => null}
      </StatusAsync>
    );
  }
  if (total === 0) return <Card asChild><p role="status" className="text-sm text-steel">{kosong}</p></Card>;
  return (
    <>
      <TabelPenugasan hari={kelompokkanAjuan(baris, data.permintaan, data.ajuan)} data={data} {...aksi} />
      <Paginasi {...hal} total={total} satuan="shift" sibuk={q.isFetching} />
    </>
  );
}
