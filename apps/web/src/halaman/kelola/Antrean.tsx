import { useMemo, useState } from 'react';
import {
  getCoreRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { flexRender } from '@tanstack/react-table/flex-render';
import { Button, Dialog, DialogTrigger, Heading, Modal } from 'react-aria-components';
import { humanAlasan, humanCuriga, pesanError, type QueueItem } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { pratinjauTerlindungi } from '../../lib/unduh';
import { LencanaStatus } from '../../komponen/LencanaStatus';
import { Pilih } from '../../komponen/Pilih';
import { StatusAsync } from '../../komponen/StatusAsync';

const bantu = legacyCreateColumnHelper<QueueItem>();

/** Face verdict per punch so HR never approves a stranger blind. */
function teksWajah(item: QueueItem): string {
  if (item.skor_wajah === null || item.skor_wajah === undefined) return 'Wajah: belum diperiksa';
  return `Wajah: ${item.wajah_ok ? 'cocok' : 'tidak cocok'} (${item.skor_wajah.toFixed(4)})`;
}

// "1 j 20 m" for 80, "8 j" for 480, "20 m" for 20.
function formatKurang(menit: number): string {
  const m = Math.max(0, Math.round(menit));
  if (m < 60) return `${m} m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} j` : `${h} j ${r} m`;
}

/** Lateness, early leave, and suspicion flags: text first, never color-only. */
function TandaKetukan({ item }: { item: QueueItem }) {
  const telat = Math.round(item.telat_menit ?? 0);
  const curiga = humanCuriga(item.curiga);
  if (telat <= 0 && item.pulang_awal !== true && curiga === '') return null;
  return (
    <p className="mt-1 flex flex-wrap gap-1">
      {telat > 0 && <span className="lencana lencana-tunggu">Telat {telat} mnt</span>}
      {item.pulang_awal === true && <span className="lencana lencana-info">Pulang awal (kurang {formatKurang(item.kurang_menit ?? 0)})</span>}
      {curiga !== '' && <span className="lencana lencana-info whitespace-normal">Curiga: {curiga}</span>}
    </p>
  );
}

function KartuAntrean({ item, putuskan }: { item: QueueItem; putuskan: (item: QueueItem) => void }) {
  return (
    <li className="kartu">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{item.nama} · {item.divisi}</p>
        <LencanaStatus status={item.status} />
      </div>
      <p className="mt-1 text-xs text-steel">
        {item.tanggal_kerja} · {item.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {item.jam} · {humanAlasan(item.alasan_antrean)}
      </p>
      <p className="mt-1 text-xs text-steel">{teksWajah(item)}</p>
      <TandaKetukan item={item} />
      {item.alasan_kru !== '' && <p className="mt-1 text-sm text-ink">Catatan kru: {item.alasan_kru}</p>}
      <button
        type="button"
        onClick={() => putuskan(item)}
        className="btn btn-primer mt-2 w-full"
      >
        Putuskan
      </button>
    </li>
  );
}

export function Antrean() {
  const daftar = useQueryAman(['antrean'], () => klien.get<QueueItem[]>('/hris/queue'));
  const [cari, setCari] = useState('');
  const [alasan, setAlasan] = useState('');
  const [dipilih, setDipilih] = useState<QueueItem | null>(null);
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);

  const baris = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (daftar.data ?? []).filter(
      (k) =>
        (alasan === '' || (k.alasan_antrean as string[]).includes(alasan)) &&
        (q === '' ||
          k.nama.toLowerCase().includes(q) ||
          k.divisi.toLowerCase().includes(q) ||
          k.tanggal_kerja.includes(q)),
    );
  }, [daftar.data, cari, alasan]);

  const kolom = useMemo(
    () => [
      bantu.accessor('nama', { header: 'Nama' }),
      bantu.accessor('divisi', { header: 'Divisi' }),
      bantu.accessor('tanggal_kerja', { header: 'Tanggal' }),
      bantu.accessor('jam', { header: 'Jam' }),
      bantu.accessor('arah', { header: 'Arah', cell: (c) => (c.getValue() === 'MASUK' ? 'Masuk' : 'Pulang') }),
      bantu.accessor('alasan_antrean', { header: 'Alasan', cell: (c) => humanAlasan(c.getValue()) }),
      bantu.display({ id: 'tanda', header: 'Tanda', cell: (c) => <TandaKetukan item={c.row.original} /> }),
      bantu.display({ id: 'wajah', header: 'Wajah', cell: (c) => teksWajah(c.row.original) }),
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
            className="btn btn-primer"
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
    data: baris,
    columns: kolom as unknown as LegacyColumnDef<QueueItem>[],
    getCoreRowModel: getCoreRowModel(),
  });

  const putuskan = async (status: 'VALID' | 'DITOLAK', tutup: () => void) => {
    if (!dipilih) return;
    if (status === 'DITOLAK' && nota.trim() === '') {
      setSalah('Penolakan wajib disertai nota.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/punches/${dipilih.id}/decision`, {
        status,
        nota: nota.trim() === '' ? undefined : nota.trim(),
        berubah: dipilih.berubah,
      });
      setDipilih(null);
      tutup();
      void daftar.refetch();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'already_decided')) {
        setSalah('Sudah diputus orang lain. Daftar dimuat ulang.');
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

  const lihatFoto = async (item: QueueItem) => {
    if (!item.ada_foto || !item.foto_url) return;
    setSalah('');
    try {
      const url = await pratinjauTerlindungi(item.foto_url);
      setFoto({ url, nama: `${item.nama}-${item.tanggal_kerja}` });
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dimuat.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Antrean absen</h1>
      <div className="flex flex-col gap-2 md:flex-row">
        <input
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari nama, divisi, tanggal"
          aria-label="Cari antrean"
          className="input-teks flex-1"
        />
        <Pilih
          label="Alasan"
          nilai={alasan}
          ubah={setAlasan}
          opsi={[
            { kunci: '', label: 'Semua alasan' },
            { kunci: 'LUAR_AREA', label: 'Luar area' },
            { kunci: 'TANPA_SHIFT', label: 'Tanpa shift' },
            { kunci: 'HARI_LIBUR', label: 'Hari libur' },
            { kunci: 'LUAR_SHIFT', label: 'Luar shift' },
            { kunci: 'WAJAH', label: 'Wajah' },
            { kunci: 'WAJAH_KOSONG', label: 'Wajah kosong' },
            { kunci: 'TANPA_MASUK', label: 'Pulang tanpa masuk' },
          ]}
        />
      </div>

      {salah !== '' && !dipilih && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat antrean.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : baris.length === 0 ? (
        <p role="status" className="kartu text-sm text-steel">
          Antrean kosong. Semua absen sudah diputus.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {baris.map((k) => (
              <KartuAntrean
                key={k.id}
                item={k}
                putuskan={(item) => {
                  setSalah('');
                  setNota('');
                  setDipilih(item);
                }}
              />
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border border-hairline bg-canvas md:block">
            <table className="w-full border-collapse text-sm text-ink">
              <thead>
                {tabel.getHeaderGroups().map((g) => (
                  <tr key={g.id}>
                    {g.headers.map((h) => (
                      <th key={h.id} className="border-b border-hairline-soft px-3 py-2 text-left font-semibold text-steel">
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {tabel.getRowModel().rows.map((r) => (
                  <tr key={r.id} className="border-b border-hairline-soft">
                    {r.getVisibleCells().map((c) => (
                      <td key={c.id} className="px-3 py-2">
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
          <Dialog aria-label="Putuskan absen" className="kartu w-full max-w-md">
            {({ close }) => (
              <div className="flex flex-col gap-3">
                <Heading className="text-lg font-medium tracking-tight text-ink">Putuskan absen</Heading>
                {dipilih && (
                  <p className="text-sm text-steel">
                    {dipilih.nama} · {dipilih.tanggal_kerja} {dipilih.jam} · {humanAlasan(dipilih.alasan_antrean)}
                  </p>
                )}
                {dipilih && <p className="text-sm text-steel">{teksWajah(dipilih)}</p>}
                {dipilih && <TandaKetukan item={dipilih} />}
                {dipilih?.ada_foto && (
                  <Button
                    onPress={() => {
                      if (dipilih) void lihatFoto(dipilih);
                    }}
                    className="btn btn-sekunder w-full"
                  >
                    Lihat foto
                  </Button>
                )}
                <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                  Nota (wajib bila menolak)
                  <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} className="input-teks" />
                </label>
                {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
                <div className="flex gap-2">
                  <Button
                    onPress={() => void putuskan('VALID', close)}
                    isDisabled={sibuk}
                    className="btn btn-primer flex-1 disabled:opacity-60"
                  >
                    Setujui
                  </Button>
                  <Button
                    onPress={() => void putuskan('DITOLAK', close)}
                    isDisabled={sibuk}
                    className="btn btn-sekunder flex-1 disabled:opacity-60"
                  >
                    Tolak
                  </Button>
                </div>
                <Button onPress={close} className="btn btn-sekunder w-full">
                  Batal
                </Button>
              </div>
            )}
          </Dialog>
        </Modal>
      </DialogTrigger>

      {foto && (
        <div role="dialog" aria-label={`Foto ${foto.nama}`} className="fixed inset-0 grid place-items-center bg-black/70 p-4" onClick={() => {
          URL.revokeObjectURL(foto.url);
          setFoto(null);
        }}>
          <img src={foto.url} alt={`Foto absen ${foto.nama}`} className="max-h-full max-w-full rounded" />
        </div>
      )}
    </div>
  );
}
