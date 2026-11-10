import { useEffect, useMemo, useState } from 'react';
import { ApiError, pesanError, type ImporMutasiHasil, type MutasiItem, type PenggunaResponse, type SaldoRow } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/komponen/ui/dialog';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { Textarea } from '@/komponen/ui/textarea';
import { klien } from '../../lib/api';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { useQueryAman } from '../../lib/query-aman';
import { Pilih } from '../../komponen/Pilih';
import { PilihPengguna } from '../../komponen/PilihPengguna';
import { StatusAsync } from '../../komponen/StatusAsync';
import { cn } from '@/lib/utils';
import {
  barisRiwayatSaldo,
  barisRingkasanSaldo,
  filterMutasi,
  filterSaldo,
  hitunganHangus,
  isEarnPH,
  parseImporJson,
  urutSaldo,
  validasiAdjust,
  validasiKoreksiKedaluwarsa,
  type KunciUrutSaldo,
} from './saldo-helpers';
import { labelTanggalPanjang } from '@/lib/tanggal-wib';

const PER_HALAMAN = 20;
const BATAS_RIWAYAT = 200;
const JENIS_OPSI = [
  { kunci: '', label: 'Semua jenis' },
  { kunci: 'CUTI', label: 'Cuti' },
  { kunci: 'PH', label: 'PH' },
];

function labelSumberMutasi(sumber: string): string {
  if (sumber === 'CUTI_BULANAN') return 'Jatah bulanan';
  return sumber;
}

// HR balances overview + per-person ledger, mirroring Talenta's
// Overview/Log split: the list is the overview, the expanded panel is the log.
// The backend has no bulk overview endpoint, so HR builds the overview by
// fetching one balance row per roster member (N+1 by design, documented).
// Cap: only the first 100 roster members load; `terpotong` tells the UI to
// say so. Failed per-user fetches land in `gagal` (never zero rows).
interface HasilDaftarSaldo {
  baris: SaldoRow[];
  totalRoster: number;
  gagal: string[];
  terpotong: boolean;
}

type RosterUntukSaldo = PenggunaResponse & { ditolak?: boolean };

async function muatDaftar(pengguna: RosterUntukSaldo | null): Promise<HasilDaftarSaldo> {
  if (pengguna?.ditolak) return { baris: [], totalRoster: 0, gagal: [], terpotong: false };
  if (pengguna && pengguna.pengguna.length > 0) {
    const daftar = pengguna.pengguna.slice(0, 100);
    const hasil = await Promise.allSettled(
      daftar.map((p) => klien.get<SaldoRow[]>(`/hris/balances?user=${encodeURIComponent(p.id)}`)),
    );
    const baris: SaldoRow[] = [];
    const gagal: string[] = [];
    hasil.forEach((h, i) => {
      if (h.status === 'fulfilled') {
        for (const r of h.value) baris.push(r);
      } else {
        const p = daftar[i];
        if (p) gagal.push(p.id);
      }
    });
    return { baris, totalRoster: pengguna.pengguna.length, gagal, terpotong: pengguna.pengguna.length > 100 };
  }
  const baris = await klien.get<SaldoRow[]>('/hris/balances');
  return { baris, totalRoster: baris.length, gagal: [], terpotong: false };
}

export function Saldo() {
  const [cari, setCari] = useState('');
  const [cariTunda, setCariTunda] = useState('');
  const [jenis, setJenis] = useState('');
  const [urut, setUrut] = useState<{ kunci: KunciUrutSaldo; arah: 1 | -1 }>({ kunci: 'nama', arah: 1 });
  const [halaman, setHalaman] = useState(1);
  const [riwayatUser, setRiwayatUser] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [user, setUser] = useState('');
  const [jenisAdjust, setJenisAdjust] = useState('CUTI');
  const [delta, setDelta] = useState('');
  const [catatan, setCatatan] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [koreksiMutasi, setKoreksiMutasi] = useState<MutasiItem | null>(null);
  const [koreksiKedaluwarsa, setKoreksiKedaluwarsa] = useState('');
  const [koreksiCatatan, setKoreksiCatatan] = useState('');
  const [koreksiSalah, setKoreksiSalah] = useState('');
  const [koreksiSibuk, setKoreksiSibuk] = useState(false);
  const [imporBuka, setImporBuka] = useState(false);
  const [imporTeks, setImporTeks] = useState('');
  const [imporCoba, setImporCoba] = useState(true);
  const [imporSalah, setImporSalah] = useState('');
  const [imporHasil, setImporHasil] = useState<ImporMutasiHasil | null>(null);
  const [imporSibuk, setImporSibuk] = useState(false);
  const [imporTerapSibuk, setImporTerapSibuk] = useState(false);

  // Draft reset on close, mirroring the Kelola decision sheets: reopening
  // starts from a clean form. `ok` is not cleared here — simpan sets it
  // alongside its own close so the page notice survives; the open button
  // already clears it on the next open.
  useEffect(() => {
    if (!dialog) {
      setUser('');
      setJenisAdjust('CUTI');
      setDelta('');
      setCatatan('');
      setSalah('');
    }
  }, [dialog]);

  // Correction and import drafts reset on close, mirroring the adjust
  // dialog: reopening starts from a clean form.
  useEffect(() => {
    if (koreksiMutasi === null) {
      setKoreksiKedaluwarsa('');
      setKoreksiCatatan('');
      setKoreksiSalah('');
    }
  }, [koreksiMutasi]);

  useEffect(() => {
    if (!imporBuka) {
      setImporTeks('');
      setImporSalah('');
      setImporHasil(null);
    }
  }, [imporBuka]);

  useEffect(() => {
    const t = window.setTimeout(() => setCariTunda(cari), 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  // One responsive list: matchMedia picks the layout (md breakpoint, same as
  // the old CSS-hidden branches) so each row mounts once instead of twice.
  const [desktop, setDesktop] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 768px)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const daftar = window.matchMedia('(min-width: 768px)');
    const ubah = (e: MediaQueryListEvent) => setDesktop(e.matches);
    setDesktop(daftar.matches);
    daftar.addEventListener('change', ubah);
    return () => daftar.removeEventListener('change', ubah);
  }, []);

  const penggunaQ = useQueryAman<RosterUntukSaldo>(['pengguna'], async () => {
    try {
      return await klien.get<PenggunaResponse>('/hris/pengguna');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 403 || e.code === 'forbidden')) {
        return { pengguna: [], ditolak: true };
      }
      throw e;
    }
  });
  // `ditolak` also covers the shared ['pengguna'] key resolving through
  // PilihPengguna's throwing fetcher, which surfaces here as a 403 error.
  const ditolak =
    penggunaQ.data?.ditolak === true ||
    (penggunaQ.error instanceof ApiError &&
      (penggunaQ.error.status === 403 || penggunaQ.error.code === 'forbidden'));

  const daftarQ = useQueryAman(['kelola-saldo', penggunaQ.data ? 'siap' : 'tunggu'], () => muatDaftar(penggunaQ.data ?? null), {
    enabled: penggunaQ.isSuccess,
  });

  const riwayatQ = useQueryAman(
    ['kelola-mutasi', riwayatUser ?? ''],
    () => klien.get<{ user_id: string; nama: string; mutasi: MutasiItem[] }>(`/hris/balances/mutations?user=${encodeURIComponent(riwayatUser ?? '')}`),
    { enabled: riwayatUser !== null },
  );

  const disaring = useMemo(() => filterSaldo(daftarQ.data?.baris ?? [], cariTunda), [daftarQ.data, cariTunda]);
  const terurut = useMemo(() => urutSaldo(disaring, urut.kunci, urut.arah), [disaring, urut]);
  const totalHalaman = Math.max(1, Math.ceil(terurut.length / PER_HALAMAN));
  const halamanAktif = Math.min(halaman, totalHalaman);
  const tampil = useMemo(() => terurut.slice((halamanAktif - 1) * PER_HALAMAN, halamanAktif * PER_HALAMAN), [terurut, halamanAktif]);

  const mutasiTersaring = useMemo(() => {
    const semua = riwayatQ.data?.mutasi ?? [];
    return filterMutasi(semua, jenis === '' ? '' : (jenis as 'CUTI' | 'PH'));
  }, [riwayatQ.data, jenis]);

  // Client cap: the ledger stays readable without a backend page (server
  // paging is spike 021). Newest-first so the cap keeps the latest entries;
  // export builds from this same capped set.
  const mutasiTampil = useMemo(
    () =>
      [...mutasiTersaring]
        .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0))
        .slice(0, BATAS_RIWAYAT),
    [mutasiTersaring],
  );
  const riwayatTerpotong = mutasiTersaring.length > BATAS_RIWAYAT;

  const ubahUrut = (kunci: KunciUrutSaldo) =>
    setUrut((s) => ({ kunci, arah: s.kunci === kunci ? ((s.arah === 1 ? -1 : 1) as 1 | -1) : 1 }));

  const terpotong = daftarQ.data?.terpotong ?? false;
  const totalRoster = daftarQ.data?.totalRoster ?? 0;
  const gagal = daftarQ.data?.gagal ?? [];

  const ekspor = async () => {
    if (eksporSibuk) return;
    setEksporSibuk(true);
    try {
      const pemilik =
      riwayatQ.data != null
        ? { user_id: riwayatQ.data.user_id, nama: riwayatQ.data.nama }
        : riwayatUser !== null
          ? { user_id: riwayatUser, nama: '' }
          : undefined;
    const namaSheetRiwayat = pemilik ? `Riwayat-${pemilik.user_id}`.slice(0, 31) : 'Riwayat';
    const keterangan: { kode: string; arti: string }[] = [
      { kode: 'PH', arti: 'Libur pengganti, +1 per masuk valid di hari libur, kedaluwarsa libur +3 bulan' },
      { kode: 'CUTI', arti: 'Jatah tahunan 12 hari, tanpa kedaluwarsa di versi ini' },
      { kode: 'hangus_dekat', arti: 'PH yang kedaluwarsa 0–14 hari dari hari ini WIB; ringkasan, badge, dan label memakai hitungan yang sama (server mengirim ambang 1 bulan)' },
      { kode: 'sumber', arti: 'PENGAJUAN / PENGEMBALIAN / KEDALUWARSA / PENYESUAIAN / JADWAL_LAMA / JATAH' },
    ];
    if (terpotong) {
      keterangan.push({ kode: 'cakupan', arti: `Hanya ${terurut.length} dari ${totalRoster} orang, persempit pencarian untuk sisanya` });
    }
    const kini = new Date();
    const tanggal = `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}-${String(kini.getDate()).padStart(2, '0')}`;
    const dasar = terpotong ? `saldo-sebagian-${tanggal}` : `saldo-${tanggal}`;
    const idAman = (pemilik?.user_id ?? '').replace(/[^A-Za-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    const nama = pemilik && idAman !== '' ? `${dasar}-${idAman}.xlsx` : `${dasar}.xlsx`;
    await eksporXlsx(nama, [
      ['Ringkasan', barisRingkasanSaldo(terurut)],
      [namaSheetRiwayat, barisRiwayatSaldo(mutasiTampil, pemilik)],
      ['Keterangan', keterangan],
    ]);
    } finally {
      setEksporSibuk(false);
    }
  };

  const simpan = async () => {
    const cek = validasiAdjust(user, jenisAdjust, delta, catatan);
    if (!cek.ok) {
      setSalah(cek.salah ?? 'Periksa kembali isian formulir.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/balances/adjust', {
        user: user.trim(),
        jenis: jenisAdjust,
        delta: cek.delta,
        catatan: catatan.trim(),
      });
      setUser('');
      setDelta('');
      setCatatan('');
      setOk('Saldo disesuaikan.');
      setDialog(false);
      void daftarQ.refetch();
      void riwayatQ.refetch();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'saldo_kurang') {
        const d = (e.details ?? {}) as { sisa?: number; butuh?: number };
        setSalah(`Saldo tidak cukup: sisa ${d.sisa ?? '?'}, butuh ${d.butuh ?? '?'}.`);
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyesuaikan saldo.');
    } finally {
      setSibuk(false);
    }
  };

  const bukaKoreksi = (m: MutasiItem) => {
    setKoreksiMutasi(m);
    setKoreksiKedaluwarsa(m.kedaluwarsa ?? '');
    setKoreksiCatatan('');
    setKoreksiSalah('');
  };

  const simpanKoreksi = async () => {
    if (koreksiMutasi === null) return;
    const cek = validasiKoreksiKedaluwarsa(koreksiMutasi.id, koreksiCatatan, koreksiKedaluwarsa);
    if (!cek.ok) {
      setKoreksiSalah(cek.salah ?? 'Periksa kembali isian formulir.');
      return;
    }
    setKoreksiSibuk(true);
    setKoreksiSalah('');
    setOk('');
    try {
      await klien.post('/hris/balances/koreksi-kedaluwarsa', {
        mutasi_id: koreksiMutasi.id,
        kedaluwarsa: koreksiKedaluwarsa.trim() === '' ? null : koreksiKedaluwarsa.trim(),
        catatan: koreksiCatatan.trim(),
      });
      setKoreksiMutasi(null);
      setOk('Kedaluwarsa diperbarui.');
      void daftarQ.refetch();
      void riwayatQ.refetch();
    } catch (e) {
      // FIFO-reorder and other 422s carry the server's exact reason, so the
      // raw message wins over the generic map and the dialog stays open.
      setKoreksiSalah(e instanceof ApiError ? e.message : 'Gagal mengoreksi kedaluwarsa.');
    } finally {
      setKoreksiSibuk(false);
    }
  };

  const pratinjauImpor = async () => {
    const parsed = parseImporJson(imporTeks);
    if (!parsed.ok || !parsed.mutasi) {
      setImporSalah(parsed.salah ?? 'Periksa kembali isian formulir.');
      return;
    }
    setImporSibuk(true);
    setImporSalah('');
    try {
      const hasil = await klien.post<ImporMutasiHasil>('/hris/balances/import', {
        mutasi: parsed.mutasi,
        coba: true,
      });
      setImporHasil(hasil);
    } catch (e) {
      setImporSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mempratinjau impor.');
    } finally {
      setImporSibuk(false);
    }
  };

  const terapkanImpor = async () => {
    const parsed = parseImporJson(imporTeks);
    if (!parsed.ok || !parsed.mutasi) {
      setImporSalah(parsed.salah ?? 'Periksa kembali isian formulir.');
      return;
    }
    setImporTerapSibuk(true);
    setImporSalah('');
    try {
      // No `coba` key: this is the real write. Keys pass through untouched;
      // the server owns idempotency, nothing is generated client-side.
      const hasil = await klien.post<ImporMutasiHasil>('/hris/balances/import', {
        mutasi: parsed.mutasi,
      });
      setImporBuka(false);
      setOk(`Impor saldo selesai: ${hasil.dibuat} dibuat, ${hasil.dilewati} dilewati.`);
      void daftarQ.refetch();
      void riwayatQ.refetch();
    } catch (e) {
      setImporSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengimpor saldo.');
    } finally {
      setImporTerapSibuk(false);
    }
  };

  // Dry-run mode forces a preview before apply; untoggling it lets HR apply
  // directly. The preview itself always writes nothing (coba: true).
  const perluPratinjau = imporCoba && (imporHasil === null || !imporHasil.coba);

  const lencanaHangus = (r: SaldoRow) => {
    const { daftar, terdekat } = hitunganHangus(r, 14);
    if (daftar.length === 0) return null;
    const t = terdekat ?? '';
    return <Badge variant={daftar.length > 0 && t !== '' ? 'tunggu' : 'netral'}>{`${daftar.length} hangus ${t}`}</Badge>;
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Saldo cuti dan PH</h1>
        <p className="mt-1 text-sm text-steel">Ringkasan per orang dan riwayat mutasi. Penyesuaian hanya oleh HR.</p>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-3 md:items-end">
        <PilihPengguna
          nilai={penggunaQ.data?.pengguna.some((p) => p.id === cari) ? cari : ''}
          ubah={(id) => { setCari(id); setCariTunda(id); setHalaman(1); }}
          label="Pilih orang"
          semuaLabel="Semua orang"
        />
        <Label>
          Cari nama
          <Input value={cari} onChange={(e) => { setCari(e.target.value); setHalaman(1); }} placeholder="Cari nama" aria-label="Cari nama" className="max-w-md" />
        </Label>
        <Pilih label="Jenis" nilai={jenis} ubah={(v) => { setJenis(v); setHalaman(1); }} opsi={JENIS_OPSI} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { setSalah(''); setOk(''); setDialog(true); }}>Sesuaikan saldo</Button>
        <Button variant="outline" onClick={() => void ekspor()} disabled={(daftarQ.data?.baris ?? []).length === 0 || eksporSibuk}>
          {eksporSibuk ? 'Mengekspor…' : 'Ekspor XLSX'}
        </Button>
        <Button variant="outline" onClick={() => { setImporSalah(''); setImporHasil(null); setImporBuka(true); }}>
          Impor saldo
        </Button>
      </div>
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      {daftarQ.isSuccess && !ditolak && terpotong && (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Menampilkan 100 dari {totalRoster} orang. Persempit pencarian.</p>
        </Card>
      )}
      {daftarQ.isSuccess && !ditolak && gagal.length > 0 && (
        <Card role="alert">
          <p className="text-sm font-medium text-coral-dark">Gagal memuat saldo {gagal.length} orang.</p>
          <p className="mt-1 text-sm text-steel">Data mereka tidak ditampilkan. Coba lagi untuk memuat ulang.</p>
          <Button variant="outline" size="sm" onClick={() => void daftarQ.refetch()} className="mt-2">
            Coba lagi
          </Button>
        </Card>
      )}

      {ditolak ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Tidak punya akses daftar orang.</p>
        </Card>
      ) : daftarQ.isPending || daftarQ.isError || penggunaQ.isPending || penggunaQ.isError ? (
        <StatusAsync
          status={daftarQ.isPending || penggunaQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftarQ.error ? pesanError((daftarQ.error as { code?: string }).code ?? '', 'Gagal memuat saldo.') : 'Gagal memuat daftar orang.'}
          cobaLagi={() => { void penggunaQ.refetch(); void daftarQ.refetch(); }}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : tampil.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {cariTunda.trim() === '' ? 'Belum ada saldo yang tercatat.' : 'Tidak ada nama yang cocok dengan pencarian.'}
          </p>
        </Card>
      ) : (
        <>
          {!desktop && (
          <ul className="flex flex-col gap-2">
            {tampil.map((r) => {
              const aktif = riwayatUser === r.user_id;
              return (
                <li key={r.user_id} className={cn(cardVariants(), 'flex flex-col gap-2')}>
                  <div className="flex flex-col gap-1 rounded-lg">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">{r.nama}</p>
                      <span className="text-base font-bold text-ink">
                        {r.CUTI.saldo} <span className="text-xs font-normal text-steel">cuti</span>
                      </span>
                    </div>
                    <div>{lencanaHangus(r)}</div>
                    <div className="pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRiwayatUser(aktif ? null : r.user_id)}
                        aria-expanded={aktif}
                      >
                        {aktif ? 'Tutup riwayat' : 'Lihat riwayat'}
                      </Button>
                    </div>
                  </div>
                  {aktif && (
                    <div className="border-t border-hairline pt-2">
                      {riwayatQ.isPending || riwayatQ.isError ? (
                        <StatusAsync
                          status={riwayatQ.isPending ? 'memuat' : 'gagal'}
                          kosong={false}
                          salah={riwayatQ.error ? pesanError((riwayatQ.error as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : ''}
                          cobaLagi={() => void riwayatQ.refetch()}
                          offline={!navigator.onLine}
                        >{() => null}</StatusAsync>
                      ) : mutasiTampil.length === 0 ? (
                        <p role="status" className="text-sm text-steel">Belum ada mutasi.</p>
                      ) : (
                        <>
                        {riwayatTerpotong && <p className="text-xs text-steel">{`Menampilkan ${BATAS_RIWAYAT} terbaru dari ${mutasiTersaring.length} mutasi.`}</p>}
                        <ul className="flex flex-col gap-1">
                          {mutasiTampil.map((m) => (
                            <li key={m.id} className="text-xs text-steel">
                              {labelTanggalPanjang(m.tanggal)} · {m.jenis === 'CUTI' ? 'Cuti' : m.jenis} {m.delta > 0 ? '+' : ''}{m.delta} hari · {labelSumberMutasi(m.sumber)}
                              {m.kedaluwarsa ? ` · hangus ${m.kedaluwarsa}` : ''}{m.catatan !== '' ? ` · ${m.catatan}` : ''}
                              {isEarnPH(m) && (
                                <Button size="sm" variant="outline" onClick={() => bukaKoreksi(m)} className="ml-2">
                                  Ubah kedaluwarsa
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          )}
          {desktop && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead><Button variant="ghost" size="sm" onClick={() => ubahUrut('nama')}>Nama ↕</Button></TableHead>
                <TableHead><Button variant="ghost" size="sm" onClick={() => ubahUrut('cuti')}>Saldo cuti ↕</Button></TableHead>
                <TableHead>Jatah per tahun</TableHead>
                <TableHead title="Libur pengganti (PH)"><Button variant="ghost" size="sm" onClick={() => ubahUrut('ph')}>PH ↕</Button></TableHead>
                <TableHead><Button variant="ghost" size="sm" onClick={() => ubahUrut('hangus')}>Hangus dekat ↕</Button></TableHead>
                <TableHead className="text-right"><span className="sr-only">Aksi</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tampil.map((r) => {
                const aktif = riwayatUser === r.user_id;
                return (
                  <TableRow
                    key={r.user_id}
                    className={cn(
                      'transition-colors hover:bg-canvas-subtle',
                      aktif && 'bg-canvas-subtle font-medium',
                    )}
                  >
                    <TableCell>
                      <p className="font-semibold text-ink">{r.nama}</p>
                    </TableCell>
                    <TableCell>
                      <span className="text-base font-bold text-ink">{r.CUTI.saldo}</span>
                    </TableCell>
                    <TableCell className="text-steel">{r.CUTI.jatah_tahunan}</TableCell>
                    <TableCell className="text-steel">{r.PH.saldo}</TableCell>
                    <TableCell>{lencanaHangus(r) ?? <span className="text-xs text-steel">—</span>}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRiwayatUser(aktif ? null : r.user_id)}
                        aria-expanded={aktif}
                      >
                        {aktif ? 'Tutup riwayat' : 'Lihat riwayat'}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          )}

          {riwayatUser !== null && (
            <section aria-label="Riwayat mutasi" className={cardVariants()}>
              <h2 className="text-base font-medium text-ink">
                Riwayat {riwayatQ.data?.nama || tampil.find((x) => x.user_id === riwayatUser)?.nama || daftarQ.data?.baris.find((x) => x.user_id === riwayatUser)?.nama || 'karyawan'}
              </h2>
              {riwayatQ.isPending || riwayatQ.isError ? (
                <StatusAsync
                  status={riwayatQ.isPending ? 'memuat' : 'gagal'}
                  kosong={false}
                  salah={riwayatQ.error ? pesanError((riwayatQ.error as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : ''}
                  cobaLagi={() => void riwayatQ.refetch()}
                  offline={!navigator.onLine}
                >{() => null}</StatusAsync>
              ) : mutasiTampil.length === 0 ? (
                <p role="status" className="mt-2 text-sm text-steel">Belum ada mutasi.</p>
              ) : (
                <>
                {riwayatTerpotong && <p className="text-xs text-steel">{`Menampilkan ${BATAS_RIWAYAT} terbaru dari ${mutasiTersaring.length} mutasi.`}</p>}
                <ul className="mt-2 flex flex-col gap-1">
                  {mutasiTampil.map((m) => (
                    <li key={m.id} className="text-sm text-steel">
                      {labelTanggalPanjang(m.tanggal)} · {m.jenis === 'CUTI' ? 'Cuti' : m.jenis} {m.delta > 0 ? '+' : ''}{m.delta} hari · {labelSumberMutasi(m.sumber)}
                      {m.kedaluwarsa ? ` · hangus ${m.kedaluwarsa}` : ''}{m.catatan !== '' ? ` · ${m.catatan}` : ''}
                      {isEarnPH(m) && (
                        <Button size="sm" variant="outline" onClick={() => bukaKoreksi(m)} className="ml-2">
                          Ubah kedaluwarsa
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                </>
              )}
            </section>
          )}

          <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm text-steel">
            <p role="status">{terpotong ? `Total ${terurut.length} orang (dari ${totalRoster} roster)` : `Total ${terurut.length} orang`}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setHalaman((h) => Math.max(1, h - 1))} disabled={halamanAktif <= 1}>
                Sebelumnya
              </Button>
              <Button variant="outline" size="sm" onClick={() => setHalaman((h) => h + 1)} disabled={halamanAktif * PER_HALAMAN >= terurut.length}>
                Berikutnya
              </Button>
            </div>
          </nav>
        </>
      )}

      <Dialog
        isOpen={dialog}
        onOpenChange={(buka) => { if (!buka) setDialog(false); }}
        isDismissable={false}
        isKeyboardDismissDisabled={sibuk}
        tombolTutup={false}
        className="flex w-[min(36rem,calc(100vw-3rem))] flex-col gap-3"
      >
        <DialogHeader className="pr-0">
          <DialogTitle>Sesuaikan saldo</DialogTitle>
          <DialogDescription>Penyesuaian tercatat di ledger dan butuh alasan.</DialogDescription>
        </DialogHeader>
        <PilihPengguna nilai={user} ubah={setUser} label="ID user" />
        <Label>
          Jenis
          <NativeSelect value={jenisAdjust} onChange={(e) => setJenisAdjust(e.target.value)}>
            <option value="CUTI">Cuti</option>
            <option value="PH">PH</option>
          </NativeSelect>
        </Label>
        <Label>
          Delta (+/- hari)
          <Input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} />
        </Label>
        <Label>
          Catatan (wajib)
          <Input value={catatan} onChange={(e) => setCatatan(e.target.value)} />
        </Label>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <div className="flex gap-2">
          <Button onClick={() => void simpan()} disabled={sibuk} className="flex-1">
            {sibuk ? 'Menyimpan…' : 'Simpan penyesuaian'}
          </Button>
        </div>
        <DialogClose className="w-full" disabled={sibuk}>Batal</DialogClose>
      </Dialog>

      <Dialog
        isOpen={koreksiMutasi !== null}
        onOpenChange={(buka) => { if (!buka) setKoreksiMutasi(null); }}
        isDismissable={false}
        isKeyboardDismissDisabled={koreksiSibuk}
        tombolTutup={false}
        className="flex w-[min(36rem,calc(100vw-3rem))] flex-col gap-3"
      >
        <DialogHeader className="pr-0">
          <DialogTitle>Ubah kedaluwarsa</DialogTitle>
          <DialogDescription>Koreksi tanggal hangus baris PH. Catatan wajib diisi.</DialogDescription>
        </DialogHeader>
        {koreksiMutasi !== null && (
          <p className="text-sm text-steel">
            {koreksiMutasi.tanggal} · {koreksiMutasi.jenis} +{koreksiMutasi.delta} · {labelSumberMutasi(koreksiMutasi.sumber)}
          </p>
        )}
        <Label>
          Kedaluwarsa (kosongkan bila tanpa batas)
          <Input type="date" value={koreksiKedaluwarsa} onChange={(e) => setKoreksiKedaluwarsa(e.target.value)} />
        </Label>
        <Label>
          Catatan (wajib)
          <Input value={koreksiCatatan} onChange={(e) => setKoreksiCatatan(e.target.value)} />
        </Label>
        {koreksiSalah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{koreksiSalah}</p>}
        <div className="flex gap-2">
          <Button onClick={() => void simpanKoreksi()} disabled={koreksiSibuk} className="flex-1">
            {koreksiSibuk ? 'Menyimpan…' : 'Simpan koreksi'}
          </Button>
        </div>
        <DialogClose className="w-full" disabled={koreksiSibuk}>Batal</DialogClose>
      </Dialog>

      <Dialog
        isOpen={imporBuka}
        onOpenChange={(buka) => { if (!buka) setImporBuka(false); }}
        isDismissable={false}
        isKeyboardDismissDisabled={imporSibuk || imporTerapSibuk}
        tombolTutup={false}
        className="flex w-[min(36rem,calc(100vw-3rem))] flex-col gap-3"
      >
        <DialogHeader className="pr-0">
          <DialogTitle>Impor saldo</DialogTitle>
          <DialogDescription>Tempel array JSON mutasi, pratinjau dulu, lalu terapkan.</DialogDescription>
        </DialogHeader>
        <Label>
          Data JSON
          <Textarea
            value={imporTeks}
            onChange={(e) => setImporTeks(e.target.value)}
            rows={6}
            placeholder='[{"user":"u-ayu","jenis":"PH","jumlah":1,"tanggal":"2026-10-01"}]'
          />
        </Label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={imporCoba}
            onChange={(e) => setImporCoba(e.target.checked)}
          />
          Coba dulu (dry-run)
        </label>
        {imporSalah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{imporSalah}</p>}
        {imporHasil !== null && (
          <div className="flex flex-col gap-2">
            <p role="status" className="text-sm text-steel">Dibuat {imporHasil.dibuat} · Dilewati {imporHasil.dilewati}</p>
            {imporHasil.galat.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Baris</TableHead>
                    <TableHead>Pesan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {imporHasil.galat.map((g, i) => (
                    <TableRow key={i}>
                      <TableCell>{g.baris ?? '—'}</TableCell>
                      <TableCell>{g.pesan}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p role="status" className="text-sm text-steel">Tidak ada galat.</p>
            )}
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void pratinjauImpor()} disabled={imporSibuk || imporTerapSibuk} className="flex-1">
            {imporSibuk ? 'Mempratinjau…' : 'Pratinjau'}
          </Button>
          <Button onClick={() => void terapkanImpor()} disabled={imporSibuk || imporTerapSibuk || perluPratinjau} className="flex-1">
            {imporTerapSibuk ? 'Menerapkan…' : 'Terapkan'}
          </Button>
        </div>
        {perluPratinjau && <p className="text-xs text-steel">Pratinjau dulu sebelum menerapkan.</p>}
        <DialogClose className="w-full" disabled={imporSibuk || imporTerapSibuk}>Batal</DialogClose>
      </Dialog>
    </div>
  );
}
