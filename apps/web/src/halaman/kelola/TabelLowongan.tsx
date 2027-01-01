import { Link } from 'react-router';
import type { Lowongan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { cn } from '@/lib/utils';
import { MenuAksi } from './dw/MenuAksi';
import { lamaranAktif, menuLowongan } from './KartuLowongan';
import { daftarBelumDiisi } from './kelengkapan-lowongan';
import { IkonStatusRekrutmen, labelStatusRekrutmen, TINT_STATUS_REKRUTMEN } from './rekrutmen-status';

const angka = 'text-right tabular-nums';
const tautan = 'font-semibold text-gold-deep hover:underline';

/** Every vacancy on one row. Fixed column widths, so a long title never moves the others. */
export function TabelLowongan({ lowongan, disorot, sibuk, lengkapi, ubah, duplikat, tutup, bagikan }: {
  lowongan: Lowongan[];
  disorot?: string;
  sibuk: boolean;
  lengkapi: (l: Lowongan) => void;
  ubah: (l: Lowongan) => void;
  duplikat: (l: Lowongan) => void;
  tutup: (l: Lowongan) => void;
  bagikan: (l: Lowongan) => void;
}) {
  return (
    <Table className="min-w-220 table-fixed [&_td]:py-3 [&_td]:align-middle">
      <TableHeader>
        <TableRow>
          <TableHead>Lowongan</TableHead>
          <TableHead className="w-28">Status</TableHead>
          <TableHead className="w-24 text-right">Menunggu</TableHead>
          <TableHead className="w-24 text-right">Pipeline</TableHead>
          <TableHead className="w-24 text-right">Diterima</TableHead>
          <TableHead className="w-60">Belum diisi</TableHead>
          <TableHead className="w-32"><span className="sr-only">Aksi</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lowongan.map((l) => {
          const id = encodeURIComponent(l.id);
          const belum = daftarBelumDiisi(l);
          return (
            <TableRow key={l.id} id={`lowongan-${l.id}`} className={cn(disorot === l.id && 'bg-surface-soft')}>
              <TableCell className="wrap-anywhere">
                <Link className="font-semibold text-ink hover:underline" to={`/kelola/rekrutmen/kebutuhan?buka=${encodeURIComponent(l.permintaan_id)}`}>{l.posisi}</Link>
                <p className="text-xs text-steel">
                  {l.kumpulan ? 'Tempat menyimpan CV' : `${l.divisi_nama || l.divisi || 'Divisi belum diisi'} · ${l.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan'}`}
                </p>
              </TableCell>
              <TableCell>
                <Badge variant="netral" className={TINT_STATUS_REKRUTMEN[l.status] ?? 'bg-steel-light text-ink'}>
                  <IkonStatusRekrutmen status={l.status} />
                  {labelStatusRekrutmen(l.status)}
                </Badge>
              </TableCell>
              <TableCell className={angka}>
                <Link aria-label={`${l.menunggu ?? 0} calon menunggu untuk ${l.posisi}`} className={tautan} to={`/kelola/rekrutmen/arsip?lowongan=${id}`}>{l.menunggu ?? 0}</Link>
              </TableCell>
              <TableCell className={angka}>
                <Link aria-label={`${lamaranAktif(l)} di Pipeline untuk ${l.posisi}`} className={tautan} to={`/kelola/rekrutmen/lamaran?lowongan=${id}`}>{lamaranAktif(l)}</Link>
              </TableCell>
              <TableCell className={angka}>{l.diterima ?? 0}/{l.jumlah ?? 0}</TableCell>
              <TableCell className="text-xs">
                {belum.length > 0
                  ? <span className="text-yellow-dark">{belum.join(', ')}</span>
                  : <span className="text-steel">{l.status === 'TUTUP' || l.kumpulan ? 'Tidak perlu' : 'Lengkap'}</span>}
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  {l.status === 'DRAF' && <Button size="sm" aria-label={`Lengkapi draf ${l.posisi}`} onClick={() => lengkapi(l)}>Lengkapi</Button>}
                  <MenuAksi
                    label={`Lainnya untuk ${l.posisi}`}
                    item={menuLowongan(l, { sibuk, ubah: () => ubah(l), duplikat: () => duplikat(l), tutup: () => tutup(l), bagikan: () => bagikan(l) })}
                  />
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
