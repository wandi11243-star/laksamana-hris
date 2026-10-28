import { useEffect, useMemo, useState } from 'react';
import {
  getCoreRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { flexRender } from '@tanstack/react-table/flex-render';
import { pesanError, type Pengajuan, type TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/komponen/ui/dialog';
import { Input } from '@/komponen/ui/input';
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

// Batal hanya masuk akal sebelum vonis akhir, atau sesudah disetujui (HR
// mengembalikan saldo). DITOLAK dan DIBATALKAN sudah final tanpa refund.
function bisaBatal(status: Pengajuan['status']): boolean {
  return status === 'MENUNGGU' || status === 'MENUNGGU_HRD' || status === 'DISETUJUI';
}

export function PengajuanKelola() {
  const [tahap, setTahap] = useState('');
  const [jenis, setJenis] = useState('');
  const [cari, setCari] = useState('');
  const [cariTunda, setCariTunda] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setCariTunda(cari), 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  const daftar = useQueryAman(['kelola-pengajuan', tahap, jenis], () => {
    const q = new URLSearchParams();
    if (tahap !== '') q.set('status', tahap);
    if (jenis !== '') q.set('jenis', jenis);
    const qs = q.toString();
    return klien.get<Pengajuan[]>(`/hris/requests${qs === '' ? '' : `?${qs}`}`);
  });
  // Siapa yang membuka layar ini: putus-sendiri dicegah di UI bila tahu,
  // server tetap menolak dengan 403 bila lolos.
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const [dipilih, setDipilih] = useState<Pengajuan | null>(null);
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [konfirmBatal, setKonfirmBatal] = useState(false);
  const [sibukBatal, setSibukBatal] = useState(false);
  // Draft reset on close, mirroring LembarPutusanUbah/Profil: a reopened
  // dialog starts clean so the dirty guard never fires on text nobody typed.
  // `salah` is not cleared here — it doubles as the page notice shown after
  // a stale decision closes the dialog ("Sudah diputus..."); user dismissals
  // clear it via tutup instead.
  useEffect(() => {
    if (dipilih === null) setNota('');
  }, [dipilih]);

  // User dismissal drops the draft and any dialog-local error. System closes
  // (putusan/batalkan) call setDipilih directly so their page notices survive.
  const tutup = () => {
    setNota('');
    setSalah('');
    setDipilih(null);
  };
  const cegah = useTanyaBuang(dipilih !== null, nota.trim() !== '', sibuk || sibukBatal, tutup);

  const disaring = useMemo(() => {
    const q = cariTunda.trim().toLocaleLowerCase('id');
    const semua = daftar.data ?? [];
    if (q === '') return semua;
    return semua.filter((p) => `${p.nama} ${p.alasan}`.toLocaleLowerCase('id').includes(q));
  }, [daftar.data, cariTunda]);

  const milikSendiri = today.data != null && dipilih != null && dipilih.user_id === today.data.siapa.id;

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
    data: disaring,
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
        berubah: dipilih.berubah,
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

  const batalkan = async () => {
    if (!dipilih) return;
    setSibukBatal(true);
    setSalah('');
    try {
      // klien.del tidak mendukung badan permintaan, jadi token versi
      // dikirim sebagai param kueri (?berubah=) agar pembatalan basi
      // bisa ditolak server dengan 409.
      await klien.del(`/hris/requests/${dipilih.id}?berubah=${dipilih.berubah}`);
      setKonfirmBatal(false);
      setDipilih(null);
      setOk('Pengajuan dibatalkan. Saldo yang terpakai dikembalikan dan sel jadwal dihapus.');
      void daftar.refetch();
    } catch (e) {
      // 409/422/403/404: tampilkan pesan server apa adanya.
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan pengajuan.');
      setKonfirmBatal(false);
    } finally {
      setSibukBatal(false);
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
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Riwayat cuti, izin, PH</h1>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[12rem_12rem_minmax(14rem,1fr)]">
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
        <Pilih
          label="Jenis"
          nilai={jenis}
          ubah={setJenis}
          opsi={[
            { kunci: '', label: 'Semua' },
            { kunci: 'CUTI', label: 'Cuti' },
            { kunci: 'PH', label: 'PH' },
            { kunci: 'IZIN', label: 'Izin' },
          ]}
        />
        <Label>
          Cari nama atau alasan
          <Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Nama atau alasan" />
        </Label>
      </div>
      {salah !== '' && !dipilih && !konfirmBatal && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && !dipilih && <p role="status" className="rounded-xl bg-teal-light p-3 text-sm font-medium text-ink">{ok}</p>}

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
      ) : disaring.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Tidak ada nama atau alasan yang cocok dengan pencarian.
          </p>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">{disaring.map(kartu)}</ul>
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
        isKeyboardDismissDisabled={sibuk || sibukBatal}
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
        {dipilih && (
          <>
            <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-steel">Lama</dt>
                <dd className="text-base font-semibold text-ink">{dipilih.hari} hari</dd>
              </div>
              <div>
                <dt className="text-xs text-steel">Pemutus Kadiv</dt>
                <dd className="text-base font-semibold text-ink">{dipilih.head_oleh === '' ? '—' : dipilih.head_oleh}</dd>
                {dipilih.head_nota !== '' && <dd className="mt-0.5 text-sm text-slate">{dipilih.head_nota}</dd>}
              </div>
              <div>
                <dt className="text-xs text-steel">Pemutus HRD</dt>
                <dd className="text-base font-semibold text-ink">{dipilih.hrd_oleh === '' ? '—' : dipilih.hrd_oleh}</dd>
                {dipilih.hrd_nota !== '' && <dd className="mt-0.5 text-sm text-slate">{dipilih.hrd_nota}</dd>}
              </div>
            </dl>
            <p className="text-xs text-steel">ID pengaju {dipilih.user_id} · versi data {dipilih.berubah}</p>
            {dipilih.ada_lampiran && (
              <Button variant="outline" onClick={() => void unduh(dipilih)} className="self-start">
                Unduh bukti
              </Button>
            )}
          </>
        )}
        {milikSendiri && (
          <p role="note" className="rounded-xl bg-surface p-3 text-sm text-steel">
            Pengajuan sendiri tidak bisa diputus sendiri. Minta kepala divisimu atau HR yang memutus.
          </p>
        )}
        <Label>
          Nota (wajib bila menolak)
          <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
        </Label>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <div className="flex gap-2">
          <Button onClick={() => void putuskan('DISETUJUI')} disabled={sibuk || sibukBatal || milikSendiri} className="flex-1">
            Setujui
          </Button>
          <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk || sibukBatal || milikSendiri} className="flex-1">
            Tolak
          </Button>
        </div>
        {dipilih && bisaBatal(dipilih.status) && (
          <Button variant="bahaya" onClick={() => setKonfirmBatal(true)} disabled={sibuk || sibukBatal}>
            Batalkan pengajuan
          </Button>
        )}
        {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
        <DialogClose className="w-full" disabled={sibuk || sibukBatal}>Batal</DialogClose>
      </Dialog>

      {/* Konfirmasi ala kunci Rekap: menyebut refund dan hapus sel. 36rem =
          ringkas token; raw Dialog stays because LembarBawah pusat would add
          a phone sheet and an X close path. */}
      <Dialog
        isOpen={konfirmBatal}
        onOpenChange={setKonfirmBatal}
        isDismissable={!sibukBatal}
        isKeyboardDismissDisabled={sibukBatal}
        tombolTutup={false}
        className="flex w-[min(36rem,calc(100vw-3rem))] flex-col gap-4"
      >
        <DialogHeader className="pr-0">
          <DialogTitle>Batalkan pengajuan</DialogTitle>
          <DialogDescription>
            Membatalkan {dipilih?.nama} · {dipilih?.jenis} {dipilih?.tgl_mulai}–{dipilih?.tgl_selesai} akan mengembalikan
            saldo yang terpakai (refund) dan menghapus sel jadwal yang sudah ditulis. Lampiran ikut dihapus.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Button variant="bahaya" onClick={() => void batalkan()} disabled={sibukBatal} className="flex-1">
            {sibukBatal ? 'Membatalkan…' : 'Ya, batalkan pengajuan'}
          </Button>
          <DialogClose disabled={sibukBatal}>Kembali</DialogClose>
        </div>
      </Dialog>
    </div>
  );
}
