import { useMemo, useState } from 'react';
import {
  getCoreRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { flexRender } from '@tanstack/react-table/flex-render';
import { pesanError, type Pengajuan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/komponen/ui/dialog';
import { Label } from '@/komponen/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { unduhTerlindungi } from '../../lib/unduh';
import { LencanaStatus } from '../../komponen/LencanaStatus';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { Pilih } from '../../komponen/Pilih';
import { StatusAsync } from '../../komponen/StatusAsync';

const bantu = legacyCreateColumnHelper<Pengajuan>();

export function PengajuanKelola() {
  const [tahap, setTahap] = useState('MENUNGGU');
  const daftar = useQueryAman(['kelola-pengajuan', tahap], () =>
    klien.get<Pengajuan[]>(`/hris/requests${tahap === '' ? '' : `?status=${tahap}`}`),
  );
  const [dipilih, setDipilih] = useState<Pengajuan | null>(null);
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const cegah = useTanyaBuang(dipilih !== null, nota.trim() !== '', sibuk, () => setDipilih(null));

  const kolom = useMemo(
    () => [
      bantu.accessor('nama', { header: 'Nama' }),
      bantu.accessor('jenis', { header: 'Jenis' }),
      bantu.accessor('tgl_mulai', { header: 'Mulai' }),
      bantu.accessor('tgl_selesai', { header: 'Selesai' }),
      bantu.accessor('status', { header: 'Status', cell: (c) => <LencanaStatus status={c.getValue()} /> }),
      bantu.display({
        id: 'aksi',
        header: 'Aksi',
        cell: (c) => (
          <Button
            size="sm"
            onClick={() => {
              setSalah('');
              setNota('');
              setDipilih(c.row.original);
            }}
          >
            Putuskan
          </Button>
        ),
      }),
    ],
    [],
  );

  // Mixed accessor/display columns: v9 types the array union, the table
  // takes unknown values. One contained cast; cells render defensively.
  const tabel = useLegacyTable({
    data: daftar.data ?? [],
    columns: kolom as unknown as LegacyColumnDef<Pengajuan>[],
    getCoreRowModel: getCoreRowModel(),
  });

  // Clearing `dipilih` closes the dialog (it is controlled by it).
  const putuskan = async (status: 'DISETUJUI' | 'DITOLAK') => {
    if (!dipilih) return;
    if (status === 'DITOLAK' && nota.trim() === '') {
      setSalah('Penolakan wajib disertai nota.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/requests/${dipilih.id}/decision`, {
        status,
        nota: nota.trim() === '' ? undefined : nota.trim(),
      });
      setDipilih(null);
      void daftar.refetch();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'already_decided')) {
        setSalah('Sudah diputus. Daftar dimuat ulang.');
        setDipilih(null);
        void daftar.refetch();
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan keputusan.');
    } finally {
      setSibuk(false);
    }
  };

  const unduh = async (item: Pengajuan) => {
    setSalah('');
    try {
      await unduhTerlindungi(`/hris/requests/${item.id}/lampiran`, item.lampiran_nama ?? `lampiran-${item.id}`);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Lampiran gagal dimuat.');
    }
  };

  const kartu = (p: Pengajuan) => (
    <li key={p.id} className={cardVariants()}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
          <p className="mt-0.5 truncate text-xs text-steel">{p.jenis}</p>
        </div>
        <LencanaStatus status={p.status} />
      </div>
      <p className="mt-2 text-xs text-steel">{p.tgl_mulai}–{p.tgl_selesai}</p>
      {p.alasan !== '' && <p className="mt-1 text-sm text-ink">{p.alasan}</p>}
      <div className="mt-3 flex gap-2">
        {p.ada_lampiran && (
          <Button variant="outline" onClick={() => void unduh(p)} className="flex-1">
            Unduh bukti
          </Button>
        )}
        <Button
          onClick={() => {
            setSalah('');
            setNota('');
            setDipilih(p);
          }}
          className="flex-1"
        >
          Putuskan
        </Button>
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Persetujuan pengajuan</h1>
      <Pilih
        label="Tahap"
        nilai={tahap}
        ubah={setTahap}
        opsi={[
          { kunci: '', label: 'Semua' },
          { kunci: 'MENUNGGU', label: 'Menunggu Kadiv' },
          { kunci: 'MENUNGGU_HRD', label: 'Menunggu HRD' },
          { kunci: 'DISETUJUI', label: 'Disetujui' },
          { kunci: 'DITOLAK', label: 'Ditolak' },
          { kunci: 'DIBATALKAN', label: 'Dibatalkan' },
        ]}
      />
      {salah !== '' && !dipilih && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat pengajuan.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Tidak ada pengajuan pada tahap ini.
          </p>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">{(daftar.data ?? []).map(kartu)}</ul>
          <Table bingkai="hidden md:block">
            <TableHeader>
              {tabel.getHeaderGroups().map((g) => (
                <TableRow key={g.id}>
                  {g.headers.map((h) => (
                    <TableHead key={h.id}>{flexRender(h.column.columnDef.header, h.getContext())}</TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {tabel.getRowModel().rows.map((r) => (
                <TableRow key={r.id}>
                  {r.getVisibleCells().map((c) => (
                    <TableCell key={c.id}>{flexRender(c.column.columnDef.cell, c.getContext())}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}

      {/* A tap outside does not close it: a typed nota would be lost. Busy
          blocks Escape/Batal until the request finishes. Size follows the
          Kelola center pattern (36rem short form) via the dialog token. */}
      <Dialog
        isOpen={dipilih !== null}
        onOpenChange={(buka) => {
          if (!buka) cegah.mintaTutup();
        }}
        isDismissable={false}
        isKeyboardDismissDisabled={sibuk}
        tombolTutup={false}
        className="flex w-[min(36rem,calc(100vw-3rem))] flex-col gap-3"
      >
        <DialogHeader className="pr-0">
          <DialogTitle>Putuskan pengajuan</DialogTitle>
          {dipilih && (
            <DialogDescription>
              {dipilih.nama} · {dipilih.jenis} {dipilih.tgl_mulai}–{dipilih.tgl_selesai} · {dipilih.alasan}
            </DialogDescription>
          )}
        </DialogHeader>
        <Label>
          Nota (wajib bila menolak)
          <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
        </Label>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <div className="flex gap-2">
          <Button onClick={() => void putuskan('DISETUJUI')} disabled={sibuk} className="flex-1">
            Setujui
          </Button>
          <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk} className="flex-1">
            Tolak
          </Button>
        </div>
        {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
        <DialogClose className="w-full" disabled={sibuk}>Batal</DialogClose>
      </Dialog>
    </div>
  );
}
