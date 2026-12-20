import { useState } from 'react';
import { pesanError, type MetaHalaman } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { StatusAsync } from '../../komponen/StatusAsync';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';

// Who opened or downloaded employee personal data (GET /hris/kelola/jejak-akses).
// The server writes the rows; this screen only reads them. Owner and HR only:
// anyone else gets the server's 403 message.

export interface BarisJejakAkses {
  waktu: number;
  oleh: string;
  aksi: string;
  label: string;
  tentang: string;
  tentang_nama: string;
  jumlah: number | null;
  bulan: string | null;
  ip: string;
  perangkat: string;
}

const PER_HALAMAN = 25;

function waktu(ms: number): string {
  return new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
}

/** "Chrome di Android" from a user agent, enough to tell one device from another. */
export function namaPerangkat(ua: string): string {
  if (!ua) return 'Tidak diketahui';
  const peramban = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Peramban lain';
  const sistem = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return sistem ? `${peramban} di ${sistem}` : peramban;
}

function rincian(b: BarisJejakAkses): string {
  if (b.tentang_nama) return b.tentang_nama;
  if (b.bulan) return `Bulan ${b.bulan}`;
  if (b.jumlah !== null) return `${b.jumlah} orang`;
  return '-';
}

export function CatatanAkses() {
  const [page, setPage] = useState(1);
  const q = useQueryAman(['jejak-akses', String(page)], () =>
    klien.halaman<BarisJejakAkses[], MetaHalaman>(`/hris/kelola/jejak-akses?page=${page}&per_page=${PER_HALAMAN}`),
  );
  const baris = q.data?.data ?? [];
  const total = q.data?.meta?.total ?? 0;
  const jumlahHalaman = Math.max(1, Math.ceil(total / PER_HALAMAN));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="judul-halaman text-ink">Catatan akses data pribadi</h1>
        <p className="max-w-prose text-base text-steel">
          Siapa yang membuka atau mengunduh data pribadi karyawan (NIK, alamat, rekening, NPWP), kapan, dan dari perangkat apa.
          Catatan ini tidak bisa diubah atau dihapus.
        </p>
      </header>

      {q.isPending || q.isError ? (
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', (q.error as Error).message || 'Gagal memuat catatan akses.') : ''}
          cobaLagi={() => void q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : baris.length === 0 ? (
        <p role="status" className={`${cardVariants()} text-sm text-steel`}>Belum ada catatan akses.</p>
      ) : (
        <>
          <ul aria-label="Catatan akses" className="flex flex-col gap-3 md:hidden">
            {baris.map((b, i) => (
              <li key={`${b.waktu}-${i}`} className={`${cardVariants()} flex flex-col gap-1 text-sm`}>
                <span className="font-semibold text-ink">{b.oleh}</span>
                <span className="text-ink">{b.label}</span>
                <span className="text-slate">{rincian(b)}</span>
                <span className="text-xs text-steel">{waktu(b.waktu)} · {namaPerangkat(b.perangkat)}</span>
              </li>
            ))}
          </ul>
          <div className={`${cardVariants()} hidden p-0 md:block`}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Oleh</TableHead>
                  <TableHead>Aktivitas</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Perangkat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {baris.map((b, i) => (
                  <TableRow key={`${b.waktu}-${i}`}>
                    <TableCell className="whitespace-nowrap text-slate">{waktu(b.waktu)}</TableCell>
                    <TableCell className="font-medium text-ink">{b.oleh}</TableCell>
                    <TableCell>{b.label}</TableCell>
                    <TableCell>{rincian(b)}</TableCell>
                    <TableCell className="text-slate" title={b.ip ? `IP ${b.ip}` : undefined}>{namaPerangkat(b.perangkat)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {jumlahHalaman > 1 && (
            <nav aria-label="Halaman catatan" className="flex flex-wrap items-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 1 || q.isFetching} onClick={() => setPage((p) => p - 1)}>Sebelumnya</Button>
              <span className="text-sm text-steel">Halaman {page} dari {jumlahHalaman}</span>
              <Button variant="outline" size="sm" disabled={page >= jumlahHalaman || q.isFetching} onClick={() => setPage((p) => p + 1)}>Berikutnya</Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
