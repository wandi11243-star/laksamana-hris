import { useMemo, useState } from 'react';
import {
  getCoreRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { flexRender } from '@tanstack/react-table/flex-render';
import { Button, Dialog, DialogTrigger, Heading, Modal } from 'react-aria-components';
import { pesanError, type Pengajuan } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { unduhTerlindungi } from '../../lib/unduh';
import { LencanaStatus } from '../../komponen/LencanaStatus';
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
          <button
            type="button"
            onClick={() => {
              setSalah('');
              setNota('');
              setDipilih(c.row.original);
            }}
            className="min-h-11 rounded bg-emas px-3 text-sm font-semibold text-white"
          >
            Putuskan
          </button>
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

  const putuskan = async (status: 'DISETUJUI' | 'DITOLAK', tutup: () => void) => {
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
      tutup();
      void daftar.refetch();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'already_decided')) {
        setSalah('Sudah diputus. Daftar dimuat ulang.');
        setDipilih(null);
        tutup();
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
    <li key={p.id} className="rounded border border-garis bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{p.nama} · {p.jenis}</p>
        <LencanaStatus status={p.status} />
      </div>
      <p className="mt-1 text-xs text-bisik">{p.tgl_mulai}–{p.tgl_selesai} · {p.alasan}</p>
      <div className="mt-2 flex gap-2">
        {p.ada_lampiran && (
          <button type="button" onClick={() => void unduh(p)} className="min-h-11 flex-1 rounded border border-garis px-3 text-sm font-medium text-emas">
            Unduh bukti
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setSalah('');
            setNota('');
            setDipilih(p);
          }}
          className="min-h-11 flex-1 rounded bg-emas px-3 text-sm font-semibold text-white"
        >
          Putuskan
        </button>
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Persetujuan pengajuan</h1>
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
      {salah !== '' && !dipilih && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat pengajuan.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">
          Tidak ada pengajuan pada tahap ini.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">{(daftar.data ?? []).map(kartu)}</ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                {tabel.getHeaderGroups().map((g) => (
                  <tr key={g.id}>
                    {g.headers.map((h) => (
                      <th key={h.id} className="border-b border-garis px-2 py-2 text-left font-semibold">
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {tabel.getRowModel().rows.map((r) => (
                  <tr key={r.id} className="border-b border-garis">
                    {r.getVisibleCells().map((c) => (
                      <td key={c.id} className="px-2 py-2">
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <DialogTrigger
        isOpen={dipilih !== null}
        onOpenChange={(buka) => {
          if (!buka) setDipilih(null);
        }}
      >
        <div aria-hidden className="hidden" />
        <Modal className="fixed inset-0 grid place-items-center bg-black/40 p-4">
          <Dialog aria-label="Putuskan pengajuan" className="w-full max-w-md rounded bg-white p-4">
            {({ close }) => (
              <div className="flex flex-col gap-3">
                <Heading className="text-lg font-bold">Putuskan pengajuan</Heading>
                {dipilih && (
                  <p className="text-sm text-bisik">
                    {dipilih.nama} · {dipilih.jenis} {dipilih.tgl_mulai}–{dipilih.tgl_selesai} · {dipilih.alasan}
                  </p>
                )}
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Nota (wajib bila menolak)
                  <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} className="rounded border border-garis px-3 py-2 font-normal" />
                </label>
                {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
                <div className="flex gap-2">
                  <Button
                    onPress={() => void putuskan('DISETUJUI', close)}
                    isDisabled={sibuk}
                    className="min-h-11 flex-1 rounded bg-valid px-3 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    Setujui
                  </Button>
                  <Button
                    onPress={() => void putuskan('DITOLAK', close)}
                    isDisabled={sibuk}
                    className="min-h-11 flex-1 rounded bg-ditolak px-3 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    Tolak
                  </Button>
                </div>
                <Button onPress={close} className="min-h-11 rounded border border-garis px-3 text-sm font-medium">
                  Batal
                </Button>
              </div>
            )}
          </Dialog>
        </Modal>
      </DialogTrigger>
    </div>
  );
}
