import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  pesanError,
  type Divisi,
  type RekapRoster,
  type RosterBulan,
  type Shift,
  type RosterRingkasan,
  type RosterSelesaiResponse,
} from '@laksamana/api';
import type { MetaHalaman, AktivitasRosterResponse } from '@laksamana/api';
import { useSearchParams } from 'react-router';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/komponen/ui/dialog';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { cn } from '@/lib/utils';
import { ApiError, klien } from '../../lib/api';
import { PER_BAWAAN, useHalaman } from '../../lib/halaman';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { StatusAsync } from '../../komponen/StatusAsync';
import { TabNavRoster } from '../../komponen/TabNavRoster';
import { RiwayatRoster } from './RiwayatRoster';
import { bulanSasaran } from './roster-kelengkapan';
import { hariIniWib } from '../../lib/tanggal-wib';
import {
  bagiMinggu,
  kunciSel,
  petaBaseline,
  susunBatch,
  type SelRoster,
  type StagedRoster,
} from './roster-batch';
import { reduksiRiwayat, riwayatAwal } from './roster/riwayat-edit';
import { rencanaSalin } from './roster/salin';
import { AlatIsi, KOSONGKAN_ROSTER } from './roster/AlatIsi';
import { Pilih } from '@/komponen/Pilih';
import { AktivitasTerkini } from './roster/AktivitasTerkini';
import { TabRekap } from './roster/TabRekap';
import { TabRingkasan } from './roster/TabRingkasan';
import { GridRoster } from './roster/GridRoster';
import { useGridHalaman } from './roster/useGridHalaman';
import { barisDwDivisi, batasBulanDw, jadwalDariOverview, useDwRentang } from '../../lib/dw';
import { EditorSelRoster } from './roster/EditorSelRoster';
import { rencanakanPindah, type SelPindah } from './roster/pindah-tukar';
import { warnaShift } from './roster/warna-shift';
import { targetPeringatan } from './roster/peringatan';
import { adaPerubahanDiLuarCakupan, tanggalDalamCakupan } from './roster/cakupan-tanggal';
import { isKodeCutiTerkunci, isSelCutiTerlindungi } from './roster/kode-terkunci';
import { SealCheck } from '@phosphor-icons/react';

// Monthly roster grid (ADR-0012 J6-J8): crew rows, date columns, shift
// cells. Edits stage locally and save once as a batch; warnings never
// block. Desktop shows the whole month in an inner scroll box; phones page
// per week so the page itself never scrolls sideways. Heads plan their own
// Divisi (the server enforces it); crew is refused by the API.

type Tab = 'ringkasan' | 'grid' | 'rekap' | 'riwayat';

// Leave-vs-request diff rows from GET /hris/roster/selisih-cuti.
interface SelisihCuti {
  user_id: string;
  nama: string;
  tanggal: string;
  kode_roster: string;
}

function labelMinggu(minggu: string[]): string {
  if (minggu.length === 0) return '';
  const potong = (t: string): string => t.slice(8).replace(/^0/, '');
  return `${potong(minggu[0] ?? '')} – ${potong(minggu[minggu.length - 1] ?? '')}`;
}

export function Roster() {
  const [searchParams, setSearchParams] = useSearchParams();
  const today = useToday();
  const tampilanAwal = searchParams.get('tampilan');
  const [tab, setTabState] = useState<Tab>(
    tampilanAwal === 'ringkasan' || tampilanAwal === 'grid' || tampilanAwal === 'rekap' || tampilanAwal === 'riwayat'
      ? tampilanAwal
      : (today.data?.lingkup === 'semua' ? 'ringkasan' : 'grid')
  );

  const setTab = useCallback((nextTab: Tab) => {
    setTabState(nextTab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tampilan', nextTab);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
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
  const [isiCepat, setIsiCepat] = useState('');
  const [sedangCat, setSedangCat] = useState(false);
  const [jejakIsi, setJejakIsi] = useState<StagedRoster>(new Map());
  const sapuanIsi = useRef<StagedRoster>(new Map());
  const selCutiIsi = useRef<Set<string>>(new Set());
  const tahanKlikIsi = useRef(false);
  const [lewatiCuti, setLewatiCuti] = useState(0);
  const [alatDialog, setAlatDialog] = useState<'pilihSalin' | 'salin' | null>(null);
  const [sumberSalin, setSumberSalin] = useState<RosterBulan | null>(null);
  const [hariSalin, setHariSalin] = useState<string[]>([]);
  const [bulanSumberSalin, setBulanSumberSalin] = useState('');
  const [samakanHari, setSamakanHari] = useState(true);
  const [salinMingguMode, setSalinMingguMode] = useState(false);
  const [mingguSumber, setMingguSumber] = useState(0);
  const [mingguTujuan, setMingguTujuan] = useState<number[]>([]);
  const [salinRencana, setSalinRencana] = useState<ReturnType<typeof rencanaSalin> | null>(null);
  const [timpaTerisi, setTimpaTerisi] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tampilan');
    if (t === 'ringkasan' || t === 'grid' || t === 'rekap' || t === 'riwayat') {
      setTabState(t);
    } else if (!t && today.data != null) {
      setTabState(today.data.lingkup === 'semua' ? 'ringkasan' : 'grid');
    }
  }, [searchParams, today.data?.lingkup]);

  const divisiSemua = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const pengaturan = useQueryAman(['pengaturan'], () => klien.get<Record<string, unknown>>('/hris/settings'));
  const bulanAwal = bulanSasaran(today.data?.tgl ?? hariIniWib(), Number(pengaturan.data?.rosterHariMulai ?? 20));
  const bulanAktif = bulan || bulanAwal;
  // One page of divisions for the summary table; page state stays local so it
  // never collides with the recap's page in the URL.
  const [halRingkasan, setHalRingkasan] = useState({ halaman: 1, per: PER_BAWAAN });
  const ringkasan = useQueryAman(['roster-ringkasan', bulanAktif, String(halRingkasan.halaman), String(halRingkasan.per)], () =>
    klien.halaman<RosterRingkasan, { total: number; belum: number }>(`/hris/kelola/roster/ringkasan?bulan=${bulanAktif}&page=${halRingkasan.halaman}&per_page=${halRingkasan.per}`),
  { tahanData: true });
  // The division on the grid is read on its own, whatever page the table is on.
  const ringkasanDivisi = useQueryAman(['roster-ringkasan', bulanAktif, 'divisi', divisi], () =>
    klien.halaman<RosterRingkasan, { total: number }>(`/hris/kelola/roster/ringkasan?bulan=${bulanAktif}&divisi=${encodeURIComponent(divisi)}&page=1&per_page=1`),
  { enabled: divisi !== '' });
  const terkunci = (ringkasanDivisi.data?.data ?? ringkasan.data?.data)?.terkunci === true;
  const bolehTulis = today.data != null && today.data.lingkup !== 'sendiri' && !terkunci;
  const grid = useGridHalaman(bulanAktif, divisi);
  // The recap reads one page of crew at a time; another month or division starts at page 1.
  const halRekap = useHalaman();
  const saringRekap = divisi === '' ? '' : `${bulanAktif}|${divisi}`;
  const saringLama = useRef('');
  useEffect(() => {
    if (saringLama.current !== '' && saringLama.current !== saringRekap) halRekap.keAwal();
    saringLama.current = saringRekap;
  }, [saringRekap]);
  const rekap = useQueryAman(['roster-rekap', bulanAktif, divisi, String(halRekap.halaman), String(halRekap.per)], () =>
    klien.halaman<RekapRoster, { total: number }>(`/hris/roster/rekap?bulan=${bulanAktif}&divisi=${encodeURIComponent(divisi)}&page=${halRekap.halaman}&per_page=${halRekap.per}`),
  { enabled: tab === 'rekap' && divisi !== '', tahanData: true });
  const hr = grid.data?.bolehDivisi === null;
  const aktivitasTerbaru = useQueryAman(['roster-aktivitas-terbaru', bulanAktif, divisi], () => {
    const p = new URLSearchParams({ bulan: bulanAktif, divisi, page: '1', per_page: '3' });
    return klien.halaman<AktivitasRosterResponse['data'], MetaHalaman>(`/hris/kelola/roster/aktivitas?${p}`);
  }, { enabled: hr && divisi !== '' });
  // Leave-vs-request diff for legacy cells. A missing endpoint (backend task
  // not yet deployed) is an empty state, never an error wall.
  const selisih = useQueryAman(['roster-selisih', bulanAktif, divisi], () =>
    klien.get<SelisihCuti[]>(`/hris/roster/selisih-cuti?bulan=${bulanAktif}&divisi=${encodeURIComponent(divisi)}`),
  { enabled: hr && divisi !== '' });

  const data = grid.data;
  // Approved DW shifts of this division, read-only in the grid. No access or
  // a failed read simply leaves them out.
  const batasBulan = batasBulanDw(bulanAktif);
  const dwBulan = useDwRentang(batasBulan.dari, batasBulan.sampai);
  const dwData = dwBulan.data ?? null;
  const dwSemua = useMemo(() => jadwalDariOverview(dwData), [dwData]);
  const divisiRoster = (divisiSemua.data ?? []).find((d) => d.kode === data?.divisi || d.nama === data?.divisi || String(d.id) === data?.divisi);
  const dwBaris = useMemo(
    () => barisDwDivisi(dwSemua, [data?.divisi, divisiRoster?.kode, divisiRoster?.nama]),
    [dwSemua, data?.divisi, divisiRoster?.kode, divisiRoster?.nama],
  );
  const ringkasanTerpilih = ringkasanDivisi.data?.data.divisi[0];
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
  // Single choke-point: every manual picker (quick fill, cell editor, week
  // keyboard shortcut) draws from this leave-free list. The legend below
  // keeps the full list so leave cells stay legible.
  const shiftManual = useMemo(() => (data?.shift ?? []).filter((s) => !isKodeCutiTerkunci(s.kode)), [data]);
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
    setJejakIsi(new Map());
    setSedangCat(false);
    if (isiCepat === '') return;
    const keluar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setIsiCepat('');
      sapuanAktif.current = false;
      sapuanIsi.current.clear();
      setJejakIsi(new Map());
      setSedangCat(false);
    };
    window.addEventListener('keydown', keluar);
    return () => window.removeEventListener('keydown', keluar);
  }, [isiCepat]);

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
      setJejakIsi(new Map());
      if (sapuanIsi.current.size > 0) {
        kirimRiwayat({ tipe: 'apply', sel: [...sapuanIsi.current], lanjutan: sapuanAktif.current });
        sapuanAktif.current = true;
        sapuanIsi.current.clear();
        tahanKlikIsi.current = true;
      }
    };
    const batal = () => {
      setSedangCat(false);
      setJejakIsi(new Map());
      sapuanIsi.current.clear();
    };
    window.addEventListener('pointerup', berhenti);
    window.addEventListener('pointercancel', batal);
    window.addEventListener('blur', batal);
    return () => {
      window.removeEventListener('pointerup', berhenti);
      window.removeEventListener('pointercancel', batal);
      window.removeEventListener('blur', batal);
    };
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
    if (!target || terkunci) return;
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
      void ringkasanDivisi.refetch();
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
    setTerpilih((pilih) => new Set([...pilih].filter((key) => {
      const split = key.indexOf('|');
      const kru = data?.kru.find((item) => item.user_id === key.slice(0, split));
      const tanggal = key.slice(split + 1);
      return kru != null && tanggalDalamCakupan(kru.allowed_dates, tanggal);
    })));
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
    if (isKodeCutiTerkunci(shiftKode)) {
      setSalah('Cuti hanya lahir dari pengajuan yang disetujui.');
      return;
    }
    const nilai: SelRoster = { t: shiftKode, m: berblok ? '' : jamMulai, s: berblok ? '' : jamSelesai, n: catatan.trim() };
    if (editor === 'massal') {
      setTahap((t) => {
        const g = new Map(t);
        for (const kunci of terpilih) {
          const split = kunci.indexOf('|');
          const user = kunci.slice(0, split);
          const date = kunci.slice(split + 1);
          const crew = data?.kru.find((item) => item.user_id === user);
          if (crew && tanggalDalamCakupan(crew.allowed_dates, date)) g.set(kunci, { ...nilai });
        }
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
        for (const kunci of terpilih) {
          const split = kunci.indexOf('|');
          const user = kunci.slice(0, split);
          const date = kunci.slice(split + 1);
          const crew = data?.kru.find((item) => item.user_id === user);
          if (crew && tanggalDalamCakupan(crew.allowed_dates, date)) g.set(kunci, null);
        }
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
    const crew = data?.kru.find((item) => item.user_id === u);
    if (!crew || !tanggalDalamCakupan(crew.allowed_dates, d)) {
      setSalah('Tanggal ini berada di luar Divisi kru. Perubahan roster tidak diterapkan.');
      return;
    }
    if (modeTarget) {
      const sourceValue = selEfektif(modeTarget.sumber.u, modeTarget.sumber.d);
      const targetValue = selEfektif(u, d);
      const forbidden = (v?: SelRoster) => v && isSelCutiTerlindungi(v) ? `${namaKru.get(u) ?? u} cuti · tidak bisa diisi` : undefined;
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
    if (adaPerubahanDiLuarCakupan(batch.isi, batch.hapus, data?.kru ?? [])) {
      setSalah('Ada perubahan di luar Divisi kru. Seluruh perubahan tetap tersimpan sebagai draf; hapus atau sesuaikan perubahan tersebut sebelum menyimpan.');
      return;
    }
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
      void ringkasanDivisi.refetch();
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

  const pasangSalin = (penuh: RosterBulan, asal: RosterBulan, sasaran: string[], sourceMonth: string, hariKerja: boolean, overwrite = false) => {
    setSumberSalin(asal);
    setHariSalin(sasaran);
    setBulanSumberSalin(sourceMonth);
    setSamakanHari(hariKerja);
    setSalinMingguMode(false);
    const baselineTarget = new Map(penuh.sel.map((s) => [`${s.u}|${s.d}`, { t: s.t, m: s.m, s: s.s, n: s.n }]));
    const sumber = asal.sel.map((s) => ({ u: s.u, d: s.d, nilai: { t: s.t, m: s.m, s: s.s, n: s.n } }));
    const target = penuh.kru.flatMap((k) => sasaran.filter((d) => tanggalDalamCakupan(k.allowed_dates, d)).map((d) => {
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
      const penuh = await grid.muatSemua();
      setTimpaTerisi(false);
      pasangSalin(penuh, asal, hari.filter((d) => !tanggalTerkunci(d)), bulanLalu, true, false);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memuat roster bulan lalu.');
    }
  };

  const hitungSalinMinggu = (sourceIndex: number, targetIndices: number[], overwrite: boolean, penuh: RosterBulan | undefined = data) => {
    if (!penuh) return;
    const sumber = new Map(penuh.sel.map((s) => [`${s.u}|${s.d}`, { t: s.t, m: s.m, s: s.s, n: s.n }]));
    const weekSource = mingguSemua[sourceIndex] ?? [];
    const isi: Array<{ u: string; d: string; nilai: SelRoster }> = [];
    let timpa = 0; let cuti = 0;
    for (const targetIndex of targetIndices) for (const k of penuh.kru) for (const [i, d] of (mingguSemua[targetIndex] ?? []).entries()) {
      if (tanggalTerkunci(d)) continue;
      if (!tanggalDalamCakupan(k.allowed_dates, d)) continue;
      const sourceDate = weekSource[i];
      const nilai = sourceDate ? sumber.get(`${k.user_id}|${sourceDate}`) : undefined;
      if (!nilai) continue;
      if (isSelCutiTerlindungi(nilai)) { cuti += 1; continue; }
      const existing = tahap.has(kunciSel(k.user_id, d)) ? tahap.get(kunciSel(k.user_id, d)) : penuh.sel.find((s) => s.u === k.user_id && s.d === d);
      if (existing && isSelCutiTerlindungi(existing ?? undefined)) { cuti += 1; continue; }
      if (existing && !overwrite) continue;
      if (existing) timpa += 1;
      isi.push({ u: k.user_id, d, nilai });
    }
    setSalinRencana({ isi, timpa, cuti });
  };

  const salinMinggu = async () => {
    if (!data || mingguAktif.length === 0) return;
    let penuh: RosterBulan;
    try {
      penuh = await grid.muatSemua();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memuat roster.');
      return;
    }
    const targets = mingguSemua.map((_, i) => i).filter((i) => i !== minggu);
    setMingguSumber(minggu);
    setMingguTujuan(targets);
    setSumberSalin(penuh);
    setBulanSumberSalin(bulanAktif);
    setSalinMingguMode(true);
    hitungSalinMinggu(minggu, targets, false, penuh);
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
    const target = kru.flatMap((k) => hariSalin.filter((d) => tanggalDalamCakupan(k.allowed_dates, d)).map((d) => {
      const key = kunciSel(k.user_id, d);
      const nilai = tahap.has(key) ? tahap.get(key) ?? undefined : baselineTarget.get(key);
      return { u: k.user_id, d, nilai };
    }));
    setSalinRencana(rencanaSalin(sumber, target, bulanSumberSalin, { timpa: overwrite, hariKerja: weekdays }));
  };

  const terapkanRencana = () => {
    if (salinRencana?.isi.length) setTahap((prev) => new Map([...prev, ...salinRencana.isi.map((s) => [kunciSel(s.u, s.d), s.nilai] as const)]));
    setAlatDialog(null);
  };

  const terapkanIsi = (u: string, d: string, kode = isiCepat, sapuan = false) => {
    const crew = data?.kru.find((item) => item.user_id === u);
    if (!kode || !data || !bolehTulis || tanggalTerkunci(d) || !crew || !tanggalDalamCakupan(crew.allowed_dates, d)) return;
    if (isKodeCutiTerkunci(kode)) return;
    const existing = selEfektif(u, d);
    if (existing && isSelCutiTerlindungi(existing)) {
      const key = kunciSel(u, d);
      if (!selCutiIsi.current.has(key)) {
        selCutiIsi.current.add(key);
        setLewatiCuti(selCutiIsi.current.size);
      }
      return;
    }
    const kosongkan = kode === KOSONGKAN_ROSTER;
    const nilai = kosongkan ? null : { t: kode, m: '', s: '', n: '' };
    if (sapuan) setJejakIsi((prev) => {
      const key = kunciSel(u, d);
      if (prev.has(key)) return prev;
      return new Map(prev).set(key, existing?.t === kode ? existing : nilai);
    });
    if (kosongkan ? existing === undefined : existing?.t === kode) return;
    if (sapuan) sapuanIsi.current.set(kunciSel(u, d), nilai);
    else {
      kirimRiwayat({ tipe: 'apply', sel: [[kunciSel(u, d), nilai]], lanjutan: sapuanAktif.current });
      sapuanAktif.current = true;
    }
  };

  const hari = data?.hari ?? [];
  const mingguSemua = useMemo(() => bagiMinggu(hari), [hari]);
  const mingguAktif = mingguSemua[Math.min(minggu, Math.max(mingguSemua.length - 1, 0))] ?? [];
  const kru = data?.kru ?? [];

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

  // Deep-link reuse: jump to a cell from a warning or a leave-diff row.
  const lompatKeSel = (userId: string, tanggal: string) => {
    grid.bukaKru(userId);
    const weekIndex = mingguSemua.findIndex((week) => week.includes(tanggal));
    if (weekIndex >= 0) setMinggu(weekIndex);
    // The page holding the cell may still be loading: look again for a few seconds.
    const cari = (sisa: number) => setTimeout(() => {
      const cell = [...document.querySelectorAll<HTMLButtonElement>('[data-roster-cell]')].find(
        (item) => item.dataset.rosterUser === userId && item.dataset.rosterDate === tanggal,
      );
      if (!cell && sisa > 0) { cari(sisa - 1); return; }
      cell?.scrollIntoView?.({ behavior: 'smooth', block: 'center', inline: 'center' }); cell?.focus();
    }, sisa === 20 ? 0 : 150);
    cari(20);
  };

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
    <div className="flex w-full min-w-0 max-w-full flex-col gap-4">
    <div className="flex w-full min-w-0 max-w-full flex-col gap-4">
      <TabNavRoster aktifId={tab} onGantiTabRoster={setTab} />
      <div>
        <h1 className="judul-halaman text-ink">Roster</h1>
        <p className="mt-1 text-base text-steel">Jadwal resmi mengikuti roster. Sel kosong berarti tidak terjadwal.</p>
      </div>

      {tab !== 'ringkasan' && <div className="grid grid-cols-2 gap-2 md:grid-cols-[12rem_12rem_1fr] md:items-end">
        <Label>
          Bulan
          <Input ukuran="filter" type="month" value={bulanAktif} onChange={(e) => gantiBulanDivisi(e.target.value, divisi)} />
        </Label>
        <Pilih label="Divisi" nilai={divisi} ubah={(v) => gantiBulanDivisi(bulanAktif, v)} opsi={opsiDivisi.map((d) => ({ kunci: d.kode, label: d.nama }))} />
        {kotor > 0 && (
          <p role="status" className="text-sm font-medium text-ink max-md:col-span-2 md:text-right">
            {kotor} sel belum disimpan.
          </p>
        )}
      </div>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {terkunci && <p className="rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-steel">Periode terkunci</p>}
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

      <div id="panel-roster-ringkasan" role="tabpanel" aria-labelledby="tab-roster-ringkasan" hidden={tab !== 'ringkasan'}>
        {tab === 'ringkasan' && <>
        <TabRingkasan
          bulan={bulanAktif}
          gantiBulan={(b) => { setBulan(b); setHalRingkasan((h) => ({ ...h, halaman: 1 })); }}
          menunggu={ringkasan.isPending}
          gagal={ringkasan.isError}
          data={ringkasan.data?.data}
          hal={{
            ...halRingkasan,
            ubah: (halaman) => setHalRingkasan((h) => ({ ...h, halaman })),
            ubahPer: (per) => setHalRingkasan({ halaman: 1, per }),
          }}
          total={ringkasan.data?.meta.total ?? 0}
          belum={ringkasan.data?.meta.belum ?? 0}
          sibuk={ringkasan.isFetching}
          muatUlang={() => ringkasan.refetch()}
          tglHariIni={today.data?.tgl}
          dw={dwData}
          bukaDivisi={(kode) => { gantiBulanDivisi(bulanAktif, kode); setTab('grid'); }}
          ubahSelesai={(selesai, target) => void ubahSelesai(selesai, target)}
          mintaKonfirmasi={(d) => { setDivisiKonfirmasi(d); setKonfirmasiSelesai(true); }}
        />
        </>}
      </div>

      <div id="panel-roster-grid" role="tabpanel" aria-labelledby="tab-roster-grid" hidden={tab !== 'grid'}>
        {tab === 'grid' && <>
        {!HR && today.data != null && ringkasanTerpilih && (
          <Card className="mb-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-ink text-lg font-bold lg:text-xl">{ringkasanTerpilih.divisi} · {ringkasanTerpilih.persen}% terisi</h2>
                <p className="text-sm text-steel">
                  {ringkasanTerpilih.sel_terisi}/{ringkasanTerpilih.sel_wajib} shift · {ringkasanTerpilih.sel_kosong} sel kosong
                </p>
              </div>
              {terkunci ? <span className="text-sm text-steel">Periode terkunci</span>
                : ringkasanTerpilih.selesai ? <Button variant="outline" onClick={() => void ubahSelesai(false)}>Batalkan tanda selesai</Button>
                  : <Button onClick={() => ringkasanTerpilih.sel_kosong > 0 ? setKonfirmasiSelesai(true) : void ubahSelesai(true)}>Tandai selesai</Button>}
            </div>
            {ringkasanTerpilih.selesai && (
              <p className="text-sm text-moss-dark">
                Selesai dicek {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(ringkasanTerpilih.selesai.at))}
              </p>
            )}
            {!terkunci && <p className="text-xs text-steel">Perubahan roster berikutnya akan menghapus tanda selesai.</p>}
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
        ) : grid.total === 0 ? (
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
                shift={shiftManual}
                isiCepat={isiCepat}
                setIsiCepat={(kode) => {
                  if (kode !== isiCepat) sapuanAktif.current = false;
                  setIsiCepat(kode);
                }}
                mulaiIsi={() => {
                  setIsiCepat(shiftManual[0]?.kode ?? '');
                  sapuanAktif.current = false;
                  sapuanIsi.current.clear();
                  setLewatiCuti(0);
                  selCutiIsi.current.clear();
                }}
                selesaiIsi={() => { setIsiCepat(''); sapuanAktif.current = false; sapuanIsi.current.clear(); }}
                undo={() => { sapuanAktif.current = false; kirimRiwayat({ tipe: 'undo' }); }}
                redo={() => { sapuanAktif.current = false; kirimRiwayat({ tipe: 'redo' }); }}
                langkahUndo={riwayat.lalu.length}
                langkahRedo={riwayat.depan.length}
                duplikat={() => setAlatDialog('pilihSalin')}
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
                <h2 className="text-ink text-lg font-bold lg:text-xl">
                  {new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' }).format(new Date(`${bulanAktif}-01T12:00:00Z`))}
                </h2>
                <strong className="text-xl text-ink">{ringkasanTerpilih.persen}%</strong>
                <span className="text-steel">terisi</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface">
                <span className="block h-full bg-gold" style={{ width: `${ringkasanTerpilih.persen}%` }} />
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
            {sedangCat && jejakIsi.size > 0 && <p role="status" className="pointer-events-none fixed bottom-24 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-field bg-primary px-4 py-2 text-sm font-medium text-on-primary md:bottom-6">{jejakIsi.size} sel dipilih · {isiCepat === KOSONGKAN_ROSTER ? 'Lepaskan untuk mengosongkan' : `Lepaskan untuk mengisi ${isiCepat}`}</p>}
            <GridRoster
              data={data}
              baris={grid.baris}
              hal={grid.hal}
              total={grid.total}
              sibuk={grid.isFetching}
              cakupanSemua={grid.cakupan}
              dw={dwData ? dwBaris : undefined}
              today={today.data?.tgl}
              visibleDays={mingguAktif}
              editable={bolehTulis}
              multiSelect={pilihBanyak}
              selected={terpilih}
              activeCell={editor && editor !== 'massal' ? kunciSel(editor.u, editor.d) : undefined}
              staged={tahap}
              quickFill={isiCepat !== ''}
              paintTrail={jejakIsi}
              keyOf={kunciSel}
              effective={selEfektif}
              label={labelSel}
              locked={tanggalTerkunci}
              allowRestrictedTarget={modeTarget !== null}
              onDragDrop={(sumber, tujuan) => {
                const crewSource = data.kru.find((item) => item.user_id === sumber.u);
                const crewTarget = data.kru.find((item) => item.user_id === tujuan.u);
                if (!crewSource || !crewTarget || !tanggalDalamCakupan(crewSource.allowed_dates, sumber.d) || !tanggalDalamCakupan(crewTarget.allowed_dates, tujuan.d)) {
                  setSalah('Tanggal ini berada di luar Divisi kru. Perubahan roster tidak diterapkan.');
                  return;
                }
                const sourceValue = selEfektif(sumber.u, sumber.d);
                const targetValue = selEfektif(tujuan.u, tujuan.d);
                const isRestricted = (v?: SelRoster) => !!v && isSelCutiTerlindungi(v);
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
                const crew = data.kru.find((item) => item.user_id === tujuan.u);
                if (!crew || !tanggalDalamCakupan(crew.allowed_dates, tujuan.d)) { setSalah('Tanggal ini berada di luar Divisi kru. Perubahan roster tidak diterapkan.'); return; }
                const value = selEfektif(tujuan.u, tujuan.d);
                if (!bolehTulis || tanggalTerkunci(tujuan.d)) { setSalah('Tanggal terkunci atau roster hanya bisa dibaca.'); return; }
                if (isKodeCutiTerkunci(kode)) { setSalah('Cuti hanya lahir dari pengajuan yang disetujui.'); return; }
                if (value && isSelCutiTerlindungi(value)) {
                  setSalah(`${namaKru.get(tujuan.u) ?? tujuan.u} cuti · tidak bisa diisi`);
                  return;
                }
                kirimRiwayat({ tipe: 'apply', sel: [[kunciSel(tujuan.u, tujuan.d), { t: kode, m: '', s: '', n: '' }]] });
              }}
              onCellClick={(u, d) => {
                if (isiCepat && tahanKlikIsi.current) tahanKlikIsi.current = false;
                else if (isiCepat) terapkanIsi(u, d);
                else ketukSel(u, d);
              }}
              onPointerDown={(event, u, d) => {
                if (isiCepat && event.pointerType !== 'touch' && event.button === 0) {
                  event.preventDefault();
                  event.currentTarget.focus({ preventScroll: true });
                  setJejakIsi(new Map());
                  tahanKlikIsi.current = true;
                  setSedangCat(true);
                  terapkanIsi(u, d, isiCepat, true);
                }
              }}
              onPointerEnter={(u, d) => { if (isiCepat && sedangCat) terapkanIsi(u, d, isiCepat, true); }}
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
                if (event.key === 'Escape') { setIsiCepat(''); sapuanAktif.current = false; }
                if (isiCepat && event.key.length === 1) {
                  const shift = shiftManual.find((item) => item.kode.toLowerCase().startsWith(event.key.toLowerCase()));
                  if (shift) { setIsiCepat(shift.kode); terapkanIsi(u, d, shift.kode); }
                }
              }}
            />
          </div>
          {hr && <aside className="hidden xl:flex xl:flex-col xl:gap-3">
            <details open className="rounded-xl border border-hairline bg-canvas p-4">
              <summary className="cursor-pointer font-semibold text-ink">Masalah ({peringatan.length})</summary>
              {peringatan.length ? <ul className="mt-3 flex flex-col gap-2">{peringatan.map((item) => {
                const target = targetPeringatan(item, data.kru, bulanAktif);
                return <li key={item} className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">{target ? <button type="button" onClick={() => lompatKeSel(target.userId, target.tanggal)} className="w-full text-left underline-offset-2 hover:underline">{item}</button> : item}</li>;
              })}</ul>
                : <p className="mt-3 text-sm text-steel">Tidak ada peringatan dari penyimpanan terakhir.</p>}
              <h3 className="mt-4 text-sm font-semibold text-ink">Selisih cuti ({selisih.data?.length ?? 0})</h3>
              <p className="mt-1 text-xs text-steel">Cuti tanpa pengajuan yang disetujui — bereskan lewat alur pengajuan.</p>
              {selisih.isPending ? <p className="mt-2 text-sm text-steel">Memeriksa selisih cuti…</p>
                : selisih.data && selisih.data.length > 0 ? <ul className="mt-2 flex flex-col gap-2">{selisih.data.map((item) => (
                  <li key={`${item.user_id}|${item.tanggal}`} className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">
                    <button type="button" onClick={() => lompatKeSel(item.user_id, item.tanggal)} className="w-full text-left underline-offset-2 hover:underline">
                      {item.nama} · {item.tanggal} · {item.kode_roster}
                    </button>
                  </li>
                ))}</ul>
                  : <p className="mt-2 text-sm text-steel">Tidak ada selisih cuti tanpa pengajuan.</p>}
            </details>
            <details open className="rounded-xl border border-hairline bg-canvas p-4">
              <summary className="cursor-pointer font-semibold text-ink">Pola Shift</summary>
              <ul className="mt-3 flex flex-col gap-2">{data.shift.map((shift) => {
                const tint = warnaShift(shift.kode, shift.libur);
                // Leave codes stay visible so approved cells stay legible, but
                // they cannot be dragged: they are born from requests only.
                const terkunci = isKodeCutiTerkunci(shift.kode);
                return <li
                  key={shift.kode}
                  draggable={bolehTulis && !terkunci}
                  onDragStart={(event) => { if (!terkunci) event.dataTransfer.setData('text/roster-shift', shift.kode); }}
                  className="flex cursor-grab items-center gap-3 border-b border-hairline-soft py-2"
                >
                  <span className={cn('grid h-10 min-w-12 place-items-center rounded-lg font-bold', tint.latar, tint.teks)}>{shift.kode.slice(0, 2)}</span>
                  <span className="text-sm text-ink">
                    {shift.nama}
                    <span className="block text-xs text-steel">
                      {shift.libur ? 'Libur' : `${shift.mulai}–${shift.selesai}`}
                    </span>
                    {terkunci && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-surface-soft px-2 py-0.5 text-[12.5px] font-medium text-steel">
                        <SealCheck size={12} aria-hidden />via pengajuan
                      </span>
                    )}
                  </span>
                </li>;
              })}</ul>
              <div className="mt-4 rounded-xl border border-dashed border-hairline-strong bg-surface-soft p-3 text-sm text-steel">
                <span className="mr-2 text-lg" aria-hidden>↔</span>
                <strong className="text-ink">Tarik ke sel</strong>
                <p className="mt-1">Klik salah satu shift, lalu tarik ke tanggal di kalender.</p>
              </div>
            </details>
            <AktivitasTerkini
              data={aktivitasTerbaru.data?.data.simpan ?? []}
              loading={aktivitasTerbaru.isPending}
              error={aktivitasTerbaru.isError}
              retry={() => void aktivitasTerbaru.refetch()}
            />
          </aside>}
          </div>
        )}
        </>}
      </div>

      <div id="panel-roster-riwayat" role="tabpanel" aria-labelledby="tab-roster-riwayat" hidden={tab !== 'riwayat'}>
        {tab === 'riwayat' && <RiwayatRoster />}
      </div>

      <div id="panel-roster-rekap" role="tabpanel" aria-labelledby="tab-roster-rekap" hidden={tab !== 'rekap'}>
        {tab === 'rekap' && <>
        <TabRekap
          menunggu={rekap.isPending}
          gagal={rekap.isError}
          salah={rekap.error ? pesanError((rekap.error as { code?: string }).code ?? '', 'Gagal memuat rekap.') : ''}
          data={rekap.data?.data}
          hal={halRekap}
          total={rekap.data?.meta.total ?? 0}
          sibuk={rekap.isFetching}
          muatUlang={() => rekap.refetch()}
          dw={dwData}
          divisiKunci={[data?.divisi, divisiRoster?.kode, divisiRoster?.nama]}
          bulan={bulanAktif}
        />
        </>}
      </div>

      <EditorSelRoster
        terbuka={editor !== null}
        banyak={editor === 'massal' ? terpilih.size : 0}
        shift={shiftManual}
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
    </div>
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
        <DialogTitle>Pratinjau duplikat roster</DialogTitle>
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
        <Button onClick={terapkanRencana} disabled={!salinRencana || salinRencana.isi.length === 0} className="flex-1">Terapkan duplikat</Button>
        <Button variant="outline" onClick={() => setAlatDialog(null)}>Batal</Button>
      </div>
    </Dialog>
    <Dialog
      isOpen={alatDialog === 'pilihSalin'}
      onOpenChange={(open) => { if (!open) setAlatDialog(null); }}
      tombolTutup={false}
      className="flex flex-col gap-4"
    >
      <DialogHeader className="pr-0"><DialogTitle>Duplikat jadwal</DialogTitle>
        <DialogDescription>Pilih sumber jadwal yang akan diduplikat.</DialogDescription>
      </DialogHeader>
      <Button onClick={() => void salinMinggu()}>Duplikat minggu ini</Button>
      <Button variant="outline" onClick={() => void salinBulanLalu()}>Duplikat dari bulan lalu</Button>
    </Dialog>
    </div>
  );
}
