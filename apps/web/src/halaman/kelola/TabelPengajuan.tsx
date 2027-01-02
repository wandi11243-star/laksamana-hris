import { Link } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { cn } from '@/lib/utils';
import { MenuAksi } from './dw/MenuAksi';
import { LencanaMendesak } from './level-rekrutmen';
import {
  aksiUtama, JamProses, keteranganPengajuan, lamaranAktif, menuPengajuan, perluDilakukan, posisiPengajuan, StatusPengajuan, terisiPengajuan,
  type AksiPengajuan, type Pengajuan,
} from './pengajuan';

const angka = 'text-right tabular-nums';
const tautan = 'font-semibold text-gold-deep hover:underline';

/** Every position on one row. Fixed column widths, so a long title never moves the others. */
export function TabelPengajuan({ isi, disorot, aksi }: { isi: Pengajuan[]; disorot?: string; aksi: AksiPengajuan }) {
  return (
    <Table className="min-w-240 table-fixed [&_td]:py-3 [&_td]:align-middle">
      <TableHeader>
        <TableRow>
          <TableHead>Posisi</TableHead>
          <TableHead className="w-44">Status</TableHead>
          <TableHead className="w-20 text-right">Terisi</TableHead>
          <TableHead className="w-24 text-right">Menunggu</TableHead>
          <TableHead className="w-20 text-right">Pipeline</TableHead>
          <TableHead className="w-60">Yang perlu dilakukan</TableHead>
          <TableHead className="w-36"><span className="sr-only">Aksi</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {isi.map((p) => {
          const { m, l } = p;
          const posisi = posisiPengajuan(p);
          const id = l && encodeURIComponent(l.id);
          const perlu = perluDilakukan(p);
          const utama = aksiUtama(p, aksi);
          return (
            <TableRow key={p.id} id={l && `lowongan-${l.id}`} className={cn(l && disorot === l.id && 'bg-surface-soft')}>
              <TableCell className="wrap-anywhere">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {m
                    ? <button type="button" className="cursor-pointer text-left font-semibold text-ink hover:underline" onClick={() => aksi.detail(m)}>{posisi}</button>
                    : <span className="font-semibold text-ink">{posisi}</span>}
                  <LencanaMendesak mendesak={m?.mendesak} />
                </div>
                <p className="text-xs text-steel">{keteranganPengajuan(p)}</p>
              </TableCell>
              <TableCell>
                <StatusPengajuan p={p} />
                <JamProses p={p} />
              </TableCell>
              <TableCell className={angka}>{l?.kumpulan ? '–' : terisiPengajuan(p)}</TableCell>
              <TableCell className={angka}>
                {l ? <Link aria-label={`${l.menunggu ?? 0} calon menunggu untuk ${posisi}`} className={tautan} to={`/kelola/rekrutmen/arsip?lowongan=${id}`}>{l.menunggu ?? 0}</Link> : '–'}
              </TableCell>
              <TableCell className={angka}>
                {l ? <Link aria-label={`${lamaranAktif(l)} di Pipeline untuk ${posisi}`} className={tautan} to={`/kelola/rekrutmen/lamaran?lowongan=${id}`}>{lamaranAktif(l)}</Link> : '–'}
              </TableCell>
              <TableCell className={cn('text-xs wrap-anywhere', perlu.penting ? 'text-yellow-dark' : 'text-steel')}>{perlu.teks}</TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  {utama && (
                    <Button size="sm" variant={utama.utama ? 'default' : 'outline'} aria-label={`${utama.label} ${posisi}`} onClick={utama.jalan}>
                      {utama.label}
                    </Button>
                  )}
                  <MenuAksi label={`Lainnya untuk ${posisi}`} item={menuPengajuan(p, aksi)} />
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
