import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCoreRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { flexRender } from '@tanstack/react-table/flex-render';
import { humanAlasan, humanCuriga, pesanError, type LokasiAbsen, type QueueItem } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { Textarea } from '@/komponen/ui/textarea';
import { DialogFoto } from '../../komponen/DialogFoto';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { pratinjauTerlindungi } from '../../lib/unduh';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LencanaStatus } from '../../komponen/LencanaStatus';
import { LembarBawah } from '../../komponen/LembarBawah';
import { Peta } from '../../komponen/Peta';
import { Pilih } from '../../komponen/Pilih';
import { StatusAsync } from '../../komponen/StatusAsync';

const bantu = legacyCreateColumnHelper<QueueItem>();

/** Face verdict per punch so HR never approves a stranger blind. */
function teksWajah(item: QueueItem): string {
  if (item.skor_wajah === null || item.skor_wajah === undefined) return 'Wajah: belum diperiksa';
  return `Wajah: ${item.wajah_ok ? 'cocok' : 'tidak cocok'} (${item.skor_wajah.toFixed(4)})`;
}

// "1 j 20 mnt" for 80, "8 j" for 480, "20 mnt" for 20.
function formatKurang(menit: number): string {
  const m = Math.max(0, Math.round(menit));
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} j` : `${h} j ${r} mnt`;
}

/** Lateness, early leave, and suspicion flags: text first, never color-only. */
function TandaKetukan({ item }: { item: QueueItem }) {
  const telat = Math.round(item.telat_menit ?? 0);
  const curiga = humanCuriga(item.curiga);
  if (telat <= 0 && item.pulang_awal !== true && curiga === '') return null;
  return (
    <p className="mt-1 flex flex-wrap gap-1">
      {telat > 0 && <Badge variant="tunggu">Telat {telat} mnt</Badge>}
      {item.pulang_awal === true && <Badge variant="info">Pulang awal (kurang {formatKurang(item.kurang_menit ?? 0)})</Badge>}
      {curiga !== '' && <Badge variant="info" className="whitespace-normal">Curiga: {curiga}</Badge>}
    </p>
  );
}

// Nearest active site by straight-line distance (the server skips 0,0
// placeholder sites the same way).
function lokasiTerdekat(lat: number, lng: number, daftar: LokasiAbsen[]): LokasiAbsen | null {
  const keRad = (d: number) => (d * Math.PI) / 180;
  let hasil: { lokasi: LokasiAbsen; jarak: number } | null = null;
  for (const l of daftar) {
    if (!l.aktif || (l.lat === 0 && l.lng === 0)) continue;
    const dLat = keRad(l.lat - lat);
    const dLng = keRad(l.lng - lng);
    const h =
      Math.sin(dLat / 2) ** 2 + Math.cos(keRad(lat)) * Math.cos(keRad(l.lat)) * Math.sin(dLng / 2) ** 2;
    const jarak = 2 * 6371000 * Math.asin(Math.sqrt(h));
    if (!hasil || jarak < hasil.jarak) hasil = { lokasi: l, jarak };
  }
  return hasil?.lokasi ?? null;
}

// Small map for LUAR_AREA rows (P5): the punch point, its accuracy ring,
// and the nearest site radius. Hidden when the punch carries no fix.
function PetaAntrean({ item, daftar }: { item: QueueItem; daftar: LokasiAbsen[] | undefined }) {
  const lat = item.lat ?? 0;
  const lng = item.lng ?? 0;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  const langsung = (daftar ?? []).find((l) => l.id === item.lokasi_id) ?? null;
  const dekat = langsung ?? lokasiTerdekat(lat, lng, daftar ?? []);
  return (
    <Peta
      saya={{ lat, lng, akurasi: item.akurasi_m ?? 0 }}
      lingkaran={dekat ? [{ lat: dekat.lat, lng: dekat.lng, radius: dekat.radius, label: dekat.nama }] : []}
      kelasTinggi="h-48"
      label="Peta titik absen"
    />
  );
}

function KartuAntrean({ item, putuskan }: { item: QueueItem; putuskan: (item: QueueItem) => void }) {
  return (
    <li className={cardVariants()}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{item.nama}</p>
          <p className="mt-0.5 truncate text-xs text-steel">{item.divisi}</p>
        </div>
        <LencanaStatus status={item.status} />
      </div>
      <p className="mt-2 text-xs text-steel">
        {item.tanggal_kerja} · {item.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {item.jam} · {humanAlasan(item.alasan_antrean)}
      </p>
      <p className="mt-1 text-xs text-steel">{teksWajah(item)}</p>
      <TandaKetukan item={item} />
      {item.alasan_kru !== '' && (
        <p className="mt-2 rounded-xl bg-surface p-2 text-sm text-ink">Catatan kru: {item.alasan_kru}</p>
      )}
      <Button onClick={() => putuskan(item)} className="mt-3 w-full">
        Putuskan
      </Button>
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
  const [tersimpan, setTersimpan] = useState('');
  const tersimpanTimer = useRef<number | null>(null);
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  const perluPeta = (dipilih?.alasan_antrean ?? []).includes('LUAR_AREA');
  const lokasi = useQueryAman(['kelola-lokasi'], () => klien.get<LokasiAbsen[]>('/hris/locations'), {
    enabled: perluPeta,
  });

  const tutupDipilih = () => {
    setDipilih(null);
    setSalah('');
  };
  // Nota is the only draft: closing with typed text asks first. Photo stays
  // stacked above this modal; closing the photo returns focus here.
  const cegah = useTanyaBuang(dipilih !== null, nota.trim() !== '', sibuk, tutupDipilih);

  // The saved banner clears itself; the timer dies with the screen.
  useEffect(
    () => () => {
      if (tersimpanTimer.current !== null) window.clearTimeout(tersimpanTimer.current);
    },
    [],
  );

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
      bantu.accessor('arah', {
        header: 'Arah',
        cell: (c) => (
          <Badge variant={c.getValue() === 'MASUK' ? 'sukses' : 'info'}>
            {c.getValue() === 'MASUK' ? 'Masuk' : 'Pulang'}
          </Badge>
        ),
      }),
      bantu.accessor('alasan_antrean', { header: 'Alasan', cell: (c) => humanAlasan(c.getValue()) }),
      bantu.display({ id: 'tanda', header: 'Tanda', cell: (c) => <TandaKetukan item={c.row.original} /> }),
      bantu.display({ id: 'wajah', header: 'Wajah', cell: (c) => teksWajah(c.row.original) }),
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
    data: baris,
    columns: kolom as unknown as LegacyColumnDef<QueueItem>[],
    getCoreRowModel: getCoreRowModel(),
  });

  const putuskan = async (status: 'VALID' | 'DITOLAK') => {
    if (!dipilih) return;
    if (status === 'DITOLAK' && nota.trim() === '') {
      setSalah('Penolakan wajib disertai nota.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setTersimpan('');
    try {
      await klien.post(`/hris/punches/${dipilih.id}/decision`, {
        status,
        nota: nota.trim() === '' ? undefined : nota.trim(),
        berubah: dipilih.berubah,
      });
      setDipilih(null);
      setTersimpan(`${dipilih.nama} · ${dipilih.tanggal_kerja} ${dipilih.jam} ${status === 'VALID' ? 'disetujui' : 'ditolak'}.`);
      if (tersimpanTimer.current !== null) window.clearTimeout(tersimpanTimer.current);
      tersimpanTimer.current = window.setTimeout(() => setTersimpan(''), 5000);
      void daftar.refetch();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'already_decided')) {
        setSalah('Sudah diputus orang lain. Daftar dimuat ulang.');
        setDipilih(null);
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
      <div className="flex flex-col gap-2 md:flex-row md:items-end">
        <Input
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari nama, divisi, tanggal"
          aria-label="Cari antrean"
          className="flex-1"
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
      {tersimpan !== '' && <p role="status" className="rounded-2xl bg-teal-light p-3 text-sm font-medium text-ink">{tersimpan}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat antrean.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : baris.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Antrean kosong. Semua absen sudah diputus.
          </p>
        </Card>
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

      <LembarBawah pusat ukuran="lebar" sibuk={sibuk} terbuka={dipilih !== null} tutup={cegah.mintaTutup} judul="Putuskan absen">
        <div className="flex flex-col gap-3">
          {dipilih && (
            <p className="text-sm text-steel">
              {dipilih.nama} · {dipilih.tanggal_kerja} {dipilih.jam} · {humanAlasan(dipilih.alasan_antrean)}
            </p>
          )}
          {dipilih && <p className="text-sm text-steel">{teksWajah(dipilih)}</p>}
          {dipilih && <TandaKetukan item={dipilih} />}
          {dipilih && perluPeta && <PetaAntrean item={dipilih} daftar={lokasi.data} />}
          {dipilih?.ada_foto && (
            <Button
              variant="outline"
              onClick={() => {
                if (dipilih) void lihatFoto(dipilih);
              }}
              className="w-full"
            >
              Lihat foto
            </Button>
          )}
          <Label>
            Nota (wajib bila menolak)
            <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
          </Label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          {sibuk && <p role="status" className="memuat-pudar text-sm text-steel">Menyimpan keputusan…</p>}
          <div className="flex gap-2">
            <Button onClick={() => void putuskan('VALID')} disabled={sibuk} className="flex-1">
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Menyimpan…' : 'Setujui'}
            </Button>
            <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk} className="flex-1">
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Menyimpan…' : 'Tolak'}
            </Button>
          </div>
          <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk} className="w-full">
            Batal
          </Button>
        </div>
      </LembarBawah>

      {/* Its own modal, stacked above the decision sheet: a plain div sat
          behind the sheet and outside its focus scope, so it was unreachable. */}
      <DialogFoto
        foto={foto}
        alt="Foto absen"
        tutup={() => {
          if (!foto) return;
          URL.revokeObjectURL(foto.url);
          setFoto(null);
        }}
      />
    </div>
  );
}
