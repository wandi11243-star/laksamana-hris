import { useEffect, useMemo, useState } from 'react';
import { pesanError, type MetaHalaman, type Pengajuan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/komponen/ui/dialog';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../lib/api';
import { saringTeks } from '../../lib/saring';
import { teksMewakili } from '../../lib/delegasi';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { unduhTerlindungi } from '../../lib/unduh';
import { LencanaStatus } from '../../komponen/LencanaStatus';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { Pilih } from '../../komponen/Pilih';
import { StatusAsync } from '../../komponen/StatusAsync';
import { ambilSemuaPengajuan, cariJenisIzin, useJenisIzin } from '../../lib/pengajuan';

// Batal hanya masuk akal sebelum vonis akhir, atau sesudah disetujui (HR
// mengembalikan saldo). DITOLAK dan DIBATALKAN sudah final tanpa refund.
function bisaBatal(status: Pengajuan['status']): boolean {
  return status === 'MENUNGGU' || status === 'MENUNGGU_HRD' || status === 'DISETUJUI';
}

export function PengajuanKelola() {
  const [tahap, setTahap] = useState('');
  const [jenis, setJenis] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [cari, setCari] = useState('');
  const [cariTunda, setCariTunda] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setCariTunda(cari), 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  const cariAktif = cariTunda.trim() !== '';
  const daftar = useQueryAman<{ data: Pengajuan[]; meta?: Partial<MetaHalaman> }>(
    ['kelola-pengajuan', tahap, jenis, cariAktif ? 'semua' : 'halaman', cariAktif ? '' : String(halaman)],
    async () => {
      if (cariAktif) return { data: await ambilSemuaPengajuan({ status: tahap || undefined, jenis: jenis || undefined }) };
      const q = new URLSearchParams({ page: String(halaman), per_page: '20' });
      if (tahap !== '') q.set('status', tahap);
      if (jenis !== '') q.set('jenis', jenis);
      return klien.halaman<Pengajuan[], Partial<MetaHalaman>>(`/hris/requests?${q}`);
    },
  );
  const baris = daftar.data?.data ?? [];
  const meta = daftar.data?.meta;
  // Siapa yang membuka layar ini: putus-sendiri dicegah di UI bila tahu,
  // server tetap menolak dengan 403 bila lolos.
  const today = useToday();
  const adaIzin = baris.some((p) => p.jenis === 'IZIN');
  const jenisIzinQ = useJenisIzin(adaIzin);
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

  const hasilCari = useMemo(() => saringTeks(baris, cariTunda, (p) => `${p.nama} ${p.alasan}`), [baris, cariTunda]);
  const disaring = useMemo(() => {
    if (cariAktif || meta == null) return hasilCari.slice((halaman - 1) * 20, halaman * 20);
    return hasilCari;
  }, [cariAktif, hasilCari, halaman, meta]);
  const total = cariAktif ? hasilCari.length : meta?.total ?? baris.length;
  const metaValid = meta?.total != null && meta.per_page != null && meta.per_page > 0;
  const bisaMaju = metaValid
    ? halaman * (meta?.per_page ?? 20) < (meta?.total ?? baris.length)
    : halaman * 20 < (cariAktif ? hasilCari.length : baris.length);

  const adalahHr = today.data?.lingkup === 'semua';
  const bukanHr = today.data?.lingkup != null && today.data.lingkup !== 'semua';
  const jenisIzinDipilih = dipilih ? cariJenisIzin(dipilih, jenisIzinQ.data) : null;
  const tanpaKepala = Boolean(jenisIzinDipilih?.tanpa_kepala);
  const milikSendiri = today.data != null && dipilih != null && dipilih.user_id === today.data.siapa.id;
  const menungguDipilih = dipilih != null && (dipilih.status === 'MENUNGGU' || dipilih.status === 'MENUNGGU_HRD');
  const hanyaHrd = menungguDipilih && tanpaKepala && bukanHr;
  const bisaPutuskan = menungguDipilih && !hanyaHrd;
  const buktiRahasiaTersembunyi = dipilih != null
    && dipilih.jenis === 'IZIN'
    && !dipilih.ada_lampiran
    && Boolean(jenisIzinDipilih?.bukti_rahasia)
    && !adalahHr
    && !milikSendiri;

  const pilih = (p: Pengajuan) => {
    setSalah('');
    setNota('');
    setDipilih(p);
  };

  // Clearing `dipilih` closes the dialog (it is controlled by it).
  const putuskan = async (status: 'DISETUJUI' | 'DITOLAK') => {
    if (!dipilih || !bisaPutuskan) return;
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

  const kartu = (p: Pengajuan) => {
    const jenisKartu = cariJenisIzin(p, jenisIzinQ.data);
    const rahasiaKartu = p.jenis === 'IZIN'
      && !p.ada_lampiran
      && Boolean(jenisKartu?.bukti_rahasia)
      && !adalahHr
      && !(today.data != null && p.user_id === today.data.siapa.id);
    return (
      <li key={p.id} className={cardVariants()}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
            <p className="mt-0.5 truncate text-xs text-steel">{p.jenis === 'IZIN' && p.izin_jenis_nama ? `${p.jenis} · ${p.izin_jenis_nama}` : p.jenis}</p>
          </div>
          <LencanaStatus status={p.status} konteks="pengajuan" />
        </div>
        <p className="mt-2 text-xs text-steel">{p.tgl_mulai}–{p.tgl_selesai}</p>
        {p.alasan !== '' && <p className="mt-1 text-sm text-ink">{p.alasan}</p>}
        {rahasiaKartu && <p className="mt-1 text-xs text-steel">Bukti hanya bisa dibuka HR.</p>}
        <div className="mt-3 flex gap-2">
          {p.ada_lampiran && (
            <Button variant="outline" onClick={() => void unduh(p)} className="flex-1">
              Unduh bukti
            </Button>
          )}
          <Button onClick={() => pilih(p)} className="flex-1">Lihat detail</Button>
        </div>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Semua pengajuan</h1>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[12rem_12rem_minmax(14rem,1fr)]">
        <Pilih
          label="Status pengajuan"
          nilai={tahap}
          ubah={(v) => { setTahap(v); setHalaman(1); }}
          opsi={[
            { kunci: '', label: 'Semua status' },
            { kunci: 'MENUNGGU', label: 'Menunggu Kepala Divisi' },
            { kunci: 'MENUNGGU_HRD', label: 'Menunggu HR' },
            { kunci: 'DISETUJUI', label: 'Selesai · Disetujui' },
            { kunci: 'DITOLAK', label: 'Selesai · Ditolak' },
            { kunci: 'DIBATALKAN', label: 'Selesai · Dibatalkan' },
          ]}
        />
        <Pilih
          label="Jenis"
          nilai={jenis}
          ubah={(v) => { setJenis(v); setHalaman(1); }}
          opsi={[
            { kunci: '', label: 'Semua' },
            { kunci: 'CUTI', label: 'Cuti' },
            { kunci: 'PH', label: 'PH' },
            { kunci: 'IZIN', label: 'Izin' },
          ]}
        />
        <Label>
          Cari nama atau alasan
          <Input type="search" value={cari} onChange={(e) => { setCari(e.target.value); setHalaman(1); }} placeholder="Nama atau alasan" />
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
      ) : baris.length === 0 && !cariAktif ? (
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
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Jenis</TableHead>
                <TableHead>Mulai</TableHead>
                <TableHead>Selesai</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {disaring.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{p.nama}</TableCell>
                  <TableCell>{p.jenis === 'IZIN' && p.izin_jenis_nama ? `${p.jenis} · ${p.izin_jenis_nama}` : p.jenis}</TableCell>
                  <TableCell>{p.tgl_mulai}</TableCell>
                  <TableCell>{p.tgl_selesai}</TableCell>
                  <TableCell><LencanaStatus status={p.status} konteks="pengajuan" /></TableCell>
                  <TableCell>
                    <Button size="sm" onClick={() => pilih(p)}>Lihat detail</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm text-steel">
            <p role="status">Total {total} pengajuan</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setHalaman((h) => Math.max(1, h - 1))} disabled={halaman <= 1}>
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHalaman((h) => h + 1)}
                disabled={!bisaMaju}
              >
                Berikutnya
              </Button>
            </div>
          </nav>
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
          <DialogTitle>{bisaPutuskan ? 'Putuskan pengajuan' : 'Detail pengajuan'}</DialogTitle>
          {dipilih && (
            <DialogDescription>
              {dipilih.nama} · {dipilih.jenis} {dipilih.tgl_mulai}–{dipilih.tgl_selesai} · {dipilih.alasan}
            </DialogDescription>
          )}
        </DialogHeader>
        {dipilih && (
          <>
            <LencanaStatus status={dipilih.status} konteks="pengajuan" />
            {(dipilih.status === 'MENUNGGU' || dipilih.status === 'MENUNGGU_HRD') && (
              <p className="text-sm text-slate">
                {dipilih.status === 'MENUNGGU' && !tanpaKepala
                  ? 'Persetujuan tahap Kepala Divisi meneruskan pengajuan ke HR. Jadwal dan saldo diperbarui setelah HR menyetujui.'
                  : 'Persetujuan HR adalah keputusan akhir; jadwal ditulis dan saldo dipotong bila berlaku.'}
              </p>
            )}
            <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-steel">Lama</dt>
                <dd className="text-base font-semibold text-ink">{dipilih.hari} hari</dd>
              </div>
              <div>
                <dt className="text-xs text-steel">Pemutus Kadiv</dt>
                <dd className="text-base font-semibold text-ink">{dipilih.head_oleh === '' ? '—' : dipilih.head_oleh}</dd>
                {teksMewakili(dipilih) !== null && <dd className="mt-0.5 text-sm text-slate">{teksMewakili(dipilih)}</dd>}
                {dipilih.head_nota !== '' && <dd className="mt-0.5 text-sm text-slate">{dipilih.head_nota}</dd>}
              </div>
              <div>
                <dt className="text-xs text-steel">Pemutus HRD</dt>
                <dd className="text-base font-semibold text-ink">{dipilih.hrd_oleh === '' ? '—' : dipilih.hrd_oleh}</dd>
                {dipilih.hrd_nota !== '' && <dd className="mt-0.5 text-sm text-slate">{dipilih.hrd_nota}</dd>}
              </div>
            </dl>
            {dipilih.ada_lampiran && (
              <Button variant="outline" onClick={() => void unduh(dipilih)} className="self-start">
                Unduh bukti
              </Button>
            )}
            {buktiRahasiaTersembunyi && (
              <p role="note" className="text-sm text-steel">
                Bukti hanya bisa dibuka HR.
              </p>
            )}
          </>
        )}
        {hanyaHrd && (
          <p role="note" className="rounded-xl bg-surface p-3 text-sm text-steel">
            Menunggu keputusan HRD.
          </p>
        )}
        {milikSendiri && bisaPutuskan && (
          <p role="note" className="rounded-xl bg-surface p-3 text-sm text-steel">
            Pengajuan sendiri tidak bisa diputus sendiri. Minta kepala divisimu atau HR yang memutus.
          </p>
        )}
        {bisaPutuskan && (
          <>
            <Label>
              Nota (wajib bila menolak)
              <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
            </Label>
            {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
            <div className="flex gap-2">
              <Button onClick={() => void putuskan('DISETUJUI')} disabled={sibuk || sibukBatal || milikSendiri} className="flex-1">Setujui</Button>
              <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk || sibukBatal || milikSendiri} className="flex-1">Tolak</Button>
            </div>
          </>
        )}
        {salah !== '' && !konfirmBatal && !bisaPutuskan && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        {dipilih && bisaBatal(dipilih.status) && (
          <Button variant="bahaya" onClick={() => setKonfirmBatal(true)} disabled={sibuk || sibukBatal}>
            Batalkan pengajuan
          </Button>
        )}
        {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
        <DialogClose className="w-full" disabled={sibuk || sibukBatal}>Tutup</DialogClose>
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
