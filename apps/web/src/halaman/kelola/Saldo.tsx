import { useEffect, useMemo, useState } from 'react';
import { CaretRight, DotsThree } from '@phosphor-icons/react';
import { Menu, MenuItem, MenuTrigger, Popover, ToggleButton } from 'react-aria-components';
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
import { kelasPil } from '@/komponen/ui/tabs';
import { klien } from '../../lib/api';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { LembarBawah } from '../../komponen/LembarBawah';
import { Pilih } from '../../komponen/Pilih';
import { PilihPengguna } from '../../komponen/PilihPengguna';
import { StatusAsync } from '../../komponen/StatusAsync';
import { cn } from '@/lib/utils';
import {
  barisRiwayatSaldo,
  barisRingkasanSaldo,
  filterDivisi,
  filterHangus,
  filterMutasi,
  filterSaldo,
  kedaluwarsaTerdekat,
  labelSisaHari,
  parseImporJson,
  sisaHariHangus,
  totalSaldo,
  urutSaldo,
  validasiAdjust,
  validasiKoreksiKedaluwarsa,
  type KunciUrutSaldo,
} from './saldo-helpers';
import { BATAS_RIWAYAT, labelSumberMutasi, PanelRiwayatSaldo } from './PanelRiwayatSaldo';
import { labelTanggalPanjang } from '@/lib/tanggal-wib';

const PER_HALAMAN = 20;

type RosterUntukSaldo = PenggunaResponse & { ditolak?: boolean };

function adalahForbidden(e: unknown): boolean {
  return e instanceof ApiError && (e.status === 403 || e.code === 'forbidden');
}

function LencanaHangus({ baris }: { baris: SaldoRow }) {
  const sisa = sisaHariHangus(baris);
  if (sisa === null) return null;
  return <Badge variant="tunggu">{labelSisaHari(sisa)}</Badge>;
}

function KartuStat({ label, nilai, kecil }: { label: string; nilai: string | number; kecil?: string }) {
  return (
    <div className={cn(cardVariants({ variant: 'default' }), 'p-3 md:p-6')}>
      <span className="text-xs font-medium text-steel">{label}</span>
      <p className="mt-1 text-xl font-semibold tracking-tight text-ink">
        {nilai}
        {kecil && <span className="ml-1 text-sm font-normal text-steel">{kecil}</span>}
      </p>
    </div>
  );
}

// HR balances overview + per-person ledger drawer. The list is one request:
// `?semua=1` for HR (full scope), no param for a Kepala Divisi (the server
// already narrows it to their division). The roster directory is only used
// for division names and never blocks the table. The ledger of one person is
// fetched when the drawer opens.
export function Saldo() {
  const [cari, setCari] = useState('');
  const [divisi, setDivisi] = useState('');
  const [hanyaHangus, setHanyaHangus] = useState(false);
  const [urut, setUrut] = useState<{ kunci: KunciUrutSaldo; arah: 1 | -1 }>({ kunci: 'nama', arah: 1 });
  const [halaman, setHalaman] = useState(1);
  const [riwayatUser, setRiwayatUser] = useState<string | null>(null);
  const [panelBuka, setPanelBuka] = useState(false);
  const [jenis, setJenis] = useState<'' | 'CUTI' | 'PH'>('');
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
  // alongside its own close so the page notice survives; the open buttons
  // already clear it on the next open.
  useEffect(() => {
    if (!dialog) {
      setUser('');
      setJenisAdjust('CUTI');
      setDelta('');
      setCatatan('');
      setSalah('');
    }
  }, [dialog]);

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

  // One responsive list: matchMedia picks the layout (md breakpoint) so each
  // row mounts once instead of twice.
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

  // Scope decides the request. `today` is shared and cached by the Kelola
  // shell, so this normally costs no extra round trip.
  const today = useToday();
  const hr = today.data?.lingkup === 'semua';

  const daftarQ = useQueryAman<SaldoRow[]>(
    ['kelola-saldo', hr ? 'semua' : 'divisi'],
    () => klien.get<SaldoRow[]>(hr ? '/hris/balances?semua=1' : '/hris/balances'),
    { enabled: today.isSuccess },
  );

  // Division names only: the table never waits for this request, and a 403
  // (head without directory access) just hides the division filter.
  const penggunaQ = useQueryAman<RosterUntukSaldo>(['pengguna'], async () => {
    try {
      return await klien.get<PenggunaResponse>('/hris/pengguna');
    } catch (e) {
      if (adalahForbidden(e)) return { pengguna: [], ditolak: true };
      throw e;
    }
  });

  const ditolak = adalahForbidden(daftarQ.error);

  const riwayatQ = useQueryAman(
    ['kelola-mutasi', riwayatUser ?? ''],
    () => klien.get<{ user_id: string; nama: string; mutasi: MutasiItem[] }>(`/hris/balances/mutations?user=${encodeURIComponent(riwayatUser ?? '')}`),
    { enabled: riwayatUser !== null },
  );

  const semuaBaris = useMemo(() => daftarQ.data ?? [], [daftarQ.data]);
  const divisiPer = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of penggunaQ.data?.pengguna ?? []) if (p.divisi !== '') m.set(p.id, p.divisi);
    return m;
  }, [penggunaQ.data]);
  const opsiDivisi = useMemo(() => {
    const ada = new Set<string>();
    for (const r of semuaBaris) {
      const d = divisiPer.get(r.user_id);
      if (d) ada.add(d);
    }
    return [...ada].sort((a, b) => a.localeCompare(b, 'id'));
  }, [semuaBaris, divisiPer]);

  const total = useMemo(() => totalSaldo(semuaBaris), [semuaBaris]);

  const disaring = useMemo(() => {
    let baris = filterSaldo(semuaBaris, cari);
    baris = filterDivisi(baris, divisi, divisiPer);
    if (hanyaHangus) baris = filterHangus(baris);
    return baris;
  }, [semuaBaris, cari, divisi, divisiPer, hanyaHangus]);
  const terurut = useMemo(() => urutSaldo(disaring, urut.kunci, urut.arah), [disaring, urut]);
  const totalHalaman = Math.max(1, Math.ceil(terurut.length / PER_HALAMAN));
  const halamanAktif = Math.min(halaman, totalHalaman);
  const tampil = useMemo(() => terurut.slice((halamanAktif - 1) * PER_HALAMAN, halamanAktif * PER_HALAMAN), [terurut, halamanAktif]);

  const barisPanel = useMemo(() => semuaBaris.find((r) => r.user_id === riwayatUser) ?? null, [semuaBaris, riwayatUser]);
  const mutasiTersaring = useMemo(() => filterMutasi(riwayatQ.data?.mutasi ?? [], jenis), [riwayatQ.data, jenis]);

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

  const ubahUrut = (kunci: KunciUrutSaldo) => {
    setUrut((s) => ({ kunci, arah: s.kunci === kunci ? ((s.arah === 1 ? -1 : 1) as 1 | -1) : 1 }));
    setHalaman(1);
  };

  const bukaPanel = (id: string) => {
    setRiwayatUser(id);
    setJenis('');
    setPanelBuka(true);
  };

  const refetchSemua = () => {
    void daftarQ.refetch();
    if (riwayatUser !== null) void riwayatQ.refetch();
  };

  const KETERANGAN = [
    { kode: 'PH', arti: 'Libur pengganti, +1 per masuk valid di hari libur, kedaluwarsa libur +3 bulan' },
    { kode: 'CUTI', arti: 'Jatah tahunan 12 hari, tanpa kedaluwarsa di versi ini' },
    { kode: 'hangus_dekat', arti: 'PH yang kedaluwarsa 0–14 hari dari hari ini WIB; ringkasan, badge, dan label memakai hitungan yang sama (jendela peringatan 14 hari)' },
    { kode: 'sumber', arti: 'PENGAJUAN / PENGEMBALIAN / KEDALUWARSA / PENYESUAIAN / JADWAL_LAMA / JATAH' },
  ];
  const tanggalHariIni = () => {
    const kini = new Date();
    return `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}-${String(kini.getDate()).padStart(2, '0')}`;
  };

  // List export: the summary of the rows currently shown (all pages).
  const eksporDaftar = async () => {
    if (eksporSibuk) return;
    setEksporSibuk(true);
    try {
      await eksporXlsx(`saldo-${tanggalHariIni()}.xlsx`, [
        ['Ringkasan', barisRingkasanSaldo(terurut)],
        ['Keterangan', KETERANGAN],
      ]);
    } finally {
      setEksporSibuk(false);
    }
  };

  // Drawer export: that person's summary row plus their (filtered) ledger.
  const eksporRiwayat = async () => {
    if (eksporSibuk || riwayatUser === null) return;
    setEksporSibuk(true);
    try {
      const pemilik = {
        user_id: riwayatQ.data?.user_id ?? riwayatUser,
        nama: riwayatQ.data?.nama || barisPanel?.nama || '',
      };
      const idAman = pemilik.user_id.replace(/[^A-Za-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
      const nama = idAman !== '' ? `saldo-${tanggalHariIni()}-${idAman}.xlsx` : `saldo-${tanggalHariIni()}.xlsx`;
      await eksporXlsx(nama, [
        ['Ringkasan', barisRingkasanSaldo(barisPanel ? [barisPanel] : [])],
        [`Riwayat-${pemilik.user_id}`.slice(0, 31), barisRiwayatSaldo(mutasiTampil, pemilik)],
        ['Keterangan', KETERANGAN],
      ]);
    } finally {
      setEksporSibuk(false);
    }
  };

  const bukaSesuaikan = (idAwal: string) => {
    setSalah('');
    setOk('');
    setUser(idAwal);
    setDialog(true);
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
      refetchSemua();
      // The adjusted person may differ from the open drawer; refresh theirs too.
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
      refetchSemua();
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
      refetchSemua();
    } catch (e) {
      setImporSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengimpor saldo.');
    } finally {
      setImporTerapSibuk(false);
    }
  };

  // Dry-run mode forces a preview before apply; untoggling it lets HR apply
  // directly. The preview itself always writes nothing (coba: true).
  const perluPratinjau = imporCoba && (imporHasil === null || !imporHasil.coba);

  const urutanKolom = (kunci: KunciUrutSaldo) =>
    urut.kunci === kunci ? (urut.arah === 1 ? 'ascending' : 'descending') : 'none';
  const tombolUrut = (kunci: KunciUrutSaldo, label: string) => (
    <Button variant="ghost" size="sm" onClick={() => ubahUrut(kunci)}>{label} ↕</Button>
  );
  const divisiDari = (r: SaldoRow) => divisiPer.get(r.user_id) ?? '';
  const memuat = today.isPending || (today.isSuccess && daftarQ.isPending);
  const gagalMuat = today.isError || daftarQ.isError;
  const tanpaFilter = cari.trim() === '' && divisi === '' && !hanyaHangus;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-medium tracking-tight text-ink">Saldo cuti dan PH</h1>
          <p className="mt-1 text-sm text-steel">Ringkasan per orang dan riwayat mutasi. Penyesuaian hanya oleh HR.</p>
        </div>
        <MenuTrigger>
          <Button variant="outline" size="icon" aria-label="Menu lainnya">
            <DotsThree size={22} weight="bold" aria-hidden />
          </Button>
          <Popover placement="bottom end" className="min-w-44 rounded-xl border border-hairline bg-canvas p-1 shadow-[0_8px_24px_rgb(0_0_0/0.14)]">
            <Menu
              aria-label="Menu lainnya"
              className="outline-none"
              onAction={(k) => {
                if (k === 'ekspor') void eksporDaftar();
                if (k === 'impor') {
                  setImporSalah('');
                  setImporHasil(null);
                  setImporBuka(true);
                }
              }}
            >
              <MenuItem
                id="ekspor"
                isDisabled={semuaBaris.length === 0 || eksporSibuk}
                className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm text-ink outline-none data-disabled:text-steel data-focused:bg-accent"
              >
                {eksporSibuk ? 'Mengekspor…' : 'Ekspor XLSX'}
              </MenuItem>
              {hr && (
                <MenuItem id="impor" className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm text-ink outline-none data-focused:bg-accent">
                  Impor saldo
                </MenuItem>
              )}
            </Menu>
          </Popover>
        </MenuTrigger>
      </div>

      {daftarQ.isSuccess && !ditolak && (
        <section aria-label="Ringkasan saldo" className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          <KartuStat label="Orang" nilai={total.orang} />
          <KartuStat label="Sisa cuti" nilai={total.cuti} kecil="hari" />
          <KartuStat label="Sisa PH" nilai={total.ph} kecil="hari" />
          <button
            type="button"
            aria-pressed={hanyaHangus}
            onClick={() => { setHanyaHangus((v) => !v); setHalaman(1); }}
            className={cn(
              cardVariants({ variant: 'default' }),
              'p-3 md:p-6 cursor-pointer text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              hanyaHangus && 'border-ink bg-surface-yellow',
            )}
          >
            <span className="text-xs font-medium text-steel">PH hangus ≤14 hari</span>
            <p className="mt-1 text-xl font-semibold tracking-tight text-ink">
              {total.hangus}
              <span className="ml-1 text-sm font-normal text-steel">orang</span>
            </p>
          </button>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 md:flex md:items-end md:gap-3">
        <Label className={cn(opsiDivisi.length === 0 && 'col-span-2', 'md:w-72')}>
          Cari nama
          <Input
            type="search"
            ukuran="filter"
            value={cari}
            onChange={(e) => { setCari(e.target.value); setHalaman(1); }}
            placeholder="Nama atau ID"
          />
        </Label>
        {opsiDivisi.length > 0 && (
          <div className="md:w-56">
            <Pilih
              label="Divisi"
              nilai={divisi}
              ubah={(v) => { setDivisi(v); setHalaman(1); }}
              opsi={[{ kunci: '', label: 'Semua divisi' }, ...opsiDivisi.map((d) => ({ kunci: d, label: d }))]}
            />
          </div>
        )}
        <ToggleButton
          isSelected={hanyaHangus}
          onChange={(v) => { setHanyaHangus(v); setHalaman(1); }}
          className={cn(kelasPil, 'data-selected:border-primary data-selected:bg-primary data-selected:text-primary-foreground md:min-h-9')}
        >
          PH akan hangus
        </ToggleButton>
        {hr && (
          <Button className="md:ml-auto" onClick={() => bukaSesuaikan('')}>Sesuaikan saldo</Button>
        )}
      </div>
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      {ditolak ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Tidak punya akses daftar orang.</p>
        </Card>
      ) : memuat || gagalMuat ? (
        <StatusAsync
          status={memuat ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftarQ.error ? pesanError((daftarQ.error as { code?: string }).code ?? '', 'Gagal memuat saldo.') : 'Gagal memuat saldo.'}
          cobaLagi={() => { void today.refetch(); void daftarQ.refetch(); }}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : tampil.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {tanpaFilter ? 'Belum ada saldo yang tercatat.' : 'Tidak ada orang yang cocok dengan filter.'}
          </p>
        </Card>
      ) : (
        <>
          {!desktop && (
            <ul className="flex flex-col overflow-hidden rounded-2xl border border-hairline bg-canvas">
              {tampil.map((r) => (
                <li key={r.user_id} className="border-b border-hairline-soft last:border-0">
                  <button
                    type="button"
                    onClick={() => bukaPanel(r.user_id)}
                    aria-label={`Lihat riwayat ${r.nama}`}
                    className="flex min-h-14 w-full cursor-pointer items-center gap-2 px-4 py-3 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-ink">{r.nama}</span>
                        {divisiDari(r) !== '' && <span className="shrink-0 text-xs text-steel">{divisiDari(r)}</span>}
                      </span>
                      <span className="text-xs text-steel">cuti {r.CUTI.saldo}/{r.CUTI.jatah_tahunan} · PH {r.PH.saldo}</span>
                      <LencanaHangus baris={r} />
                    </span>
                    <CaretRight size={16} aria-hidden className="shrink-0 text-steel" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {desktop && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead aria-sort={urutanKolom('nama')}>{tombolUrut('nama', 'Nama')}</TableHead>
                  <TableHead aria-sort={urutanKolom('cuti')}>{tombolUrut('cuti', 'Sisa cuti / jatah')}</TableHead>
                  <TableHead aria-sort={urutanKolom('ph')} title="Libur pengganti (PH)">{tombolUrut('ph', 'PH')}</TableHead>
                  <TableHead aria-sort={urutanKolom('hangus')}>{tombolUrut('hangus', 'Hangus terdekat')}</TableHead>
                  <TableHead className="w-10"><span className="sr-only">Buka</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tampil.map((r) => {
                  const aktif = panelBuka && riwayatUser === r.user_id;
                  const terdekat = kedaluwarsaTerdekat(r);
                  return (
                    <TableRow
                      key={r.user_id}
                      onClick={() => bukaPanel(r.user_id)}
                      className={cn('cursor-pointer transition-colors hover:bg-canvas-subtle', aktif && 'bg-canvas-subtle')}
                    >
                      <TableCell>
                        <button
                          type="button"
                          aria-label={`Lihat riwayat ${r.nama}`}
                          onClick={(e) => { e.stopPropagation(); bukaPanel(r.user_id); }}
                          className="flex flex-col items-start rounded-md text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <span className="font-semibold text-ink">{r.nama}</span>
                          {divisiDari(r) !== '' && <span className="text-xs text-steel">{divisiDari(r)}</span>}
                        </button>
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold text-ink">{r.CUTI.saldo}</span>
                        <span className="text-steel"> / {r.CUTI.jatah_tahunan}</span>
                      </TableCell>
                      <TableCell className="text-ink">{r.PH.saldo}</TableCell>
                      <TableCell>
                        {terdekat ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-ink">{labelTanggalPanjang(terdekat)}</span>
                            <LencanaHangus baris={r} />
                          </div>
                        ) : (
                          <span className="text-xs text-steel">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-steel">
                        <CaretRight size={16} aria-hidden />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm text-steel">
            <p role="status">{`Total ${terurut.length} orang`}</p>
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

      <LembarBawah
        sisi="kanan"
        tutupLuar
        terbuka={panelBuka}
        tutup={() => setPanelBuka(false)}
        judul={riwayatQ.data?.nama || barisPanel?.nama || 'Riwayat saldo'}
      >
        <PanelRiwayatSaldo
          baris={barisPanel}
          mutasi={mutasiTampil}
          total={mutasiTersaring.length}
          status={riwayatQ.isPending ? 'memuat' : riwayatQ.isError ? 'gagal' : 'siap'}
          galat={riwayatQ.error}
          jenis={jenis}
          ubahJenis={setJenis}
          bolehUbah={hr}
          sibukEkspor={eksporSibuk}
          sesuaikan={() => bukaSesuaikan(riwayatUser ?? '')}
          ekspor={() => void eksporRiwayat()}
          koreksi={bukaKoreksi}
          muatUlang={() => void riwayatQ.refetch()}
        />
      </LembarBawah>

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
          <DialogTitle>Koreksi kedaluwarsa</DialogTitle>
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
