import { useState } from 'react';
import {
  pesanError,
  type AktivitasRosterResponse,
  type Divisi,
  type MetaHalaman,
  type RiwayatRosterResponse,
  type RosterEventItem,
  type RosterSimpanItem,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';
import { TabHub } from '../../komponen/TabHub';
import { TAB_JADWAL } from '../../komponen/hubKelola';

// Aktivitas roster (mockup 04): Kepala Divisi publish their roster
// directly, so HR follows every save here instead of approving it. One card
// per save; its cell changes load on demand by simpan_id.

function bulanIni() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function teksSel(sel: RosterEventItem['sel_lama']) {
  if (!sel) return 'Belum diatur';
  if (sel.libur) return `${sel.nama || sel.kode} · Libur`;
  const mulai = sel.mulai || sel.m || '';
  const selesai = sel.selesai || sel.s || '';
  return `${sel.nama || sel.kode}${mulai && selesai ? ` · ${mulai}–${selesai}` : ''}`;
}

function Simpanan({ item }: { item: RosterSimpanItem }) {
  const [buka, setBuka] = useState(false);
  const detail = useQueryAman(
    ['roster-aktivitas-detail', item.id],
    () =>
      klien.halaman<RiwayatRosterResponse['data'], MetaHalaman>(
        `/hris/kelola/roster/riwayat?simpan_id=${encodeURIComponent(item.id)}&per_page=100`,
      ),
    { enabled: buka },
  );
  return (
    <article className={cardVariants()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-ink">
            {item.aktor} <span className="font-normal text-steel">· {item.peran === 'HR' ? 'HR' : 'Kepala Divisi'}</span>
          </h2>
          <p className="mt-1 text-sm text-steel">
            {item.divisi.join(', ')} · {item.tanggal_dari}–{item.tanggal_sampai}
          </p>
          <p className="mt-1 text-sm font-medium text-ink">{item.jumlah_berubah} sel diubah</p>
          {item.catatan && <p className="mt-2 text-sm text-steel">Catatan: {item.catatan}</p>}
          <time className="mt-1 block text-xs text-steel" dateTime={new Date(item.waktu).toISOString()}>
            {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
        </div>
        <Button variant="outline" onClick={() => setBuka((v) => !v)} aria-expanded={buka}>
          {buka ? 'Tutup rincian' : 'Buka rincian'}
        </Button>
      </div>
      {buka && (
        <div className="mt-4">
          {detail.isPending || detail.isError ? (
            <StatusAsync
              status={detail.isPending ? 'memuat' : 'gagal'}
              kosong={false}
              salah={detail.error ? pesanError((detail.error as { code?: string }).code ?? '', 'Gagal memuat rincian simpanan.') : ''}
              cobaLagi={() => void detail.refetch()}
              offline={!navigator.onLine}
            >{() => null}</StatusAsync>
          ) : detail.data.data.event.length === 0 ? (
            <p role="status" className="text-sm text-steel">Tidak ada rincian perubahan pada simpanan ini.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kru · Tanggal</TableHead>
                  <TableHead>Sebelum</TableHead>
                  <TableHead>Sesudah</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.data.data.event.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <span className="font-medium">{e.nama}</span>
                      <span className="block text-xs text-steel">{e.tanggal_kerja}</span>
                    </TableCell>
                    <TableCell>{teksSel(e.sel_lama)}</TableCell>
                    <TableCell>{teksSel(e.sel_baru)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
    </article>
  );
}

export function AktivitasRoster() {
  const [bulan, setBulan] = useState(bulanIni);
  const [divisi, setDivisi] = useState('');
  const [peran, setPeran] = useState('');
  const [page, setPage] = useState(1);
  const today = useQueryAman(['today'], () => klien.get<{ lingkup: string }>('/hris/me/today'));
  const divisiQ = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const daftar = useQueryAman(['roster-aktivitas', bulan, divisi, peran, String(page)], () => {
    const q = new URLSearchParams({ bulan, page: String(page), per_page: '10' });
    if (divisi) q.set('divisi', divisi);
    if (peran) q.set('peran', peran);
    return klien.halaman<AktivitasRosterResponse['data'], MetaHalaman>(`/hris/kelola/roster/aktivitas?${q}`);
  });
  const ubahFilter = (f: () => void) => {
    f();
    setPage(1);
  };
  const simpan = daftar.data?.data.simpan ?? [];
  const meta = daftar.data?.meta;
  const galat = daftar.error as { status?: number; message?: string; code?: string } | null;
  const salah =
    galat?.status === 403
      ? galat.message ?? 'Akses aktivitas roster hanya untuk Admin HRIS.'
      : daftar.error
        ? pesanError(galat?.code ?? '', galat?.message ?? 'Gagal memuat aktivitas roster.')
        : 'Gagal memuat akses pengguna.';

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Aktivitas roster</h1>
        <p className="mt-1 text-sm text-steel">Roster terbit langsung. HR memantau di sini, tanpa persetujuan.</p>
      </div>
      <TabHub label="Sub-bagian jadwal" tab={TAB_JADWAL} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Label>
          Bulan
          <Input type="month" value={bulan} onChange={(e) => ubahFilter(() => setBulan(e.target.value))} />
        </Label>
        <Label>
          Divisi
          <NativeSelect value={divisi} onChange={(e) => ubahFilter(() => setDivisi(e.target.value))}>
            <option value="">Semua divisi</option>
            {(divisiQ.data ?? [])
              .filter((d) => d.jenis === 'shift')
              .map((d) => (
                <option key={d.kode} value={d.kode}>{d.nama}</option>
              ))}
          </NativeSelect>
        </Label>
        <Label>
          Peran
          <NativeSelect value={peran} onChange={(e) => ubahFilter(() => setPeran(e.target.value))}>
            <option value="">Semua peran</option>
            <option value="HR">HR</option>
            <option value="KEPALA">Kepala Divisi</option>
          </NativeSelect>
        </Label>
      </div>
      {today.isPending || today.isError || daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={today.isPending || daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={salah}
          cobaLagi={() => {
            void today.refetch();
            void daftar.refetch();
          }}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : simpan.length === 0 ? (
        <Card role="status" className="text-sm text-steel">Belum ada simpanan roster pada filter ini.</Card>
      ) : (
        <div className="flex flex-col gap-3">
          {simpan.map((item) => (
            <Simpanan key={item.id} item={item} />
          ))}
        </div>
      )}
      {meta && (
        <nav aria-label="Halaman aktivitas roster" className="flex items-center justify-between gap-3">
          <Button variant="outline" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
            Sebelumnya
          </Button>
          <p className="text-sm text-steel">Halaman {meta.page} · {meta.total} simpanan</p>
          <Button variant="outline" onClick={() => setPage((p) => p + 1)} disabled={meta.page * meta.per_page >= meta.total}>
            Berikutnya
          </Button>
        </nav>
      )}
    </div>
  );
}
