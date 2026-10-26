import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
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
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { ArrowRight, CalendarCheck, CheckCircle, Clock, WarningCircle } from '@phosphor-icons/react';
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
import { bulanSasaran } from './roster-kelengkapan';
import {
  bagiMinggu,
  kunciSel,
  petaBaseline,
  susunBatch,
  type SelRoster,
  type StagedRoster,
} from './roster-batch';
import { reduksiRiwayat, riwayatAwal } from './roster/riwayat-edit';
import { buatPola } from './roster/pola';
import { rencanaSalin } from './roster/salin';
import { AlatIsi } from './roster/AlatIsi';
import { GridRoster } from './roster/GridRoster';
import { EditorSelRoster } from './roster/EditorSelRoster';
import { rencanakanPindah, type SelPindah } from './roster/pindah-tukar';
import { inisial, tintDivisi } from './organisasi/warna';
import { warnaShift } from './roster/warna-shift';
import { targetPeringatan } from './roster/peringatan';

// Monthly roster grid (ADR-0012 J6-J8): crew rows, date columns, shift
// cells. Edits stage locally and save once as a batch; warnings never
// block. Desktop shows the whole month in an inner scroll box; phones page
// per week so the page itself never scrolls sideways. Heads plan their own
// Divisi (the server enforces it); crew is refused by the API.

type Tab = 'ringkasan' | 'grid' | 'rekap' | 'riwayat';

function labelMinggu(minggu: string[]): string {
  if (minggu.length === 0) return '';
  const potong = (t: string): string => t.slice(8).replace(/^0/, '');
  return `${potong(minggu[0] ?? '')} – ${potong(minggu[minggu.length - 1] ?? '')}`;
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
  const [riwayat, kirimRiwayat] = useReducer(reduksiRiwayat, riwayatAwal);
  const tahap = riwayat.kini;
  const sapuanAktif = useRef(false);
  const setTahap = useCallback((next: StagedRoster | ((prev: StagedRoster) => StagedRoster)) => {
    sapuanAktif.current = false;
    const hasil = typeof next === 'function' ? next(riwayat.kini) : next;
    const perubahan = [...hasil].filter(([key, value]) => !riwayat.kini.has(key) || riwayat.kini.get(key) !== value);
    const buang = [...riwayat.kini.keys()].filter((key) => !hasil.has(key));
    if (perubahan.length > 0 || buang.length > 0) kirimRiwayat({ tipe: 'apply', sel: perubahan, buang });
  }, [riwayat.kini]);
  const [pilihBanyak, setPilihBanyak] = useState(false);
  const [terpilih, setTerpilih] = useState<Set<string>>(new Set());
  const [editor, setEditor] = useState<{ u: string; d: string } | 'massal' | null>(null);
  const [modeTarget, setModeTarget] = useState<{ sumber: SelPindah; mode: 'pindah' | 'tukar' } | null>(null);
  const [tukarPending, setTukarPending] = useState<{ sumber: SelPindah; tujuan: SelPindah; sel: Array<[string, SelRoster | null]> } | null>(null);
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
  const [kuas, setKuas] = useState('');
  const [sedangCat, setSedangCat] = useState(false);
  const sapuanKuas = useRef<Map<string, SelRoster>>(new Map());
  const selCutiKuas = useRef<Set<string>>(new Set());
  const tahanKlikKuas = useRef(false);
  const [lewatiCuti, setLewatiCuti] = useState(0);
  const [alatDialog, setAlatDialog] = useState<'pilihSalin' | 'salin' | 'pola' | null>(null);
  const [sumberSalin, setSumberSalin] = useState<RosterBulan | null>(null);
  const [hariSalin, setHariSalin] = useState<string[]>([]);
  const [bulanSumberSalin, setBulanSumberSalin] = useState('');
  const [samakanHari, setSamakanHari] = useState(true);
  const [salinMingguMode, setSalinMingguMode] = useState(false);
  const [mingguSumber, setMingguSumber] = useState(0);
  const [mingguTujuan, setMingguTujuan] = useState<number[]>([]);
  const [salinRencana, setSalinRencana] = useState<ReturnType<typeof rencanaSalin> | null>(null);
  const [timpaTerisi, setTimpaTerisi] = useState(false);
  const [polaKerja, setPolaKerja] = useState(5);
  const [polaLibur, setPolaLibur] = useState(2);
  const [polaShiftKerja, setPolaShiftKerja] = useState('');
  const [polaShiftLibur, setPolaShiftLibur] = useState('');
  const [polaMulai, setPolaMulai] = useState('');
  const [polaPosisi, setPolaPosisi] = useState(0);
  const [pilihPolaKru, setPilihPolaKru] = useState<string[]>([]);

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
  const batchTahap = useMemo(() => susunBatch(baseline, tahap), [baseline, tahap]);
  const kruBerubah = useMemo(() => new Set([...batchTahap.isi, ...batchTahap.hapus].map((sel) => sel.u)).size, [batchTahap]);

  // Leaving with unsaved cells warns first (web beforeunload).
  useEffect(() => {
    if (kotor === 0) return;
    const jaga = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', jaga);
    return () => window.removeEventListener('beforeunload', jaga);
  }, [kotor, riwayat.lalu.length, riwayat.depan.length]);

  useEffect(() => {
    if (kuas === '') return;
    const keluar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setKuas('');
      sapuanAktif.current = false;
      sapuanKuas.current.clear();
    };
    window.addEventListener('keydown', keluar);
    return () => window.removeEventListener('keydown', keluar);
  }, [kuas]);

  useEffect(() => {
    if (!modeTarget) return;
    const batal = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModeTarget(null);
        setSalah('');
      }
    };
    window.addEventListener('keydown', batal);
    return () => window.removeEventListener('keydown', batal);
  }, [modeTarget]);

  useEffect(() => {
    const berhenti = () => {
      setSedangCat(false);
      if (sapuanKuas.current.size > 0) {
        kirimRiwayat({ tipe: 'apply', sel: [...sapuanKuas.current], lanjutan: sapuanAktif.current });
        sapuanAktif.current = true;
        sapuanKuas.current.clear();
        tahanKlikKuas.current = true;
      }
    };
    window.addEventListener('pointerup', berhenti);
    return () => window.removeEventListener('pointerup', berhenti);
  }, [setTahap]);

  useEffect(() => {
    if (kotor === 0 && riwayat.lalu.length === 0 && riwayat.depan.length === 0) return;
    const jalan = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      if (target?.matches('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      sapuanAktif.current = false;
      kirimRiwayat({ tipe: e.shiftKey ? 'redo' : 'undo' });
    };
    window.addEventListener('keydown', jalan);
    return () => window.removeEventListener('keydown', jalan);
  }, [kotor, riwayat.lalu.length, riwayat.depan.length]);

  const gantiBulanDivisi = (b: string, dv: string) => {
    setBulan(b);
    setDivisi(dv);
    setMinggu(0);
    kirimRiwayat({ tipe: 'reset' });
    sapuanAktif.current = false;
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
    if (modeTarget) {
      const sourceValue = selEfektif(modeTarget.sumber.u, modeTarget.sumber.d);
      const targetValue = selEfektif(u, d);
      const forbidden = (v?: SelRoster) => v && /cuti|izin|ph|request/i.test(`${v.t} ${v.n}`) ? `${namaKru.get(u) ?? u} cuti · tidak bisa diisi` : undefined;
      const plan = rencanakanPindah(modeTarget.sumber, { u, d }, {
        sumber: sourceValue,
        tujuan: targetValue,
        tujuanLibur: targetValue != null && petaShift.get(targetValue.t)?.libur === true,
        sumberTerkunci: tanggalTerkunci(modeTarget.sumber.d),
        tujuanTerkunci: tanggalTerkunci(d),
        sumberTerlarang: forbidden(sourceValue),
        tujuanTerlarang: forbidden(targetValue),
        hanyaPindah: modeTarget.mode === 'pindah',
      });
      if (!plan.ok) { setSalah(plan.alasan); return; }
      setSalah('');
      setModeTarget(null);
      if (plan.mode === 'tukar') setTukarPending({ sumber: modeTarget.sumber, tujuan: { u, d }, sel: plan.sel });
      else kirimRiwayat({ tipe: 'apply', sel: plan.sel });
      return;
    }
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
      kirimRiwayat({ tipe: 'reset' });
      sapuanAktif.current = false;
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

  const pasangSalin = (asal: RosterBulan, sasaran: string[], sourceMonth: string, hariKerja: boolean, overwrite = false) => {
    setSumberSalin(asal);
    setHariSalin(sasaran);
    setBulanSumberSalin(sourceMonth);
    setSamakanHari(hariKerja);
    setSalinMingguMode(false);
    const baselineTarget = new Map((data?.sel ?? []).map((s) => [`${s.u}|${s.d}`, { t: s.t, m: s.m, s: s.s, n: s.n }]));
    const sumber = asal.sel.map((s) => ({ u: s.u, d: s.d, nilai: { t: s.t, m: s.m, s: s.s, n: s.n } }));
    const target = kru.flatMap((k) => sasaran.map((d) => {
      const key = kunciSel(k.user_id, d);
      const nilai = tahap.has(key) ? tahap.get(key) ?? undefined : baselineTarget.get(key);
      return { u: k.user_id, d, nilai };
    }));
    setSalinRencana(rencanaSalin(sumber, target, sourceMonth, { timpa: overwrite, hariKerja }));
    setAlatDialog('salin');
  };

  const salinBulanLalu = async () => {
    const [tahun, bulanNomor] = bulanAktif.split('-').map(Number);
    const tanggalLalu = new Date(Date.UTC(tahun!, bulanNomor! - 2, 1));
    const bulanLalu = `${tanggalLalu.getUTCFullYear()}-${String(tanggalLalu.getUTCMonth() + 1).padStart(2, '0')}`;
    try {
      const asal = await klien.get<RosterBulan>(`/hris/roster?bulan=${bulanLalu}&divisi=${encodeURIComponent(divisi)}`);
      setTimpaTerisi(false);
      pasangSalin(asal, hari.filter((d) => !tanggalTerkunci(d)), bulanLalu, true, false);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memuat roster bulan lalu.');
    }
  };

  const hitungSalinMinggu = (sourceIndex: number, targetIndices: number[], overwrite: boolean) => {
    if (!data) return;
    const sumber = new Map(data.sel.map((s) => [`${s.u}|${s.d}`, { t: s.t, m: s.m, s: s.s, n: s.n }]));
    const weekSource = mingguSemua[sourceIndex] ?? [];
    const isi: Array<{ u: string; d: string; nilai: SelRoster }> = [];
    let timpa = 0; let cuti = 0;
    for (const targetIndex of targetIndices) for (const k of kru) for (const [i, d] of (mingguSemua[targetIndex] ?? []).entries()) {
      if (tanggalTerkunci(d)) continue;
      const sourceDate = weekSource[i];
      const nilai = sourceDate ? sumber.get(`${k.user_id}|${sourceDate}`) : undefined;
      if (!nilai) continue;
      const existing = tahap.has(kunciSel(k.user_id, d)) ? tahap.get(kunciSel(k.user_id, d)) : data.sel.find((s) => s.u === k.user_id && s.d === d);
      const kode = existing?.t ?? '';
      if (/cuti|izin|ph|request/i.test(kode) || /cuti|izin|permintaan|permohonan|request/i.test(existing?.n ?? '')) { cuti += 1; continue; }
      if (existing && !overwrite) continue;
      if (existing) timpa += 1;
      isi.push({ u: k.user_id, d, nilai });
    }
    setSalinRencana({ isi, timpa, cuti });
  };

  const salinMinggu = () => {
    if (!data || mingguAktif.length === 0) return;
    const targets = mingguSemua.map((_, i) => i).filter((i) => i !== minggu);
    setMingguSumber(minggu);
    setMingguTujuan(targets);
    setSumberSalin(data);
    setBulanSumberSalin(bulanAktif);
    setSalinMingguMode(true);
    hitungSalinMinggu(minggu, targets, false);
    setTimpaTerisi(false);
    setAlatDialog('salin');
  };

  const ubahOpsiSalin = (overwrite: boolean, weekdays: boolean) => {
    setTimpaTerisi(overwrite);
    setSamakanHari(weekdays);
    if (!sumberSalin) return;
    if (salinMingguMode) {
      hitungSalinMinggu(mingguSumber, mingguTujuan, overwrite);
      return;
    }
    const sumber = sumberSalin.sel.map((s) => ({ u: s.u, d: s.d, nilai: { t: s.t, m: s.m, s: s.s, n: s.n } }));
    const baselineTarget = new Map((data?.sel ?? []).map((s) => [`${s.u}|${s.d}`, { t: s.t, m: s.m, s: s.s, n: s.n }]));
    const target = kru.flatMap((k) => hariSalin.map((d) => {
      const key = kunciSel(k.user_id, d);
      const nilai = tahap.has(key) ? tahap.get(key) ?? undefined : baselineTarget.get(key);
      return { u: k.user_id, d, nilai };
    }));
    setSalinRencana(rencanaSalin(sumber, target, bulanSumberSalin, { timpa: overwrite, hariKerja: weekdays }));
  };

  const bukaPola = () => {
    setPolaShiftKerja(data?.shift.find((s) => !s.libur)?.kode ?? '');
    setPolaShiftLibur(data?.shift.find((s) => s.libur)?.kode ?? 'OFF');
    setPolaMulai(hari[0] ?? '');
    setPilihPolaKru(kru.map((k) => k.user_id));
    setAlatDialog('pola');
  };

  const terapkanRencana = () => {
    if (salinRencana?.isi.length) setTahap((prev) => new Map([...prev, ...salinRencana.isi.map((s) => [kunciSel(s.u, s.d), s.nilai] as const)]));
    setAlatDialog(null);
  };

  const pasangKuas = (u: string, d: string, kode = kuas, sapuan = false) => {
    if (!kode || !data) return;
    const existing = selEfektif(u, d);
    if (existing && (/cuti|izin|ph|request/i.test(existing.t) || /cuti|izin|permintaan|permohonan|request/i.test(existing.n))) {
      const key = kunciSel(u, d);
      if (!selCutiKuas.current.has(key)) {
        selCutiKuas.current.add(key);
        setLewatiCuti(selCutiKuas.current.size);
      }
      return;
    }
    if (existing?.t === kode) return;
    const nilai = { t: kode, m: '', s: '', n: '' };
    if (sapuan) sapuanKuas.current.set(kunciSel(u, d), nilai);
    else {
      kirimRiwayat({ tipe: 'apply', sel: [[kunciSel(u, d), nilai]], lanjutan: sapuanAktif.current });
      sapuanAktif.current = true;
    }
  };

  const hari = data?.hari ?? [];
  const mingguSemua = useMemo(() => bagiMinggu(hari), [hari]);
  const mingguAktif = mingguSemua[Math.min(minggu, Math.max(mingguSemua.length - 1, 0))] ?? [];
  const kru = data?.kru ?? [];
  const hasilPola = buatPola(pilihPolaKru, hari, polaKerja, polaLibur, polaShiftKerja, polaShiftLibur, polaMulai, polaPosisi);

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

  const namaSumberTukar = tukarPending
    ? namaKru.get(tukarPending.sumber.u) ?? tukarPending.sumber.u
    : '';
  const namaTujuanTukar = tukarPending
    ? namaKru.get(tukarPending.tujuan.u) ?? tukarPending.tujuan.u
    : '';
  const tanggalTukarPending = tukarPending
    ? new Date(`${tukarPending.tujuan.d}T12:00:00`).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
    })
    : '';
  const labelTukarPending = tukarPending
    ? `${namaSumberTukar} ↔ ${namaTujuanTukar}, ${tanggalTukarPending}`
    : '';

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
      {data != null && data.bolehDivisi !== null && (
        <p className="rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-steel">
          Tanggal yang sudah lewat hanya bisa diubah HR.
        </p>
      )}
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
            <h2 className="text-xl font-semibold tracking-tight text-ink">
              Kelengkapan {new Intl.DateTimeFormat('id-ID', {
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              }).format(new Date(`${bulanAktif}-01T12:00:00Z`))}
            </h2>
            <Label className="w-48">Bulan<Input type="month" value={bulanAktif} onChange={(e) => setBulan(e.target.value)} /></Label>
          </div>
          {ringkasan.data && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yellow-deep bg-surface-yellow p-4">
              <div>
                <p className="font-semibold text-ink">
                  Tenggat {new Date(`${ringkasan.data.tenggat}T12:00:00`).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
                <p className="text-sm text-steel">
                  Pastikan seluruh divisi menyelesaikan pengisian roster sebelum tenggat waktu.
                </p>
              </div>
              <span className="rounded-full bg-brand-yellow px-4 py-2 text-sm font-semibold text-ink">
                {ringkasan.data.divisi.filter((d) => !d.selesai).length} divisi belum selesai
              </span>
            </div>
          )}
          {ringkasan.isPending || ringkasan.isError || !ringkasan.data ? (
            <StatusAsync
              status={ringkasan.isPending ? 'memuat' : 'gagal'}
              kosong={false}
              salah="Gagal memuat ringkasan roster."
              cobaLagi={() => void ringkasan.refetch()}
              offline={!navigator.onLine}
            >
              {() => null}
            </StatusAsync>
          ) : ringkasan.data.divisi.length === 0 ? (
            <Card asChild><p role="status" className="text-sm text-steel">Belum ada Divisi roster.</p></Card>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-hairline bg-canvas">
              <Table className="min-w-[58rem]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Divisi</TableHead><TableHead>Terisi</TableHead><TableHead>Kosong</TableHead>
                    <TableHead>Peringatan</TableHead><TableHead>Simpan terakhir</TableHead><TableHead>Status</TableHead><TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>{ringkasan.data.divisi.map((d) => <TableRow key={d.divisi_id}>
                  <TableCell className="font-medium">
                    <span className={cn('mr-2 inline-grid size-10 place-items-center rounded-full text-xs', tintDivisi(d.kode))}>
                      {inisial(d.divisi)}
                    </span>
                    {d.divisi}
                    <span className="block pl-12 text-xs font-normal text-steel">
                      {d.kepala.map((k) => k.nama).join(', ') || 'Belum ada kepala'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="min-w-36">
                      <div
                        className="h-2 overflow-hidden rounded-full bg-surface"
                        role="progressbar"
                        aria-label={`Kelengkapan ${d.divisi}`}
                        aria-valuenow={d.persen}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span className="block h-full bg-brand-yellow" style={{ width: `${d.persen}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-steel">{d.persen}% · {d.sel_terisi}/{d.sel_wajib} shift</p>
                    </div>
                  </TableCell>
                  <TableCell>{d.sel_kosong}</TableCell>
                  <TableCell>
                    {d.sel_kosong > 0
                      ? `Masih ada ${d.sel_kosong} sel kosong.`
                      : d.peringatan > 0
                        ? `${d.peringatan} peringatan.`
                        : 'Semua posisi terisi.'}
                  </TableCell>
                  <TableCell>
                    {d.simpan_terakhir ? <>
                      <time dateTime={new Date(d.simpan_terakhir.at).toISOString()}>
                        {new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' }).format(-Math.floor((Date.now() - d.simpan_terakhir.at) / 86400000), 'day')}
                      </time>
                      <span className="block text-xs text-steel">oleh {d.simpan_terakhir.oleh}</span>
                    </> : 'Belum ada'}
                  </TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${!ringkasan.data.terkunci && !d.selesai && today.data?.tgl != null && today.data.tgl > ringkasan.data.tenggat ? 'bg-coral-light text-coral-dark' : d.selesai ? 'bg-teal-light text-moss-dark' : 'bg-surface-yellow text-yellow-dark'}`}>
                      {d.selesai ? (
                        <CheckCircle size={16} aria-hidden />
                      ) : !ringkasan.data.terkunci && today.data?.tgl != null && today.data.tgl > ringkasan.data.tenggat ? (
                        <WarningCircle size={16} aria-hidden />
                      ) : (
                        <Clock size={16} aria-hidden />
                      )}
                      {d.selesai
                        ? 'Selesai dicek'
                        : !ringkasan.data.terkunci && today.data?.tgl != null && today.data.tgl > ringkasan.data.tenggat
                          ? 'Lewat tenggat'
                          : 'Belum'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="default"
                        size="sm"
                        className="rounded-full bg-primary text-on-primary"
                        onClick={() => { gantiBulanDivisi(bulanAktif, d.kode); setTab('grid'); }}
                      >
                        Buka roster <ArrowRight size={16} aria-hidden />
                      </Button>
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
                <h2 className="text-lg font-semibold text-ink">{ringkasanTerpilih.divisi} · {ringkasanTerpilih.persen}% terisi</h2>
                <p className="text-sm text-steel">
                  {ringkasanTerpilih.sel_terisi}/{ringkasanTerpilih.sel_wajib} shift · {ringkasanTerpilih.sel_kosong} sel kosong
                </p>
              </div>
              {ringkasan.data?.terkunci ? <span className="text-sm text-steel">Periode terkunci</span>
                : ringkasanTerpilih.selesai ? <Button variant="outline" onClick={() => void ubahSelesai(false)}>Batalkan tanda selesai</Button>
                  : <Button onClick={() => ringkasanTerpilih.sel_kosong > 0 ? setKonfirmasiSelesai(true) : void ubahSelesai(true)}>Tandai selesai</Button>}
            </div>
            {ringkasanTerpilih.selesai && (
              <p className="text-sm text-moss-dark">
                Selesai dicek {new Date(ringkasanTerpilih.selesai.at).toLocaleString('id-ID')}
              </p>
            )}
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
            <div className="flex min-w-0 flex-col gap-4 pb-20 md:pb-0">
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
            {bolehTulis && (
              <AlatIsi
                shift={data.shift}
                kuas={kuas}
                setKuas={setKuas}
                mulaiKuas={() => {
                  setKuas(data.shift[0]?.kode ?? '');
                  sapuanAktif.current = false;
                  sapuanKuas.current.clear();
                  setLewatiCuti(0);
                  selCutiKuas.current.clear();
                }}
                selesaiKuas={() => { setKuas(''); sapuanAktif.current = false; sapuanKuas.current.clear(); }}
                undo={() => { sapuanAktif.current = false; kirimRiwayat({ tipe: 'undo' }); }}
                redo={() => { sapuanAktif.current = false; kirimRiwayat({ tipe: 'redo' }); }}
                langkahUndo={riwayat.lalu.length}
                langkahRedo={riwayat.depan.length}
                salin={() => setAlatDialog('pilihSalin')}
                pola={bukaPola}
                simpan={() => void simpan()}
                perubahan={kotor}
                sibuk={sibuk}
              />
            )}
            {lewatiCuti > 0 && <p role="status" className="text-sm text-steel">{lewatiCuti} sel cuti dilewati</p>}
            {kotor > 0 && <p className="text-sm text-steel">Simpan {kotor} perubahan untuk {kruBerubah} kru</p>}
            {bolehTulis && kotor > 0 && (
              <Label>
                Catatan untuk HR (opsional)
                <Input
                  value={catatanHR}
                  maxLength={255}
                  onChange={(e) => setCatatanHR(e.target.value)}
                  placeholder="Tambahkan konteks perubahan"
                />
              </Label>
            )}
            {/* Week pager: phones only; desktop shows the whole month. */}
            {!HR && ringkasanTerpilih && <Card className="mb-1 flex flex-col gap-2 md:hidden">
              <div className="flex items-baseline gap-2">
                <h2 className="font-semibold text-ink">
                  {new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' }).format(new Date(`${bulanAktif}-01T12:00:00Z`))}
                </h2>
                <strong className="text-xl text-ink">{ringkasanTerpilih.persen}%</strong>
                <span className="text-steel">terisi</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface">
                <span className="block h-full bg-brand-yellow" style={{ width: `${ringkasanTerpilih.persen}%` }} />
              </div>
              <p className="text-right text-xs text-steel">{ringkasanTerpilih.sel_terisi} / {ringkasanTerpilih.sel_wajib} shift</p>
            </Card>}
            {mingguSemua.length > 1 && (
              <div className="flex items-center justify-between gap-2 md:hidden">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Minggu sebelumnya"
                  className="size-11 rounded-full"
                  onClick={() => setMinggu((m) => Math.max(m - 1, 0))}
                  disabled={minggu === 0}
                >‹</Button>
                <p role="status" className="text-base font-semibold text-ink">
                  {labelMinggu(mingguAktif)} {new Date(`${mingguAktif[0]}T12:00:00`).toLocaleDateString('id-ID', { month: 'short' })}
                </p>
                <Button
                  variant="outline" size="icon" aria-label="Minggu berikutnya" className="size-11 rounded-full"
                  onClick={() => setMinggu((m) => Math.min(m + 1, mingguSemua.length - 1))}
                  disabled={minggu >= mingguSemua.length - 1}
                >›</Button>
              </div>
            )}
            <p className="rounded-xl bg-surface-yellow p-3 text-sm text-ink md:hidden">Pilih sel, lalu pilih tujuan untuk pindah atau tukar.</p>
            <GridRoster
              data={data}
              today={today.data?.tgl}
              visibleDays={mingguAktif}
              editable={bolehTulis}
              multiSelect={pilihBanyak}
              selected={terpilih}
              activeCell={editor && editor !== 'massal' ? kunciSel(editor.u, editor.d) : undefined}
              staged={tahap}
              keyOf={kunciSel}
              effective={selEfektif}
              label={labelSel}
              locked={tanggalTerkunci}
              allowRestrictedTarget={modeTarget !== null}
              onDragDrop={(sumber, tujuan) => {
                const sourceValue = selEfektif(sumber.u, sumber.d);
                const targetValue = selEfektif(tujuan.u, tujuan.d);
                const isRestricted = (v?: SelRoster) => !!v && /cuti|izin|ph|request/i.test(`${v.t} ${v.n}`);
                const plan = rencanakanPindah(sumber, tujuan, {
                  sumber: sourceValue,
                  tujuan: targetValue,
                  tujuanLibur: targetValue != null && data.shift.some((shift) => shift.kode === targetValue.t && shift.libur),
                  sumberTerkunci: tanggalTerkunci(sumber.d),
                  tujuanTerkunci: tanggalTerkunci(tujuan.d),
                  sumberTerlarang: isRestricted(sourceValue) ? `${namaKru.get(sumber.u) ?? sumber.u} cuti · tidak bisa diisi` : undefined,
                  tujuanTerlarang: isRestricted(targetValue) ? `${namaKru.get(tujuan.u) ?? tujuan.u} cuti · tidak bisa diisi` : undefined,
                });
                if (!plan.ok) { setSalah(plan.alasan); return; }
                setSalah('');
                if (plan.mode === 'tukar') setTukarPending({ sumber, tujuan, sel: plan.sel });
                else kirimRiwayat({ tipe: 'apply', sel: plan.sel });
              }}
              onPaletteDrop={(kode, tujuan) => {
                const value = selEfektif(tujuan.u, tujuan.d);
                if (!bolehTulis || tanggalTerkunci(tujuan.d)) { setSalah('Tanggal terkunci atau roster hanya bisa dibaca.'); return; }
                if (value && /cuti|izin|ph|request/i.test(`${value.t} ${value.n}`)) {
                  setSalah(`${namaKru.get(tujuan.u) ?? tujuan.u} cuti · tidak bisa diisi`);
                  return;
                }
                kirimRiwayat({ tipe: 'apply', sel: [[kunciSel(tujuan.u, tujuan.d), { t: kode, m: '', s: '', n: '' }]] });
              }}
              onCellClick={(u, d) => {
                if (kuas && tahanKlikKuas.current) tahanKlikKuas.current = false;
                else if (kuas) pasangKuas(u, d);
                else ketukSel(u, d);
              }}
              onPointerDown={(event, u, d) => { if (kuas && event.pointerType !== 'touch') { setSedangCat(true); pasangKuas(u, d, kuas, true); } }}
              onPointerEnter={(u, d) => { if (kuas && sedangCat) pasangKuas(u, d, kuas, true); }}
              onPointerUp={() => setSedangCat(false)}
              onCellKeyDown={(event, u, d) => {
                const keys = [...document.querySelectorAll<HTMLButtonElement>('[data-roster-cell]')];
                const index = keys.indexOf(event.currentTarget);
                const delta = event.key === 'ArrowRight' ? 1
                  : event.key === 'ArrowLeft' ? -1
                    : event.key === 'ArrowDown' ? hari.length
                      : event.key === 'ArrowUp' ? -hari.length
                        : 0;
                if (delta !== 0 && keys[index + delta]) { event.preventDefault(); keys[index + delta]?.focus(); }
                if (event.key === 'Escape') { setKuas(''); sapuanAktif.current = false; }
                if (kuas && event.key.length === 1) {
                  const shift = data.shift.find((item) => item.kode.toLowerCase().startsWith(event.key.toLowerCase()));
                  if (shift) { setKuas(shift.kode); pasangKuas(u, d, shift.kode); }
                }
              }}
            />
          </div>
          {hr && <aside className="hidden xl:flex xl:flex-col xl:gap-3">
            <details open className="rounded-xl border border-hairline bg-canvas p-4">
              <summary className="cursor-pointer font-semibold text-ink">Masalah ({peringatan.length})</summary>
              {peringatan.length ? <ul className="mt-3 flex flex-col gap-2">{peringatan.map((item) => {
                const target = targetPeringatan(item, data.kru, bulanAktif);
                return <li key={item} className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">{target ? <button type="button" onClick={() => {
                  const weekIndex = mingguSemua.findIndex((week) => week.includes(target.tanggal));
                  if (weekIndex >= 0) setMinggu(weekIndex);
                  setTimeout(() => {
                    const cell = [...document.querySelectorAll<HTMLButtonElement>('[data-roster-cell]')].find(
                      (item) => item.dataset.rosterUser === target.userId && item.dataset.rosterDate === target.tanggal,
                    );
                    cell?.scrollIntoView?.({ behavior: 'smooth', block: 'center', inline: 'center' }); cell?.focus();
                  }, 0);
                }} className="w-full text-left underline-offset-2 hover:underline">{item}</button> : item}</li>;
              })}</ul>
                : <p className="mt-3 text-sm text-steel">Tidak ada peringatan dari penyimpanan terakhir.</p>}
            </details>
            <details open className="rounded-xl border border-hairline bg-canvas p-4">
              <summary className="cursor-pointer font-semibold text-ink">Pola Shift</summary>
              <ul className="mt-3 flex flex-col gap-2">{data.shift.map((shift) => {
                const tint = warnaShift(shift.kode, shift.libur);
                return <li
                  key={shift.kode}
                  draggable={bolehTulis}
                  onDragStart={(event) => event.dataTransfer.setData('text/roster-shift', shift.kode)}
                  className="flex cursor-grab items-center gap-3 border-b border-hairline-soft py-2"
                >
                  <span className={cn('grid h-10 min-w-12 place-items-center rounded-lg font-bold', tint.latar, tint.teks)}>{shift.kode.slice(0, 2)}</span>
                  <span className="text-sm text-ink">
                    {shift.nama}
                    <span className="block text-xs text-steel">
                      {shift.libur ? 'Libur' : `${shift.mulai}–${shift.selesai}`}
                    </span>
                  </span>
                </li>;
              })}</ul>
              <div className="mt-4 rounded-xl border border-dashed border-hairline-strong bg-surface-soft p-3 text-sm text-steel">
                <span className="mr-2 text-lg" aria-hidden>↔</span>
                <strong className="text-ink">Tarik ke sel</strong>
                <p className="mt-1">Klik salah satu shift, lalu tarik ke tanggal di kalender.</p>
              </div>
            </details>
            <RecentRosterActivity
              data={aktivitasTerbaru.data?.data.simpan ?? []}
              loading={aktivitasTerbaru.isPending}
              error={aktivitasTerbaru.isError}
              retry={() => void aktivitasTerbaru.refetch()}
            />
          </aside>}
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

      <EditorSelRoster
        terbuka={editor !== null}
        banyak={editor === 'massal' ? terpilih.size : 0}
        shift={data?.shift ?? []}
        shiftKode={shiftKode}
        setShiftKode={setShiftKode}
        jamMulai={jamMulai}
        setJamMulai={setJamMulai}
        jamSelesai={jamSelesai}
        setJamSelesai={setJamSelesai}
        catatan={catatan}
        setCatatan={setCatatan}
        berblok={berblok}
        salah={salah}
        cegah={cegahEditor}
        terapkan={terapkanEditor}
        kosongkan={kosongkanEditor}
        mulaiPindah={() => {
          if (editor && editor !== 'massal') {
            setModeTarget({ sumber: editor, mode: 'pindah' });
            setEditor(null);
            setSalah('Pilih sel tujuan · Esc untuk batal');
          }
        }}
        mulaiTukar={() => {
          if (editor && editor !== 'massal') {
            setModeTarget({ sumber: editor, mode: 'tukar' });
            setEditor(null);
            setSalah('Pilih sel tujuan · Esc untuk batal');
          }
        }}
      />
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
    <Dialog isOpen={tukarPending !== null} onOpenChange={(open) => { if (!open) setTukarPending(null); }} tombolTutup={false} className="flex flex-col gap-4">
      <DialogHeader className="pr-0">
        <DialogTitle>Tukar shift</DialogTitle>
        <DialogDescription>
          {labelTukarPending}
        </DialogDescription>
      </DialogHeader>
      <div className="flex gap-2"><Button variant="outline" onClick={() => setTukarPending(null)} className="flex-1">Batal</Button>
        <Button
          onClick={() => {
            if (tukarPending) kirimRiwayat({ tipe: 'apply', sel: tukarPending.sel });
            setTukarPending(null);
          }}
          className="flex-1"
        >Tukar</Button></div>
    </Dialog>
    <Dialog
      isOpen={alatDialog === 'salin'}
      onOpenChange={(open) => { if (!open) setAlatDialog(null); }}
      tombolTutup={false}
      className="flex max-h-[85dvh] flex-col gap-4 overflow-y-auto"
    >
      <DialogHeader className="pr-0">
        <DialogTitle>Pratinjau salin roster</DialogTitle>
        <DialogDescription>
          Akan mengisi {salinRencana?.isi.length ?? 0} sel, menimpa {salinRencana?.timpa ?? 0} sel yang sudah terisi,
          melewati {salinRencana?.cuti ?? 0} sel cuti.
        </DialogDescription>
      </DialogHeader>
      <Label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={!timpaTerisi} onChange={(e) => ubahOpsiSalin(!e.target.checked, samakanHari)} />
        Jangan timpa sel yang sudah terisi
      </Label>
      {salinMingguMode && <>
        <Label>Minggu sumber<NativeSelect value={mingguSumber} onChange={(e) => {
          const source = Number(e.target.value);
          setMingguSumber(source);
          const targets = mingguTujuan.filter((index) => index !== source);
          setMingguTujuan(targets);
          hitungSalinMinggu(source, targets, timpaTerisi);
        }}>{mingguSemua.map((week, index) => <option key={index} value={index}>Minggu {index + 1}, tgl {labelMinggu(week)}</option>)}</NativeSelect></Label>
        <fieldset className="flex flex-col gap-1"><legend className="mb-1 text-sm font-medium text-ink">Minggu tujuan</legend>
          {mingguSemua.map((week, index) => index === mingguSumber ? null : <Label key={index} className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={mingguTujuan.includes(index)} onChange={(e) => {
              const targets = e.target.checked ? [...mingguTujuan, index].sort((a, b) => a - b) : mingguTujuan.filter((target) => target !== index);
              setMingguTujuan(targets);
              hitungSalinMinggu(mingguSumber, targets, timpaTerisi);
            }} />Minggu {index + 1}, tgl {labelMinggu(week)}
          </Label>)}
        </fieldset>
      </>}
      {!salinMingguMode && <Label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={samakanHari} onChange={(e) => ubahOpsiSalin(timpaTerisi, e.target.checked)} />
        Samakan hari (Senin ke Senin)
      </Label>}
      <div className="flex gap-2">
        <Button onClick={terapkanRencana} disabled={!salinRencana || salinRencana.isi.length === 0} className="flex-1">Terapkan salinan</Button>
        <Button variant="outline" onClick={() => setAlatDialog(null)}>Batal</Button>
      </div>
    </Dialog>
    <Dialog
      isOpen={alatDialog === 'pilihSalin'}
      onOpenChange={(open) => { if (!open) setAlatDialog(null); }}
      tombolTutup={false}
      className="flex flex-col gap-4"
    >
      <DialogHeader className="pr-0"><DialogTitle>Salin jadwal</DialogTitle>
        <DialogDescription>Pilih sumber jadwal yang akan disalin.</DialogDescription>
      </DialogHeader>
      <Button onClick={() => salinMinggu()}>Salin minggu</Button>
      <Button variant="outline" onClick={() => void salinBulanLalu()}>Salin bulan lalu</Button>
    </Dialog>
    <Dialog
      isOpen={alatDialog === 'pola'}
      onOpenChange={(open) => { if (!open) setAlatDialog(null); }}
      tombolTutup={false}
      className="flex max-h-[85dvh] flex-col gap-4 overflow-y-auto"
    >
      <DialogHeader className="pr-0"><DialogTitle>Pola kru</DialogTitle>
        <DialogDescription>Pratinjau jadwal sebelum perubahan masuk ke roster.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-2">
        <Label>Hari kerja<Input type="number" min={1} max={31} value={polaKerja} onChange={(e) => setPolaKerja(Number(e.target.value))} /></Label>
        <Label>Hari libur<Input type="number" min={1} max={31} value={polaLibur} onChange={(e) => setPolaLibur(Number(e.target.value))} /></Label>
        <Label>
          Shift kerja
          <NativeSelect value={polaShiftKerja} onChange={(e) => setPolaShiftKerja(e.target.value)}>
            {data?.shift.filter((s) => !s.libur).map((s) => <option key={s.kode} value={s.kode}>{s.kode}</option>)}
          </NativeSelect>
        </Label>
        <Label>
          Shift libur
          <NativeSelect value={polaShiftLibur} onChange={(e) => setPolaShiftLibur(e.target.value)}>
            {data?.shift.filter((s) => s.libur).map((s) => <option key={s.kode} value={s.kode}>{s.kode}</option>)}
          </NativeSelect>
        </Label>
        <Label>
          Mulai tanggal
          <NativeSelect value={polaMulai} onChange={(e) => setPolaMulai(e.target.value)}>
            {hari.map((d) => <option key={d} value={d}>{d}</option>)}
          </NativeSelect>
        </Label>
        <Label>Posisi awal siklus<Input type="number" min={0} value={polaPosisi} onChange={(e) => setPolaPosisi(Number(e.target.value))} /></Label>
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium text-ink">Kru yang diisi</legend>
        {kru.map((k) => (
          <Label key={k.user_id} className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={pilihPolaKru.includes(k.user_id)}
              onChange={(e) => setPilihPolaKru((ids) => e.target.checked ? [...ids, k.user_id] : ids.filter((id) => id !== k.user_id))}
            />
            {k.nama}
          </Label>
        ))}
      </fieldset>
      <p role="status" className="text-sm text-steel">Pola {polaKerja}/{polaLibur}: {hasilPola.length} sel, {new Set(hasilPola.map((s) => s.u)).size} kru.</p>
      <p className="text-sm text-steel">Urutan: {polaShiftKerja} × {polaKerja}, {polaShiftLibur} × {polaLibur}</p>
      {hasilPola.length > 0 && <ol aria-label="Contoh jadwal pola" className="flex flex-wrap gap-2 text-xs text-ink">
        {hasilPola.slice(0, polaKerja + polaLibur).map((item) => (
          <li key={`${item.u}|${item.d}`} className="rounded-md bg-surface px-2 py-1">
            {item.d.slice(8)} · {item.nilai.t}
          </li>
        ))}
      </ol>}
      <div className="flex gap-2"><Button onClick={() => {
        const eligible = hasilPola.filter((item) => {
          const current = selEfektif(item.u, item.d);
          return !current || (!/cuti|izin|ph|request/i.test(current.t) && !/cuti|izin|permintaan|permohonan|request/i.test(current.n));
        });
        setTahap((prev) => new Map([...prev, ...eligible.map((s) => [kunciSel(s.u, s.d), s.nilai] as const)]));
        setAlatDialog(null);
      }} disabled={hasilPola.length === 0} className="flex-1">
        Terapkan pola
      </Button>
      <Button variant="outline" onClick={() => setAlatDialog(null)}>Batal</Button></div>
    </Dialog>
    </>
  );
}

function RecentRosterActivity({ data, loading, error, retry }: { data: RosterSimpanItem[]; loading: boolean; error: boolean; retry: () => void }) {
  return (
    <section className={cn(cardVariants(), 'flex flex-col gap-3')}>
      <div><h2 className="text-lg font-semibold text-ink">Aktivitas terbaru</h2><p className="text-sm text-steel">Perubahan tersimpan di divisi ini.</p></div>
      {loading || error ? <StatusAsync
        status={loading ? 'memuat' : 'gagal'}
        kosong={false}
        salah={error ? 'Gagal memuat aktivitas roster.' : ''}
        cobaLagi={retry}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
        : data.length === 0 ? <p role="status" className="text-sm text-steel">Belum ada simpanan pada bulan ini.</p>
          : <ul className="flex flex-col divide-y divide-hairline-soft">{data.slice(0, 3).map((item) => <li key={item.id} className="py-3">
            <p className="font-medium text-ink">{item.aktor}</p>
            <p className="text-xs text-steel">{item.peran === 'HR' ? 'HR' : 'Kepala Divisi'} · {item.tanggal_dari}–{item.tanggal_sampai}</p>
            <p className="mt-1 text-sm text-ink">{item.jumlah_berubah} sel diubah</p>
            {item.catatan && <p className="mt-1 text-sm text-steel">{item.catatan}</p>}
            <time
              className="text-xs text-steel"
              dateTime={new Date(item.waktu).toISOString()}
            >
              {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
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
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-light text-ink">
          <CalendarCheck size={20} weight="duotone" aria-hidden />
        </span>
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
