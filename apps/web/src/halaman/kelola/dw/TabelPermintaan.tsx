import { Fragment, useState } from 'react';
import { CaretDown, CaretRight } from '@phosphor-icons/react';
import type { DwOverview, DwPermintaan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import {
  ajuanHidup, biayaSatuOrangDw, durasiJamDw, KUNCI_DW, labelDivisiDw, namaDw, rupiahDw, terpenuhiDw,
} from '../../../lib/dw';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { ChipDivisiDw } from './TabelPenugasan';
import { StatusDw } from './lencana';
import { MenuAksi, type AksiMenu } from './MenuAksi';
import { useDaftarHalaman } from '../../../lib/daftar-halaman';
import { Card } from '@/komponen/ui/card';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { Paginasi } from '../../../komponen/Paginasi';

// Requests as a table: date, division/position, hours, a fill bar (2/4),
// who asked, status. Detail and the less common actions sit behind the row.
export function TabelPermintaan({
  saring, data, tunjuk, tolak, batalkan, ubah, antre,
}: {
  /** Status and date range; the server returns one page of matching requests. */
  saring: Record<string, string>;
  data: DwOverview;
  tunjuk: (x: DwPermintaan) => void;
  tolak: (x: DwPermintaan) => void;
  batalkan: (x: DwPermintaan) => void;
  ubah: (x: DwPermintaan) => void;
  antre: (x: DwPermintaan) => void;
}) {
  const [terbuka, setTerbuka] = useState<Set<string>>(new Set());
  const { hal, q, baris, total } = useDaftarHalaman<DwPermintaan>([...KUNCI_DW, 'permintaan'], '/dw/requests', saring);
  const { peran, ajuan, pekerja, setting } = data;
  const hrd = peran.hrd === 1;
  const sentuh = (id: string) => setTerbuka((s) => {
    const g = new Set(s);
    if (g.has(id)) g.delete(id);
    else g.add(id);
    return g;
  });
  const kolom = 7;

  if (q.isPending || q.isError) {
    return (
      <StatusAsync status={q.isPending ? 'memuat' : 'gagal'} kosong={false} salah="Permintaan DW belum dapat dimuat." cobaLagi={() => void q.refetch()} offline={!navigator.onLine}>
        {() => null}
      </StatusAsync>
    );
  }
  if (total === 0) return <Card asChild><p role="status" className="text-sm text-steel">Belum ada permintaan DW di sini.</p></Card>;

  return (
    <div className="rounded-panel border border-hairline-soft bg-canvas shadow-panel">
      <table className="w-full border-collapse text-sm text-ink max-md:block">
        <thead className="text-left max-md:hidden">
          <tr className="border-b border-hairline">
            <th scope="col" className="w-20 px-3 py-2 text-xs font-medium text-steel md:w-auto">Tanggal</th>
            <th scope="col" className="px-2 py-2 text-xs font-medium text-steel">Divisi</th>
            <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Jam</th>
            <th scope="col" className="w-16 px-2 py-2 text-xs font-medium text-steel md:w-auto">Terisi</th>
            <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Peminta</th>
            <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Status</th>
            <th scope="col" className="w-24 px-1 py-2 text-xs font-medium text-steel md:w-auto"><span className="sr-only">Aksi</span></th>
          </tr>
        </thead>
        <tbody className="max-md:block">
          {baris.map((x) => {
            const dapat = terpenuhiDw(ajuan, x.id);
            const orang = ajuan.filter((a) => a.permintaanId === x.id && ajuanHidup(a));
            const milikku = hrd || peran.divisi.includes(x.divisi);
            const buka = terbuka.has(x.id);
            const persen = Math.min(100, Math.round((dapat / Math.max(1, x.jumlah)) * 100));
            const bisaTunjuk = hrd && (x.status === 'MENUNGGU' || (x.status === 'DISETUJUI' && dapat < x.jumlah));
            const menu: AksiMenu[] = [
              { id: 'detail', label: buka ? 'Tutup detail' : 'Detail', aksi: () => sentuh(x.id) },
              ...(hrd && x.status === 'MENUNGGU' ? [{ id: 'tolak', label: 'Tolak', bahaya: true, aksi: () => tolak(x) }] : []),
              ...(hrd && (x.status === 'DISETUJUI' || x.status === 'DITOLAK') ? [{ id: 'antre', label: 'Kembalikan ke antrean', aksi: () => antre(x) }] : []),
              ...(milikku && x.status === 'MENUNGGU' ? [{ id: 'ubah', label: 'Ubah', aksi: () => ubah(x) }] : []),
              ...(milikku && (x.status === 'MENUNGGU' || (hrd && x.status === 'DISETUJUI')) ? [{ id: 'batal', label: 'Batalkan', bahaya: true, aksi: () => batalkan(x) }] : []),
            ];
            return (
              <Fragment key={x.id}>
                <tr className="border-b border-hairline-soft max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:items-center max-md:gap-x-2 max-md:gap-y-0.5 max-md:px-3 max-md:py-1.5">
                  <td className="px-3 py-1.5 whitespace-nowrap max-md:col-start-1 max-md:row-start-1 max-md:min-w-0 max-md:overflow-hidden max-md:p-0">
                    <button type="button" aria-expanded={buka} aria-label={`Detail permintaan ${labelDivisiDw(x.divisi)} ${x.tgl}`} onClick={() => sentuh(x.id)} className="flex min-h-9 items-center gap-1 text-left">
                      {buka ? <CaretDown size={14} aria-hidden className="text-steel" /> : <CaretRight size={14} aria-hidden className="text-steel" />}
                      <span className="truncate text-sm">
                        <span className="md:hidden">{labelTanggalPanjang(x.tgl).replace(/^\w+, /, '').replace(/^(\d+ \S{3})\S* \d{4}$/, '$1')}</span>
                        <span className="max-md:hidden">{labelTanggalPanjang(x.tgl).replace(/^\w+, /, '')}</span>
                        <span className="text-steel md:hidden"> · {x.m}–{x.s}</span>
                      </span>
                    </button>
                  </td>
                  <td className="px-2 py-1.5 max-md:col-start-2 max-md:row-start-1 max-md:p-0">
                    <ChipDivisiDw divisi={x.divisi} />
                    <span className="ml-1 hidden text-slate md:inline">{x.posisi}</span>
                  </td>
                  <td className="hidden whitespace-nowrap px-3 py-1.5 md:table-cell">{x.m}–{x.s}<span className="text-steel"> · {durasiJamDw(x.m, x.s)} jam</span></td>
                  <td className="px-2 py-1.5 max-md:col-start-1 max-md:row-start-2 max-md:p-0">
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs font-semibold">{dapat}/{x.jumlah}</span>
                      <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded-full bg-hairline-soft md:w-20">
                        <span className={`block h-full ${dapat >= x.jumlah ? 'bg-teal-light' : 'bg-gold'}`} style={{ width: `${persen}%` }} />
                      </span>
                    </span>
                  </td>
                  <td className="hidden px-3 py-1.5 md:table-cell">{x.dibuatOleh}</td>
                  <td className="px-3 py-1.5 max-md:col-start-3 max-md:row-start-1 max-md:justify-self-end max-md:p-0"><StatusDw status={x.status} /></td>
                  <td className="px-1 py-1.5 max-md:col-span-2 max-md:col-start-2 max-md:row-start-2 max-md:p-0">
                    <span className="flex items-center justify-end gap-1">
                      {bisaTunjuk && <Button size="sm" className="min-h-10 px-3 md:min-h-9" onClick={() => tunjuk(x)}>Tunjuk orang</Button>}
                      <MenuAksi label={`Aksi permintaan ${labelDivisiDw(x.divisi)} ${x.tgl}`} item={menu} />
                    </span>
                  </td>
                </tr>
                {buka && (
                  <tr className="border-b border-hairline-soft bg-surface/60 max-md:block">
                    <td colSpan={kolom} className="px-3 py-2 max-md:block">
                      <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                        <div className="flex gap-2"><dt className="text-steel">Status</dt><dd><StatusDw status={x.status} /></dd></div>
                        <div className="flex gap-2"><dt className="text-steel">Posisi</dt><dd>{x.posisi || 'Bebas'} · {x.m}–{x.s}</dd></div>
                        <div className="flex gap-2"><dt className="text-steel">Diminta oleh</dt><dd>{x.dibuatOleh}</dd></div>
                        {x.catatan !== '' && <div className="flex gap-2"><dt className="text-steel">Keterangan</dt><dd>{x.catatan}</dd></div>}
                        {orang.length > 0 && <div className="flex gap-2"><dt className="text-steel">Orang</dt><dd>{orang.map((a) => namaDw(pekerja, a.dwId)).join(', ')}</dd></div>}
                        {x.usulan.length > 0 && <div className="flex gap-2"><dt className="text-steel">Usulan</dt><dd>{x.usulan.map((id) => namaDw(pekerja, id)).join(', ')}</dd></div>}
                        {x.putusNota !== '' && <div className="flex gap-2"><dt className="text-steel">Catatan HRD</dt><dd>{x.putusNota}</dd></div>}
                        {hrd && x.posisi !== '' && <div className="flex gap-2"><dt className="text-steel">Perkiraan biaya</dt><dd>{rupiahDw(biayaSatuOrangDw(setting, x.posisi, x.m, x.s) * Math.max(1, x.jumlah))}</dd></div>}
                      </dl>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <Paginasi {...hal} total={total} satuan="permintaan" sibuk={q.isFetching} className="px-3 py-2" />
    </div>
  );
}
