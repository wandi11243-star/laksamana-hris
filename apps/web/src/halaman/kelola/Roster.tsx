import { useEffect, useMemo, useState } from 'react';
import {
  pesanError,
  type Divisi,
  type RekapRoster,
  type RosterAturan,
  type RosterBulan,
  type Shift,
  type TodayResponse,
  type RosterRingkasan,
  type RosterSelesaiResponse,
} from '@laksamana/api';
import type { MetaHalaman, RosterSimpanItem, AktivitasRosterResponse } from '@laksamana/api';
import { Link, useSearchParams } from 'react-router';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/komponen/ui/dialog';
import { Lock } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { CalendarCheck } from '@phosphor-icons/react';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/komponen/ui/tabs';
import { cn } from '@/lib/utils';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';
import { TabHub } from '../../komponen/TabHub';
import { RiwayatRoster } from './RiwayatRoster';
import { TAB_JADWAL } from '../../komponen/hubKelola';
import { bulanSasaran, statusKelengkapan } from './roster-kelengkapan';
import {
  bagiMinggu,
  kunciSel,
  petaBaseline,
  susunBatch,
  type SelRoster,
  type StagedRoster,
} from './roster-batch';

// Monthly roster grid (ADR-0012 J6-J8): crew rows, date columns, shift
// cells. Edits stage locally and save once as a batch; warnings never
// block. Desktop shows the whole month in an inner scroll box; phones page
// per week so the page itself never scrolls sideways. Heads plan their own
// Divisi (the server enforces it); crew is refused by the API.

type Tab = 'ringkasan' | 'grid' | 'rekap' | 'riwayat';

const HARI_NAMA = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function namaHari(tgl: string): string {
  const d = new Date(`${tgl}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return HARI_NAMA[d.getDay()] ?? '';
}

function labelMinggu(minggu: string[]): string {
  if (minggu.length === 0) return '';
  const potong = (t: string): string => t.slice(8).replace(/^0/, '');
  return `${potong(minggu[0] ?? '')}–${potong(minggu[minggu.length - 1] ?? '')}`;
}

export function Roster() {
  const [searchParams] = useSearchParams();
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const [tab, setTab] = useState<Tab>(searchParams.get('tampilan') === 'ringkasan' ? 'ringkasan' : 'grid');
  const [bulan, setBulan] = useState(searchParams.get('bulan') ?? '');
  const [konfirmasiSelesai, setKonfirmasiSelesai] = useState(false);
  const [divisiKonfirmasi, setDivisiKonfirmasi] = useState<RosterRingkasan['divisi'][number] | null>(null);
  const [divisi, setDivisi] = useState(searchParams.get('divisi') ?? '');
  const [minggu, setMinggu] = useState(0);
  const [tahap, setTahap] = useState<StagedRoster>(new Map());
  const [pilihBanyak, setPilihBanyak] = useState(false);
  const [terpilih, setTerpilih] = useState<Set<string>>(new Set());
  const [editor, setEditor] = useState<{ u: string; d: string } | 'massal' | null>(null);
  const [shiftKode, setShiftKode] = useState('');
  const [jamMulai, setJamMulai] = useState('');
  const [jamSelesai, setJamSelesai] = useState('');
  const [catatan, setCatatan] = useState('');
  const [catatanHR, setCatatanHR] = useState('');
  const [editorAwal, setEditorAwal] = useState({ shiftKode: '', jamMulai: '', jamSelesai: '', catatan: '' });
  const [peringatan, setPeringatan] = useState<string[]>([]);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    if (searchParams.has('tampilan') || today.data == null) return;
    setTab(today.data.lingkup === 'semua' ? 'ringkasan' : 'grid');
  }, [searchParams, today.data?.lingkup]);

  const divisiSemua = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const pengaturan = useQueryAman(['pengaturan'], () => klien.get<Record<string, unknown>>('/hris/settings'));
  const bulanAwal = bulanSasaran(today.data?.tgl ?? new Date().toISOString().slice(0, 10), Number(pengaturan.data?.rosterHariMulai ?? 20));
  const bulanAktif = bulan || bulanAwal;
  const ringkasan = useQueryAman(['roster-ringkasan', bulanAktif], () =>
    klien.get<RosterRingkasan>(`/hris/kelola/roster/ringkasan?bulan=${bulanAktif}`),
  );
  const bolehTulis = today.data != null && today.data.lingkup !== 'sendiri' && ringkasan.data?.terkunci !== true;
  const grid = useQueryAman(['roster', bulanAktif, divisi], () =>
    klien.get<RosterBulan>(`/hris/roster?bulan=${bulanAktif}&divisi=${encodeURIComponent(divisi)}`),
  { enabled: divisi !== '' });
  const rekap = useQueryAman(['roster-rekap', bulanAktif, divisi], () =>
    klien.get<RekapRoster>(`/hris/roster/rekap?bulan=${bulanAktif}&divisi=${encodeURIComponent(divisi)}`),
  { enabled: tab === 'rekap' && divisi !== '' });
  const hr = grid.data?.bolehDivisi === null;
  const aktivitasTerbaru = useQueryAman(['roster-aktivitas-terbaru', bulanAktif, divisi], () => {
    const p = new URLSearchParams({ bulan: bulanAktif, divisi, page: '1', per_page: '3' });
    return klien.halaman<AktivitasRosterResponse['data'], MetaHalaman>(`/hris/kelola/roster/aktivitas?${p}`);
  }, { enabled: hr && divisi !== '' });

  const data = grid.data;
  const ringkasanTerpilih = ringkasan.data?.divisi.find((d) => d.kode === divisi);
  const HR = today.data?.lingkup === 'semua';
  // HR plans every shift Divisi; a head only the ones the response allows.
  const opsiDivisi = useMemo(() => {
    const boleh = data?.bolehDivisi;
    const semua = (divisiSemua.data ?? []).filter((d) => d.jenis === 'shift');
    if (boleh == null) return semua;
    return semua.filter((d) => boleh.includes(d.kode));
  }, [data, divisiSemua.data]);
  useEffect(() => {
    if (divisi === '' && opsiDivisi.length > 0) setDivisi(opsiDivisi[0]?.kode ?? '');
  }, [divisi, opsiDivisi]);

  const baseline = useMemo(() => petaBaseline(data?.sel ?? []), [data]);
  const petaShift = useMemo(() => new Map((data?.shift ?? []).map((s) => [s.kode, s])), [data]);
  const namaKru = useMemo(() => new Map((data?.kru ?? []).map((k) => [k.user_id, k.nama])), [data]);

  const selEfektif = (u: string, d: string): SelRoster | undefined =>
    (tahap.has(kunciSel(u, d)) ? tahap.get(kunciSel(u, d)) : baseline.get(kunciSel(u, d))) ?? undefined;

  const kotor = useMemo(() => {
    let n = 0;
    for (const [kunci, nilai] of tahap) {
      const awal = baseline.get(kunci);
      if (nilai === null) {
        if (awal !== undefined) n += 1;
      } else if (awal === undefined || awal.t !== nilai.t || awal.m !== nilai.m || awal.s !== nilai.s || awal.n !== nilai.n) {
        n += 1;
      }
    }
    return n;
  }, [tahap, baseline]);

  // Leaving with unsaved cells warns first (web beforeunload).
  useEffect(() => {
    if (kotor === 0) return;
    const jaga = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', jaga);
    return () => window.removeEventListener('beforeunload', jaga);
  }, [kotor]);

  const gantiBulanDivisi = (b: string, dv: string) => {
    setBulan(b);
    setDivisi(dv);
    setMinggu(0);
    setTahap(new Map());
    setCatatanHR('');
    setTerpilih(new Set());
    setPeringatan([]);
    setSalah('');
    setOk('');
  };

  const ubahSelesai = async (selesai: boolean, target = ringkasanTerpilih) => {
    if (!target || !ringkasan.data || ringkasan.data.terkunci) return;
    try {
      await klien.post<RosterSelesaiResponse>('/hris/kelola/roster/selesai', {
        bulan: bulanAktif,
        divisi_id: target.divisi_id,
        selesai,
        berubah: grid.data?.berubah,
      });
      setKonfirmasiSelesai(false);
      setDivisiKonfirmasi(null);
      void ringkasan.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengubah tanda selesai.');
    }
  };

  const bukaEditor = (u: string, d: string) => {
    const ada = selEfektif(u, d);
    const def = ada ? petaShift.get(ada.t) : undefined;
    const sk = ada?.t ?? '';
    const jm = def && (def.blok?.length ?? 0) >= 2 ? '' : (ada?.m ?? '');
    const js = def && (def.blok?.length ?? 0) >= 2 ? '' : (ada?.s ?? '');
    const ct = ada?.n ?? '';
    setShiftKode(sk);
    setJamMulai(jm);
    setJamSelesai(js);
    setCatatan(ct);
    setEditorAwal({ shiftKode: sk, jamMulai: jm, jamSelesai: js, catatan: ct });
    setSalah('');
    setEditor({ u, d });
  };

  const bukaMassal = () => {
    setShiftKode('');
    setJamMulai('');
    setJamSelesai('');
    setCatatan('');
    setEditorAwal({ shiftKode: '', jamMulai: '', jamSelesai: '', catatan: '' });
    setSalah('');
    setEditor('massal');
  };

  const tutupEditor = () => {
    setEditor(null);
    setSalah('');
  };
  // Closing the editor never drops staged cells: Tampung/Kosongkan already
  // wrote to `tahap`. The guard only asks about un-staged typing.
  const kotorEditor =
    shiftKode !== editorAwal.shiftKode ||
    jamMulai !== editorAwal.jamMulai ||
    jamSelesai !== editorAwal.jamSelesai ||
    catatan !== editorAwal.catatan;
  const cegahEditor = useTanyaBuang(editor !== null, kotorEditor, false, tutupEditor);

  const shiftTerpilih: Shift | undefined = petaShift.get(shiftKode);
  const berblok = (shiftTerpilih?.blok?.length ?? 0) >= 2;

  const terapkanEditor = () => {
    if (shiftKode === '') {
      setSalah('Pilih shift.');
      return;
    }
    const nilai: SelRoster = { t: shiftKode, m: berblok ? '' : jamMulai, s: berblok ? '' : jamSelesai, n: catatan.trim() };
    if (editor === 'massal') {
      setTahap((t) => {
        const g = new Map(t);
        for (const kunci of terpilih) g.set(kunci, { ...nilai });
        return g;
      });
      setTerpilih(new Set());
      setPilihBanyak(false);
    } else if (editor) {
      setTahap((t) => new Map(t).set(kunciSel(editor.u, editor.d), nilai));
    }
    setEditor(null);
  };

  const kosongkanEditor = () => {
    if (editor === 'massal') {
      setTahap((t) => {
        const g = new Map(t);
        for (const kunci of terpilih) g.set(kunci, null);
        return g;
      });
      setTerpilih(new Set());
      setPilihBanyak(false);
    } else if (editor) {
      setTahap((t) => new Map(t).set(kunciSel(editor.u, editor.d), null));
    }
    setEditor(null);
  };

  const ketukSel = (u: string, d: string) => {
    if (pilihBanyak) {
      const kunci = kunciSel(u, d);
      setTerpilih((s) => {
        const g = new Set(s);
        if (g.has(kunci)) g.delete(kunci);
        else g.add(kunci);
        return g;
      });
      return;
    }
    bukaEditor(u, d);
  };

  const simpan = async () => {
    const batch = susunBatch(baseline, tahap);
    if (batch.isi.length === 0 && batch.hapus.length === 0) {
      setSalah('Tidak ada perubahan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const catatan = catatanHR.trim();
      const hasil = await klien.put<{ isi: number; hapus: number; berubah?: number; peringatan: string[] }>('/hris/roster', {
        ...batch,
        ...(catatan ? { catatan } : {}),
      });
      setTahap(new Map());
      setTerpilih(new Set());
      setPeringatan(hasil.peringatan ?? []);
      setOk(`Tersimpan: ${hasil.isi} isi, ${hasil.hapus} hapus.`);
      setCatatanHR('');
      void grid.refetch();
      void ringkasan.refetch();
      void aktivitasTerbaru.refetch();
      if (tab === 'rekap') void rekap.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError
        ? e.code === 'tanggal_lewat' || e.code === 'periode_terkunci' ? e.message : pesanError(e.code, e.message)
        : 'Gagal menyimpan roster.');
    } finally {
      setSibuk(false);
    }
  };

  const hari = data?.hari ?? [];
  const mingguSemua = useMemo(() => bagiMinggu(hari), [hari]);
  const mingguAktif = mingguSemua[Math.min(minggu, Math.max(mingguSemua.length - 1, 0))] ?? [];
  const kru = data?.kru ?? [];

  const selWarna = (kode: string): string => petaShift.get(kode)?.warna ?? '#7A756B';
  const tanggalTerkunci = (tgl: string) => data != null && data.bolehDivisi !== null && today.data?.tgl != null && tgl < today.data.tgl;

  // Cell identity never rides on color alone: the tint + underline carry
  // the shift hue while the kode text names it (R-25). Staged cells get a
  // deep-yellow ring (unsaved), multi-selected ones a black ring.

  const labelSel = (u: string, d: string): string => {
    const s = selEfektif(u, d);
    const nama = namaKru.get(u) ?? u;
    if (!s) return `${nama} ${d}: Belum diatur, tidak terjadwal`;
    const def = petaShift.get(s.t);
    const jam = def && (def.blok?.length ?? 0) >= 2
      ? def.blok.map((b) => `${b.mulai}-${b.selesai}`).join(', ')
      : [s.m, s.s].filter((v) => v !== '').join('-');
    return `${nama} ${d}: ${def?.nama ?? s.t}${jam !== '' ? ` ${jam}` : ''}${s.n !== '' ? ` (${s.n})` : ''}`;
  };

  const memuat = grid.isPending || divisiSemua.isPending || today.isPending;
  const gagal = grid.isError || divisiSemua.isError || today.isError;

  return (
    <>
    <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(k as Tab)}>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Roster</h1>
        <TabsList aria-label="Tampilan roster" className="gap-1">
          <TabsTrigger id="ringkasan">Ringkasan</TabsTrigger>
          <TabsTrigger id="grid">Jadwal</TabsTrigger>
          <TabsTrigger id="rekap">Rekap</TabsTrigger>
          <TabsTrigger id="riwayat">Riwayat</TabsTrigger>
        </TabsList>
      </div>
      <TabHub label="Sub-bagian jadwal" tab={TAB_JADWAL} />
      <p className="text-sm text-steel">Jadwal resmi mengikuti roster. Sel kosong berarti tidak terjadwal.</p>

      {tab !== 'ringkasan' && <div className="grid grid-cols-2 gap-2 md:grid-cols-[12rem_12rem_1fr] md:items-end">
        <Label>
          Bulan
          <Input type="month" value={bulanAktif} onChange={(e) => gantiBulanDivisi(e.target.value, divisi)} />
        </Label>
        <Label>
          Divisi
          <NativeSelect value={divisi} onChange={(e) => gantiBulanDivisi(bulanAktif, e.target.value)}>
            {opsiDivisi.map((d) => (
              <option key={d.id} value={d.kode}>{d.nama}</option>
            ))}
          </NativeSelect>
        </Label>
        {kotor > 0 && (
          <p role="status" className="text-sm font-medium text-ink max-md:col-span-2 md:text-right">
            {kotor} sel belum disimpan.
          </p>
        )}
      </div>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ringkasan.data?.terkunci && <p className="rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-steel">Periode terkunci</p>}
      {data != null && data.bolehDivisi !== null && <p className="rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-steel">Tanggal yang sudah lewat hanya bisa diubah HR.</p>}
      {peringatan.length > 0 && (
        <Card role="status">
          <p className="text-sm font-medium text-ink">Perhatian setelah simpan (tidak menghalangi):</p>
          <ul className="mt-1 flex flex-col gap-1">
            {peringatan.map((p) => (
              <li key={p} className="text-sm text-ink">{p}</li>
            ))}
          </ul>
        </Card>
      )}

      <TabsContent id="ringkasan">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-ink">Kelengkapan {new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${bulanAktif}-01T12:00:00Z`))}</h2>
              {ringkasan.data && <p className="mt-1 text-sm text-steel">
                Tenggat {new Date(`${ringkasan.data.tenggat}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.{' '}
                {ringkasan.data.divisi.filter((d) => d.selesai).length} dari {ringkasan.data.divisi.length} Divisi selesai.
              </p>}
            </div>
            <Label className="w-48">Bulan<Input type="month" value={bulanAktif} onChange={(e) => setBulan(e.target.value)} /></Label>
          </div>
          {ringkasan.isPending || ringkasan.isError || !ringkasan.data ? (
            <StatusAsync status={ringkasan.isPending ? 'memuat' : 'gagal'} kosong={false} salah="Gagal memuat ringkasan roster." cobaLagi={() => void ringkasan.refetch()} offline={!navigator.onLine}>{() => null}</StatusAsync>
          ) : ringkasan.data.divisi.length === 0 ? (
            <Card asChild><p role="status" className="text-sm text-steel">Belum ada Divisi roster.</p></Card>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-hairline bg-canvas">
              <Table className="min-w-[58rem]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Divisi</TableHead><TableHead>Kepala</TableHead><TableHead>Kelengkapan</TableHead>
                    <TableHead>Peringatan</TableHead><TableHead>Simpan terakhir</TableHead><TableHead>Status</TableHead><TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>{ringkasan.data.divisi.map((d) => <TableRow key={d.divisi_id}>
                  <TableCell className="font-medium">{d.divisi}</TableCell>
                  <TableCell>{d.kepala.map((k) => k.nama).join(', ') || '—'}</TableCell>
                  <TableCell>
                    <div className="min-w-36">
                      <div className="h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-label={`Kelengkapan ${d.divisi}`} aria-valuenow={d.persen} aria-valuemin={0} aria-valuemax={100}>
                        <span className="block h-full bg-moss-dark" style={{ width: `${d.persen}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-steel">{d.persen}% · {d.sel_kosong} sel kosong</p>
                    </div>
                  </TableCell>
                  <TableCell>{d.peringatan}</TableCell>
                  <TableCell>
                    {d.simpan_terakhir ? <>
                      <time dateTime={new Date(d.simpan_terakhir.at).toISOString()}>
                        {new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' }).format(-Math.floor((Date.now() - d.simpan_terakhir.at) / 86400000), 'day')}
                      </time>
                      <span className="block text-xs text-steel">oleh {d.simpan_terakhir.oleh}</span>
                    </> : 'Belum ada'}
                  </TableCell>
                  <TableCell>
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${!ringkasan.data.terkunci && !d.selesai && today.data?.tgl != null && today.data.tgl > ringkasan.data.tenggat ? 'bg-coral-light text-coral-dark' : 'bg-surface text-ink'}`}>
                      {ringkasan.data.terkunci ? 'Periode terkunci' : statusKelengkapan(d, ringkasan.data.tenggat, today.data?.tgl ?? '')}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => { gantiBulanDivisi(bulanAktif, d.kode); setTab('grid'); }}>Buka roster</Button>
                      {!ringkasan.data.terkunci && <Button variant="ghost" size="sm" onClick={() => {
                        if (d.selesai) void ubahSelesai(false, d);
                        else if (d.sel_kosong > 0) { setDivisiKonfirmasi(d); setKonfirmasiSelesai(true); }
                        else void ubahSelesai(true, d);
                      }}>{d.selesai ? 'Batalkan selesai' : 'Tandai selesai'}</Button>}
                    </div>
                  </TableCell>
                </TableRow>)}</TableBody>
              </Table>
            </div>
          )}
        </div>
      </TabsContent>

      <TabsContent id="grid">
        {!HR && today.data != null && ringkasanTerpilih && (
          <Card className="mb-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-ink">{ringkasanTerpilih.divisi} · {ringkasanTerpilih.persen}% lengkap</h2>
                <p className="text-sm text-steel">{ringkasanTerpilih.sel_kosong} sel kosong · {ringkasanTerpilih.peringatan} peringatan</p>
              </div>
              {ringkasan.data?.terkunci ? <span className="text-sm text-steel">Periode terkunci</span>
                : ringkasanTerpilih.selesai ? <Button variant="outline" onClick={() => void ubahSelesai(false)}>Batalkan tanda selesai</Button>
                  : <Button onClick={() => ringkasanTerpilih.sel_kosong > 0 ? setKonfirmasiSelesai(true) : void ubahSelesai(true)}>Tandai selesai</Button>}
            </div>
            {ringkasanTerpilih.selesai && <p className="text-sm text-moss-dark">Selesai dicek {new Date(ringkasanTerpilih.selesai.at).toLocaleString('id-ID')}</p>}
            {!ringkasan.data?.terkunci && <p className="text-xs text-steel">Perubahan roster berikutnya akan menghapus tanda selesai.</p>}
          </Card>
        )}
        {memuat || gagal || !data ? (
          <StatusAsync
            status={memuat ? 'memuat' : 'gagal'}
            kosong={false}
            salah={grid.error ? pesanError((grid.error as { code?: string }).code ?? '', 'Gagal memuat roster.') : ''}
            cobaLagi={() => grid.refetch()}
            offline={!navigator.onLine}
          >{() => null}</StatusAsync>
        ) : kru.length === 0 ? (
          <Card asChild>
            <p role="status" className="text-sm text-steel">Belum ada kru di divisi ini. Tambah di Kelola → Karyawan, atau cek Divisi.</p>
          </Card>
        ) : (
          <div className={cn('grid gap-4', hr && 'xl:grid-cols-[minmax(0,1fr)_21rem]')}>
          <div className="flex min-w-0 flex-col gap-4">
            {bolehTulis && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={pilihBanyak ? 'default' : 'outline'}
                  onClick={() => { setPilihBanyak((v) => !v); setTerpilih(new Set()); }}
                  aria-pressed={pilihBanyak}
                >
                  {pilihBanyak ? 'Batal pilih banyak' : 'Pilih banyak'}
                </Button>
                {pilihBanyak && terpilih.size > 0 && <Button onClick={bukaMassal}>Isi {terpilih.size} sel</Button>}
                {kotor > 0 && (
                  <Button onClick={() => void simpan()} disabled={sibuk}>
                    {sibuk ? 'Menyimpan…' : `Simpan ${kotor} perubahan`}
                  </Button>
                )}
              </div>
            )}
            {bolehTulis && kotor > 0 && <Label>Catatan untuk HR (opsional)<Input value={catatanHR} maxLength={255} onChange={(e) => setCatatanHR(e.target.value)} placeholder="Tambahkan konteks perubahan" /></Label>}
            {/* Week pager: phones only; desktop shows the whole month. */}
            {mingguSemua.length > 1 && (
              <div className="flex items-center justify-between gap-2 md:hidden">
                <Button variant="outline" onClick={() => setMinggu((m) => Math.max(m - 1, 0))} disabled={minggu === 0}>
                  Minggu lalu
                </Button>
                <p role="status" className="text-sm font-medium text-ink">Tgl {labelMinggu(mingguAktif)}</p>
                <Button
                  variant="outline"
                  onClick={() => setMinggu((m) => Math.min(m + 1, mingguSemua.length - 1))}
                  disabled={minggu >= mingguSemua.length - 1}
                >
                  Minggu depan
                </Button>
              </div>
            )}
            {/* Calendar grid: full-colour shift cells (the API carries each
                shift's warna), weekend columns tinted, empty cells quiet.
                Full-bleed colour needs dark text, so the kode renders in ink
                over the tint at 22% alpha; the kode text keeps the
                colour-never-alone rule. */}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-10 min-w-32 bg-canvas">Kru</TableHead>
                  {hari.map((h) => {
                    const d = new Date(`${h}T12:00:00`);
                    const akhirPekan = d.getDay() === 0 || d.getDay() === 6;
                    const terkunci = tanggalTerkunci(h);
                    return (
                      <TableHead
                        key={h}
                        className={cn(
                          'px-1 text-center',
                          akhirPekan && 'bg-surface',
                          !mingguAktif.includes(h) && 'hidden md:table-cell',
                        )}
                      >
                        <span className={cn('block text-xs', akhirPekan && 'text-coral-dark')}>{namaHari(h)}</span>
                        <span className="block text-sm font-semibold text-ink">{h.slice(8).replace(/^0/, '')}</span>
                        {terkunci && <span className="flex items-center justify-center gap-1 text-[10px] text-steel"><Lock size={12} aria-hidden />Terkunci</span>}
                      </TableHead>
                    );
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {kru.map((k) => (
                  <TableRow key={k.user_id}>
                    <TableHead scope="row" className="sticky left-0 z-10 min-w-32 bg-canvas align-middle whitespace-normal text-ink">
                      {k.nama}
                      {k.jabatan != null && k.jabatan !== '' && <span className="block font-normal text-steel">{k.jabatan}</span>}
                    </TableHead>
                    {hari.map((h) => {
                      const kunci = kunciSel(k.user_id, h);
                      const s = selEfektif(k.user_id, h);
                      const ditahap = tahap.has(kunci);
                      const dipilih = terpilih.has(kunci);
                      const warna = s ? selWarna(s.t) : null;
                      const d = new Date(`${h}T12:00:00`);
                      const akhirPekan = d.getDay() === 0 || d.getDay() === 6;
                      const terkunci = tanggalTerkunci(h);
                      return (
                        <TableCell
                          key={h}
                          className={cn('p-0.5 text-center align-middle', akhirPekan && 'bg-surface', !mingguAktif.includes(h) && 'hidden md:table-cell')}
                        >
                          <button
                            type="button"
                            onClick={() => bolehTulis && ketukSel(k.user_id, h)}
                            disabled={!bolehTulis || terkunci}
                            aria-label={labelSel(k.user_id, h)}
                            aria-pressed={pilihBanyak ? dipilih : undefined}
                            style={warna ? { backgroundColor: `${warna}38` } : undefined}
                            className={`grid h-14 w-full min-w-16 place-items-center rounded-xl px-1.5 text-xs leading-tight transition-colors ${
                              s ? 'font-semibold text-ink' : 'text-steel'
                            } ${!s && !akhirPekan ? 'bg-canvas' : ''} ${terkunci ? 'cursor-not-allowed opacity-60' : ''} ${ditahap ? 'outline outline-2 outline-offset-[-2px] outline-yellow-deep' : ''} ${
                              dipilih ? 'outline outline-2 outline-offset-[-2px] outline-primary' : ''
                            } ${bolehTulis ? '' : 'cursor-default'}`}
                          >
                            {s ? (
                              <span className="flex max-w-full flex-col items-center">
                                <span className="max-w-full truncate">{petaShift.get(s.t)?.nama ?? s.t}</span>
                                <span className="max-w-full truncate text-[10px] font-medium">{s.t}{petaShift.get(s.t)?.libur ? ' · Libur' : ''}</span>
                                {s.n !== '' && <span className="max-w-full truncate text-[10px] font-normal text-steel">{s.n}</span>}
                              </span>
                            ) : (
                              <span className="flex flex-col text-[10px] leading-tight"><span>Belum diatur</span><span>Tidak terjadwal</span></span>
                            )}
                          </button>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {/* Shift colour legend: the kode text repeats in each cell, the
                legend maps the hue to the full name once per screen. */}
            {(data?.shift ?? []).length > 0 && (
              <ul aria-label="Keterangan warna shift" className="flex flex-wrap gap-2">
                {(data?.shift ?? []).map((s) => (
                  <li key={s.kode} className="flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 text-xs text-ink">
                    <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: s.warna }} />
                    <span className="font-medium">{s.nama} ({s.kode})</span>
                    <span className="text-steel">{s.libur ? 'libur' : `${s.mulai}-${s.selesai}`}</span>
                  </li>
                ))}
              </ul>
            )}
            {bolehTulis && kotor > 0 && (
              <Button onClick={() => void simpan()} disabled={sibuk} className="w-full md:w-auto">
                {sibuk ? 'Menyimpan…' : `Simpan ${kotor} perubahan`}
              </Button>
            )}
          </div>
          {hr && <aside aria-label="Aktivitas terbaru" className="hidden xl:block"><RecentRosterActivity data={aktivitasTerbaru.data?.data.simpan ?? []} loading={aktivitasTerbaru.isPending} error={aktivitasTerbaru.isError} retry={() => void aktivitasTerbaru.refetch()} /></aside>}
          </div>
        )}
      </TabsContent>

      <TabsContent id="riwayat">
        <RiwayatRoster />
      </TabsContent>

      <TabsContent id="rekap">
        {rekap.isPending || rekap.isError || !rekap.data ? (
          <StatusAsync
            status={rekap.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah={rekap.error ? pesanError((rekap.error as { code?: string }).code ?? '', 'Gagal memuat rekap.') : ''}
            cobaLagi={() => rekap.refetch()}
            offline={!navigator.onLine}
          >{() => null}</StatusAsync>
        ) : rekap.data.kru.length === 0 ? (
          <Card asChild>
            <p role="status" className="text-sm text-steel">Belum ada rekap bulan ini.</p>
          </Card>
        ) : (
          <Table className="min-w-[40rem]">
            <TableHeader>
              <TableRow>
                <TableHead>Kru</TableHead>
                {(rekap.data.shift ?? []).map((s) => (
                  <TableHead key={s.kode} className="text-right">{s.kode}</TableHead>
                ))}
                <TableHead className="text-right">Kerja</TableHead>
                <TableHead className="text-right">Libur</TableHead>
                <TableHead className="text-right">Kosong</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rekap.data.kru.map((k) => (
                <TableRow key={k.user_id}>
                  <TableCell className="font-medium">{k.nama}</TableCell>
                  {(rekap.data?.shift ?? []).map((s) => (
                    <TableCell key={s.kode} className="text-right">{k.per_shift[s.kode] ?? 0}</TableCell>
                  ))}
                  <TableCell className="text-right">{k.hari_kerja}</TableCell>
                  <TableCell className="text-right">{k.hari_libur}</TableCell>
                  <TableCell className="text-right">{k.kosong}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TabsContent>

      <LembarBawah pusat ukuran="ringkas" terbuka={editor !== null} tutup={cegahEditor.mintaTutup} judul={editor === 'massal' ? `Isi ${terpilih.size} sel` : 'Isi sel'}>
        <div className="flex flex-col gap-3">
          <Label>
            Shift
            <NativeSelect value={shiftKode} onChange={(e) => setShiftKode(e.target.value)}>
              <option value="">Pilih shift</option>
              {(data?.shift ?? []).map((s) => (
                <option key={s.kode} value={s.kode}>
                  {`${s.kode} (${s.libur ? 'libur' : `${s.mulai}-${s.selesai}`})`}
                </option>
              ))}
            </NativeSelect>
          </Label>
          <div className="grid grid-cols-2 gap-2">
            <Label>
              Jam mulai (opsional)
              <Input type="time" value={jamMulai} onChange={(e) => setJamMulai(e.target.value)} disabled={berblok} />
            </Label>
            <Label>
              Jam selesai (opsional)
              <Input type="time" value={jamSelesai} onChange={(e) => setJamSelesai(e.target.value)} disabled={berblok} />
            </Label>
          </div>
          {berblok && <p className="text-xs text-steel">Shift berblok memakai jam master; isian jam diabaikan.</p>}
          <Label>
            Catatan (opsional)
            <Input value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={120} placeholder="Misal lembur 2 jam" />
          </Label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegahEditor.tanya && <KonfirmasiBuang lanjut={cegahEditor.lanjut} buang={cegahEditor.buang} />}
          <div className="flex gap-2">
            <Button onClick={terapkanEditor} className="flex-1">
              {editor === 'massal' ? `Isi ${terpilih.size} sel` : 'Tampung sel'}
            </Button>
            <Button variant="outline" onClick={kosongkanEditor}>
              Kosongkan
            </Button>
          </div>
          <Button variant="ghost" onClick={cegahEditor.mintaTutup} className="w-full">
            Tutup editor
          </Button>
        </div>
      </LembarBawah>
    </Tabs>
    {/* Outside <Tabs>: react-aria renders Tabs children twice to build its
        collection, which would mount two modals that hide each other. */}
    <Dialog isOpen={konfirmasiSelesai} onOpenChange={setKonfirmasiSelesai} tombolTutup={false} className="flex flex-col gap-4">
      <DialogHeader className="pr-0">
        <DialogTitle>Tandai roster selesai?</DialogTitle>
        <DialogDescription>
          Masih ada {(divisiKonfirmasi ?? ringkasanTerpilih)?.sel_kosong ?? 0} sel kosong. Kru tanpa jadwal akan tercatat
          'Belum dijadwalkan' di rekap. Tetap tandai selesai?
        </DialogDescription>
      </DialogHeader>
      <div className="flex gap-2">
        <Button onClick={() => void ubahSelesai(true, divisiKonfirmasi ?? ringkasanTerpilih)} className="flex-1">
          Tetap tandai selesai
        </Button>
        <DialogClose onPress={() => setDivisiKonfirmasi(null)}>Batal</DialogClose>
      </div>
    </Dialog>
    </>
  );
}

function RecentRosterActivity({ data, loading, error, retry }: { data: RosterSimpanItem[]; loading: boolean; error: boolean; retry: () => void }) {
  return (
    <section className={cn(cardVariants(), 'flex flex-col gap-3')}>
      <div><h2 className="text-lg font-semibold text-ink">Aktivitas terbaru</h2><p className="text-sm text-steel">Perubahan tersimpan di divisi ini.</p></div>
      {loading || error ? <StatusAsync status={loading ? 'memuat' : 'gagal'} kosong={false} salah={error ? 'Gagal memuat aktivitas roster.' : ''} cobaLagi={retry} offline={!navigator.onLine}>{() => null}</StatusAsync>
        : data.length === 0 ? <p role="status" className="text-sm text-steel">Belum ada simpanan pada bulan ini.</p>
          : <ul className="flex flex-col divide-y divide-hairline-soft">{data.slice(0, 3).map((item) => <li key={item.id} className="py-3">
            <p className="font-medium text-ink">{item.aktor}</p>
            <p className="text-xs text-steel">{item.peran === 'HR' ? 'HR' : 'Kepala Divisi'} · {item.tanggal_dari}–{item.tanggal_sampai}</p>
            <p className="mt-1 text-sm text-ink">{item.jumlah_berubah} sel diubah</p>
            {item.catatan && <p className="mt-1 text-sm text-steel">{item.catatan}</p>}
            <time className="text-xs text-steel" dateTime={new Date(item.waktu).toISOString()}>{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</time>
          </li>)}</ul>}
      <Link className="flex min-h-11 items-center text-sm font-medium text-brand-blue underline" to="/kelola/roster/aktivitas">Lihat semua aktivitas</Link>
    </section>
  );
}

// Roster planning rules for HR (PUT is HR only): max consecutive working
// days and minimum rest hours. Saved separately from the attendance
// settings because it lives on the roster endpoint. Summary card with an
// Ubah center modal; the card retry stands alone from the settings page.
export function AturanRoster() {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const aturan = useQueryAman(['roster-aturan'], () => klien.get<RosterAturan>('/hris/roster/aturan'));
  const [buka, setBuka] = useState(false);
  const [maks, setMaks] = useState('');
  const [jeda, setJeda] = useState('');
  const [maksAwal, setMaksAwal] = useState('');
  const [jedaAwal, setJedaAwal] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const nilai = aturan.data;
  const bukaEditor = () => {
    const m = String(nilai?.maksBeruntun ?? 6);
    const j = String(nilai?.jedaMin ?? 10);
    setMaks(m);
    setJeda(j);
    setMaksAwal(m);
    setJedaAwal(j);
    setSalah('');
    setBuka(true);
  };
  const tutup = () => {
    setBuka(false);
    setSalah('');
  };
  const kotor = maks !== maksAwal || jeda !== jedaAwal;
  const cegah = useTanyaBuang(buka, kotor, sibuk, tutup);

  const simpan = async () => {
    const maksN = Number(maks);
    const jedaN = Number(jeda);
    if (!Number.isInteger(maksN) || maksN < 1 || maksN > 31) {
      setSalah('Maksimal beruntun harus 1-31 hari.');
      return;
    }
    if (!Number.isInteger(jedaN) || jedaN < 0 || jedaN > 24) {
      setSalah('Jeda minimal harus 0-24 jam.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.put('/hris/roster/aturan', { maksBeruntun: maksN, jedaMin: jedaN });
      setOk('Aturan roster tersimpan.');
      setBuka(false);
      void aturan.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan aturan.');
    } finally {
      setSibuk(false);
    }
  };

  if (aturan.isPending || aturan.isError) {
    return (
      <section aria-label="Roster" className={cn(cardVariants(), 'flex flex-col gap-3')}>
        <StatusAsync
          status={aturan.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={aturan.error ? pesanError((aturan.error as { code?: string }).code ?? '', 'Gagal memuat aturan roster.') : ''}
          cobaLagi={() => aturan.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </section>
    );
  }

  return (
    <section aria-label="Roster" className={cn(cardVariants(), 'flex flex-col gap-3')}>
      <div className="flex items-center gap-2">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-light text-ink"><CalendarCheck size={20} weight="duotone" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Kapan roster diberi peringatan?</h2>
          <p className="text-sm text-steel">Peringatan jadwal tidak menghalangi penyimpanan.</p>
        </div>
        <Button variant="outline" size="sm" onClick={bukaEditor} disabled={!bolehTulis}>Ubah</Button>
      </div>
      <dl className="grid grid-cols-1 gap-2 text-sm md:grid-cols-2">
        <div className="rounded-lg bg-surface px-3 py-2">
          <dt className="text-steel">Maksimal beruntun</dt>
          <dd className="font-medium text-ink">{nilai?.maksBeruntun ?? 6} hari</dd>
        </div>
        <div className="rounded-lg bg-surface px-3 py-2">
          <dt className="text-steel">Jeda minimal</dt>
          <dd className="font-medium text-ink">{nilai?.jedaMin ?? 10} jam</dd>
        </div>
      </dl>
      <p className="text-sm text-ink">
        Peringatan muncul bila kru dijadwalkan lebih dari {nilai?.maksBeruntun ?? 6} hari berturut-turut, atau jeda
        antar shift kurang dari {nilai?.jedaMin ?? 10} jam.
      </p>
      {!bolehTulis && <p className="text-xs text-steel">Khusus Admin HRIS.</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      <LembarBawah pusat ukuran="ringkas" sibuk={sibuk} terbuka={buka} tutup={cegah.mintaTutup} judul="Ubah aturan roster">
        <div className="flex flex-col gap-3">
          <Label>
            Maksimal hari masuk beruntun
            <Input
              type="number" min={1} max={31}
              value={maks}
              onChange={(e) => setMaks(e.target.value)}
            />
          </Label>
          <Label>
            Jeda minimal antar shift (jam)
            <Input
              type="number" min={0} max={24}
              value={jeda}
              onChange={(e) => setJeda(e.target.value)}
            />
          </Label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpan()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : 'Simpan aturan'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>
    </section>
  );
}
