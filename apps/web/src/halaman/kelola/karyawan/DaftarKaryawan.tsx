import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CaretRight, ClockCountdown, FileText, Plus, ScanSmiley, UserCheck } from '@phosphor-icons/react';
import { pesanError, type Divisi, type DwPekerja, type FaceRow, type Karyawan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Pilih } from '@/komponen/Pilih';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { klien } from '../../../lib/api';
import { labelAkunDw } from '../../../lib/akun-dw';
import { daftarCsv, hrdDw, labelDivisiDw, saringDw, useDw } from '../../../lib/dw';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { inisial, tintDivisi } from '../organisasi/warna';
import { formatHpIndonesia } from '../format-hp';
import { FormDw } from './FormDw';
import { KUNCI_KARYAWAN, LABEL_STATUS_KERJA, kelengkapan, sisaHari, teksSisa } from './kontrak';
import { jumlahHalaman, useHalaman } from '../../../lib/halaman';
import { Paginasi } from '../../../komponen/Paginasi';

// Daftar karyawan (mockups 01 and 06): the list reads as HR's to-do list.
// Four quick filters count what needs action today; the table carries the
// contract countdown and data completeness so HR sees why a row matters.
// Clicking a row opens the profile page.

type Cepat = 'lengkapi' | 'kontrak' | 'percobaan' | 'wajah';
type Lingkup = 'aktif' | 'keluar' | 'semua';
type Jenis = 'semua' | 'karyawan' | 'dw';

const STATUS_KERJA = ['PROBATION', 'KONTRAK', 'TETAP', 'MAGANG'];
const LABEL_STATUS = LABEL_STATUS_KERJA;

/** "1 thn 2 bln", "11 bln", "3 mgg" since the join date. */
function masaKerja(tgl: string | null): string {
  if (!tgl) return '';
  const hari = -(sisaHari(tgl) ?? 0);
  if (hari < 0) return 'Belum mulai';
  if (hari < 30) return `${Math.max(1, Math.floor(hari / 7))} mgg`;
  const bulan = Math.floor(hari / 30.44);
  const t = Math.floor(bulan / 12);
  const b = bulan % 12;
  return t === 0 ? `${b} bln` : b === 0 ? `${t} thn` : `${t} thn ${b} bln`;
}

function tglPendek(tgl: string): string {
  const t = Date.parse(`${tgl}T00:00:00+07:00`);
  if (!Number.isFinite(t)) return tgl;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(t);
}

function PenandaTenggat({ tgl }: { tgl: string | null }) {
  const sisa = sisaHari(tgl);
  if (tgl === null || sisa === null) return <span className="text-steel">Tidak ada</span>;
  const dekat = sisa <= 30;
  return (
    <span className="flex flex-col items-start gap-1">
      <span>{tglPendek(tgl)}</span>
      {dekat && (
        <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', sisa < 0 ? 'bg-coral-light text-coral-dark' : 'bg-yellow-light text-yellow-dark')}>
          {teksSisa(sisa)}
        </span>
      )}
    </span>
  );
}

const LABEL_SARING = { kontrak: 'Kontrak perlu ditindaklanjuti', dokumen: 'Dokumen segera habis' } as const;
type Saring = keyof typeof LABEL_SARING;

// Contract countdown from the list row: only shown within 30 days or once passed.
function LencanaKontrak({ sisa }: { sisa: number | null | undefined }) {
  if (sisa === null || sisa === undefined || sisa > 30) return null;
  return (
    <span className={cn('w-fit max-w-36 whitespace-normal rounded-md px-2 py-0.5 text-xs leading-snug [overflow-wrap:anywhere]', sisa < 0 ? 'bg-coral-light text-coral-dark' : 'bg-yellow-light text-yellow-dark')}>
      {sisa < 0 ? `Kontrak lewat ${-sisa} hari` : sisa === 0 ? 'Kontrak berakhir hari ini' : `Kontrak ${sisa} hari lagi`}
    </span>
  );
}

// What is still empty, shown on hover (title) and read by screen readers.
const teksKurang = (kurang: string[]): string => (kurang.length === 0 ? 'Data sudah lengkap' : `Belum lengkap: ${kurang.join(', ')}`);

function Kelengkapan({ k }: { k: Karyawan }) {
  const { isi, total, kurang } = kelengkapan(k);
  return (
    <span className="flex w-24 flex-col gap-1" title={teksKurang(kurang.map((x) => x.label))} aria-label={`Kelengkapan data ${isi} dari ${total}. ${teksKurang(kurang.map((x) => x.label))}`}>
      <span className="text-sm font-semibold text-ink">{isi}/{total}</span>
      <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-hairline-soft">
        <span className={cn('block h-full rounded-full', isi === total ? 'bg-success-accent' : 'bg-gold')} style={{ width: `${(isi / total) * 100}%` }} />
      </span>
    </span>
  );
}

// A DW has no contract, so completeness counts the profile fields HRD fills in.
function kelengkapanDw(p: DwPekerja): { isi: number; total: number; kurang: string[] } {
  const bidang: [string, string | null | undefined][] = [['No. HP', p.hp], ['Gender', p.gender], ['Area tinggal', p.area], ['Divisi', p.divisi], ['Posisi', p.posisi]];
  const kurang = bidang.filter(([, v]) => (v ?? '').trim() === '').map(([label]) => label);
  return { isi: bidang.length - kurang.length, total: bidang.length, kurang };
}

function KelengkapanDw({ p }: { p: DwPekerja }) {
  const { isi, total, kurang } = kelengkapanDw(p);
  return (
    <span className="flex w-24 flex-col gap-1" title={teksKurang(kurang)} aria-label={`Kelengkapan data ${isi} dari ${total}. ${teksKurang(kurang)}`}>
      <span className="text-sm font-semibold text-ink">{isi}/{total}</span>
      <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-hairline-soft">
        <span className={cn('block h-full rounded-full', isi === total ? 'bg-success-accent' : 'bg-gold')} style={{ width: `${(isi / total) * 100}%` }} />
      </span>
    </span>
  );
}

const kerjaBulanIni = (p: DwPekerja) => `${p.kerjaBulanIni}× bulan ini`;

/** "Pekanbaru · 0812 3456 7890": the two facts HRD looks for first under a DW's name. */
const kontakDw = (p: DwPekerja) => [p.area, p.hp ? formatHpIndonesia(p.hp) : ''].filter((v) => v !== '').join(' · ');
const terakhirKerja = (p: DwPekerja) => (p.terakhirKerja ? `Terakhir ${tglPendek(p.terakhirKerja)}` : 'Belum pernah kerja');

function ChipDivisi({ nama, id }: { nama: string | null | undefined; id?: number | null }) {
  if (!nama) return <span className="text-sm text-steel">Belum dipetakan</span>;
  return <span className={cn('rounded-md px-2.5 py-1 text-xs font-medium text-ink', tintDivisi(nama, id))}>{nama}</span>;
}

// DW (Pekerja Harian) rows live in the DW module, not in HRIS. They share
// the list but have no contract, completeness or status kerja.
function ChipDw({ p }: { p: DwPekerja }) {
  const divisi = daftarCsv(p.divisi);
  if (divisi.length === 0) return <span className="text-sm text-steel">Belum dipetakan</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {divisi.map((d) => <ChipDivisi key={d} nama={labelDivisiDw(d)} />)}
    </span>
  );
}

// HRIS login indicator of a DW (#427). Only HRD gets `akun`, so heads see nothing.
function LencanaAkunDw({ p }: { p: DwPekerja }) {
  if (!p.akun) return null;
  const varian = p.akun.status === 'AKTIF' ? 'sukses' : p.akun.status === 'NONAKTIF' ? 'tolak' : 'netral';
  return <Badge variant={varian}>{labelAkunDw(p.akun.status)}</Badge>;
}

export function DaftarKaryawan() {
  const navigasi = useNavigate();
  const [params, setParams] = useSearchParams();
  const cepat = (params.get('cepat') ?? '') as Cepat | '';
  const saringParam = params.get('saring');
  const saring: Saring | '' = saringParam === 'kontrak' || saringParam === 'dokumen' ? saringParam : '';
  const [lingkup, setLingkup] = useState<Lingkup>('aktif');
  const [divisiFilter, setDivisiFilter] = useState('');
  const [statusKerja, setStatusKerja] = useState('');
  const [cari, setCari] = useState('');
  const [q, setQ] = useState('');
  const [jenis, setJenis] = useState<Jenis>('semua');
  const [tambahDw, setTambahDw] = useState(false);
  const hal = useHalaman();

  // Search hits the server; one request per pause, not per letter.
  useEffect(() => {
    const t = window.setTimeout(() => setQ(cari.trim()), 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const param = new URLSearchParams({ status: lingkup });
  if (divisiFilter !== '') param.set('divisi', divisiFilter);
  if (q !== '') param.set('q', q);
  if (saring !== '') param.set('saring', saring);
  const daftar = useQueryAman([...KUNCI_KARYAWAN.daftar, lingkup, divisiFilter, q, saring], () =>
    klien.get<Karyawan[]>(`/hris/kelola/karyawan?${param.toString()}`),
  );
  // Same key as the unfiltered list, so the total never moves with the search box.
  const semuaAktif = useQueryAman([...KUNCI_KARYAWAN.daftar, 'aktif', '', '', ''], () => klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const wajah = useQueryAman(['kelola-wajah'], () => klien.get<FaceRow[]>('/hris/faces'), { enabled: bolehTulis });

  const dw = useDw();
  const dwData = dw.data ?? null;
  const bolehTulisDw = hrdDw(dwData?.peran);

  const punyaWajah = useMemo(() => new Set((wajah.data ?? []).map((w) => w.user_id)), [wajah.data]);
  const semua = useMemo(
    () => (daftar.data ?? []).filter((k) => statusKerja === '' || k.status_kerja === statusKerja),
    [daftar.data, statusKerja],
  );
  const aktif = semua.filter((k) => k.tanggal_keluar === null || (sisaHari(k.tanggal_keluar) ?? 0) >= 0);
  const per: Record<Cepat, Karyawan[]> = {
    lengkapi: aktif.filter((k) => kelengkapan(k).kurang.length > 0),
    kontrak: aktif.filter((k) => {
      const s = sisaHari(k.akhir_kontrak);
      return s !== null && s <= 30;
    }),
    percobaan: aktif.filter((k) => {
      const s = sisaHari(k.akhir_percobaan);
      return k.status_kerja === 'PROBATION' && s !== null && s <= 14;
    }),
    wajah: wajah.data ? aktif.filter((k) => !punyaWajah.has(k.user_id)) : [],
  };
  const barisKaryawan = cepat === '' ? semua : per[cepat];
  // The quick cards, the Saring param and the status kerja filter are about
  // employees only, so DW rows step aside while one of them is on.
  const dwTampil = dwData !== null && jenis !== 'karyawan' && cepat === '' && saring === '' && statusKerja === '';
  const divisiDipilih = (divisi.data ?? []).find((d) => String(d.id) === divisiFilter) ?? null;
  const barisDw = useMemo(
    () => (dwTampil && dwData ? saringDw(dwData.pekerja, { lingkup, divisi: divisiDipilih, q }) : []),
    [dwTampil, dwData, lingkup, divisiDipilih, q],
  );
  const totalDwAktif = dwData ? dwData.pekerja.filter((p) => p.status === 'AKTIF').length : null;
  const baris = jenis === 'dw' ? [] : barisKaryawan;
  const nBaris = baris.length + barisDw.length;
  // One page runs through employees first, then DW. Both lists are already in
  // memory: the quick cards count every row and DW comes from another module.
  const awal = (Math.min(hal.halaman, jumlahHalaman(nBaris, hal.per)) - 1) * hal.per;
  const barisTampil = baris.slice(awal, awal + hal.per);
  const dwHalIni = barisDw.slice(Math.max(0, awal - baris.length), Math.max(0, awal + hal.per - baris.length));
  const hanyaDw = jenis === 'dw';
  const memuat = hanyaDw ? dw.isPending : daftar.isPending;
  const gagal = hanyaDw ? dw.isError : daftar.isError;
  const galatMuat = (hanyaDw ? dw.error : daftar.error) as { code?: string } | null;

  const KARTU: { kunci: Cepat; label: string; Ikon: typeof FileText; bantu: string }[] = [
    { kunci: 'lengkapi', label: 'Perlu dilengkapi', Ikon: FileText, bantu: 'Data pribadi atau pemetaan kosong' },
    { kunci: 'kontrak', label: 'Kontrak hampir habis', Ikon: ClockCountdown, bantu: 'Dalam 30 hari atau sudah lewat' },
    { kunci: 'percobaan', label: 'Percobaan selesai', Ikon: UserCheck, bantu: 'Dalam 14 hari atau sudah lewat' },
    { kunci: 'wajah', label: 'Wajah belum terdaftar', Ikon: ScanSmiley, bantu: 'Belum bisa absen' },
  ];

  const gantiCepat = (k: Cepat | '') => {
    const p = new URLSearchParams(params);
    p.delete('halaman');
    if (k === '' || k === cepat) p.delete('cepat');
    else p.set('cepat', k);
    setParams(p, { replace: true });
  };

  const hapusSaring = () => {
    const p = new URLSearchParams(params);
    p.delete('halaman');
    p.delete('saring');
    setParams(p, { replace: true });
  };

  const buka = (k: Karyawan) => navigasi(`/kelola/karyawan/${k.user_id}`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="judul-halaman text-ink">Karyawan</h1>
          <p className="mt-1 text-base text-steel">Kelola data dan tindak lanjut karyawan.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {bolehTulisDw && (
            <Button variant="outline" onClick={() => setTambahDw(true)}>
              <Plus size={18} weight="bold" aria-hidden />
              Tambah DW
            </Button>
          )}
          {bolehTulis && (
            <Button asChild>
              <Link to="/kelola/karyawan/baru">
                <Plus size={18} weight="bold" aria-hidden />
                Tambah karyawan
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div aria-label="Ringkasan" role="group" className="grid grid-cols-2 gap-3">
        <button
          type="button"
          aria-pressed={jenis === 'karyawan'}
          onClick={() => {
            hal.keAwal();
            setJenis(jenis === 'karyawan' ? 'semua' : 'karyawan');
            setLingkup('aktif');
          }}
          className={cn(
            'baris-tekan flex flex-col rounded-panel bg-canvas p-5 text-left shadow-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            jenis === 'karyawan' && 'ring-2 ring-gold ring-inset',
          )}
        >
          <span className="text-sm font-medium text-slate">Total karyawan</span>
          <span className="mt-1 font-display text-[2rem] leading-tight font-extrabold tracking-tight text-ink tabular-nums">{semuaAktif.data ? semuaAktif.data.length : '…'}</span>
          <span className="text-sm text-slate">{jenis === 'karyawan' ? 'Menampilkan karyawan' : 'Karyawan aktif · ketuk untuk melihat'}</span>
        </button>
        {dwData && (
          <button
            type="button"
            aria-pressed={jenis === 'dw'}
            onClick={() => {
              hal.keAwal();
              setJenis(jenis === 'dw' ? 'semua' : 'dw');
              setLingkup('aktif');
            }}
            className={cn(
              'baris-tekan flex flex-col rounded-panel bg-canvas p-5 text-left shadow-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              jenis === 'dw' && 'ring-2 ring-gold ring-inset',
            )}
          >
            <span className="text-sm font-medium text-slate">Total anggota DW</span>
            <span className="mt-1 font-display text-[2rem] leading-tight font-extrabold tracking-tight text-ink tabular-nums">{totalDwAktif}</span>
            <span className="text-sm text-slate">{jenis === 'dw' ? 'Menampilkan anggota DW' : 'Pekerja harian aktif · ketuk untuk melihat'}</span>
          </button>
        )}
      </div>

      {/* Follow-ups show only while something needs doing; a clean count removes its notice. */}
      {KARTU.some((c) => cepat === c.kunci || (c.kunci === 'wajah' && !wajah.data ? false : per[c.kunci].length > 0)) && (
        <div role="group" aria-label="Perlu tindak lanjut" className="flex flex-col gap-2">
          {KARTU.map((c) => {
            const nyala = cepat === c.kunci;
            const n = c.kunci === 'wajah' && !wajah.data ? null : per[c.kunci].length;
            if (!nyala && (n === null || n === 0)) return null;
            return (
              <button
                key={c.kunci}
                type="button"
                aria-pressed={nyala}
                onClick={() => gantiCepat(c.kunci)}
                className={cn(
                  'baris-tekan flex min-h-14 w-full items-center gap-3 rounded-xl border bg-surface-yellow px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  nyala ? 'border-gold ring-2 ring-gold ring-inset' : 'border-gold/40 hover:border-gold',
                )}
              >
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-gold-deep">
                  <c.Ikon size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{c.label}</span>
                  <span className="block text-sm text-slate">{c.bantu}</span>
                </span>
                <span className="font-display text-2xl font-extrabold tabular-nums text-ink">{n}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className={`grid grid-cols-2 gap-2 md:items-end ${dwData ? 'md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr]' : 'md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr]'}`}>
        <Label className="col-span-2 md:col-span-1">
          Cari
          <Input type="search" value={cari} onChange={(e) => { setCari(e.target.value); hal.keAwal(); }} placeholder="Cari nama, HP, atau email" />
        </Label>
        <Pilih label="Divisi" nilai={divisiFilter} ubah={(v) => { setDivisiFilter(v); hal.keAwal(); }} opsi={[{ kunci: '', label: 'Semua divisi' }, ...(divisi.data ?? []).map((d) => ({ kunci: String(d.id), label: d.nama }))]} />
        <Pilih label="Status kerja" nilai={statusKerja} ubah={(v) => { setStatusKerja(v); hal.keAwal(); }} opsi={[{ kunci: '', label: 'Semua status kerja' }, ...STATUS_KERJA.map((s) => ({ kunci: s, label: LABEL_STATUS[s] ?? s }))]} />
        {dwData && (
          <Pilih label="Jenis" nilai={jenis} ubah={(v) => { setJenis(v as Jenis); hal.keAwal(); }} opsi={[{ kunci: 'semua', label: 'Semua' }, { kunci: 'karyawan', label: 'Karyawan' }, { kunci: 'dw', label: 'DW' }]} />
        )}
        <Pilih label="Tampilkan" nilai={lingkup} ubah={(v) => { setLingkup(v as Lingkup); hal.keAwal(); }} opsi={[{ kunci: 'aktif', label: 'Aktif' }, { kunci: 'keluar', label: 'Sudah keluar' }, { kunci: 'semua', label: 'Semua' }]} />
      </div>

      {saring !== '' && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate">
          <span className="rounded-md bg-yellow-light px-3 py-1 text-xs font-semibold text-ink">Saring: {LABEL_SARING[saring]}</span>
          <Button variant="link" onClick={hapusSaring} className="min-h-11">Hapus saringan</Button>
        </p>
      )}

      {cepat !== '' && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate">
          {barisKaryawan.length} karyawan · {KARTU.find((c) => c.kunci === cepat)?.label}
          <Button variant="link" onClick={() => gantiCepat('')} className="min-h-11">Hapus filter cepat</Button>
        </p>
      )}

      {!hanyaDw && dw.isError && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-steel">
          Data DW belum dapat dimuat.
          <Button variant="link" onClick={() => void dw.refetch()} className="min-h-11">Coba lagi</Button>
        </p>
      )}

      {memuat || gagal ? (
        <StatusAsync
          status={memuat ? 'memuat' : 'gagal'}
          kosong={false}
          salah={galatMuat ? pesanError(galatMuat.code ?? '', hanyaDw ? 'Data DW belum dapat dimuat.' : 'Daftar karyawan belum dapat dimuat.') : ''}
          cobaLagi={() => void (hanyaDw ? dw.refetch() : daftar.refetch())}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : nBaris === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {cepat !== '' ? 'Tidak ada karyawan yang perlu ditindaklanjuti di sini.' : hanyaDw ? 'Tidak ada DW yang cocok. Kosongkan pencarian atau ubah filter divisi.' : 'Tidak ada karyawan yang cocok. Kosongkan pencarian atau ubah filter divisi dan status kerja.'}
          </p>
        </Card>
      ) : (
        <>
          <ul aria-label="Daftar karyawan" className="flex flex-col gap-2 md:hidden">
            {barisTampil.map((k) => (
              <li key={k.user_id}>
                <Link to={`/kelola/karyawan/${k.user_id}`} className={cn(cardVariants(), 'baris-tekan flex flex-col gap-3')}>
                  <span className="flex items-center gap-3">
                    <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold text-ink', tintDivisi(k.divisi?.nama ?? null, k.divisi?.id))}>
                      {inisial(k.nama)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold text-ink">{k.nama}</span>
                      <span className="block truncate text-sm text-slate">{k.jabatan?.nama ?? 'Jabatan belum dipetakan'}</span>
                    </span>
                    <CaretRight size={18} aria-hidden className="shrink-0 text-steel" />
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <ChipDivisi nama={k.divisi?.nama} id={k.divisi?.id} />
                    {k.status_kerja && (
                      <span className="rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-slate">{LABEL_STATUS[k.status_kerja] ?? k.status_kerja}</span>
                    )}
                    <LencanaKontrak sisa={k.kontrak_sisa_hari} />
                  </span>
                  <span className="grid grid-cols-2 gap-2 border-t border-hairline-soft pt-2 text-sm text-ink">
                    <span>
                      <span className="block text-xs text-steel">Masa kerja</span>
                      {masaKerja(k.tanggal_gabung) || 'Belum diisi'}
                    </span>
                    <span>
                      <span className="block text-xs text-steel">Akhir kontrak</span>
                      <PenandaTenggat tgl={k.akhir_kontrak} />
                    </span>
                  </span>
                  <span className="flex items-center justify-between border-t border-hairline-soft pt-2 text-sm text-slate">
                    Kelengkapan data
                    <Kelengkapan k={k} />
                  </span>
                </Link>
              </li>
            ))}
            {dwHalIni.map((p) => (
              <li key={`dw-${p.id}`}>
                <Link to={`/kelola/karyawan/dw/${p.id}`} className={cn(cardVariants(), 'baris-tekan flex flex-col gap-3')}>
                  <span className="flex items-center gap-3">
                    <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold text-ink', tintDivisi(daftarCsv(p.divisi)[0] ?? null))}>
                      {inisial(p.nama)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-base font-semibold text-ink">{p.nama}</span>
                        <Badge variant="info">DW</Badge>
                      </span>
                      <span className="block truncate text-sm text-slate">{kontakDw(p) || 'Nomor HP belum tercatat'}</span>
                      <span className="block truncate text-sm text-slate">{daftarCsv(p.posisi).join(', ') || 'Posisi belum diisi'}</span>
                    </span>
                    <CaretRight size={18} aria-hidden className="shrink-0 text-steel" />
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <ChipDw p={p} />
                    <span className="rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-slate">{p.status === 'AKTIF' ? 'Aktif' : 'Nonaktif'}</span>
                    <LencanaAkunDw p={p} />
                  </span>
                  <span className="grid grid-cols-2 gap-2 border-t border-hairline-soft pt-2 text-sm text-ink">
                    <span>
                      <span className="block text-xs text-steel">Kerja</span>
                      {kerjaBulanIni(p)}
                    </span>
                    <span>
                      <span className="block text-xs text-steel">Terakhir kerja</span>
                      {terakhirKerja(p)}
                    </span>
                  </span>
                  <span className="flex items-center justify-between border-t border-hairline-soft pt-2 text-sm text-slate">
                    Kelengkapan data
                    <KelengkapanDw p={p} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <Table bingkai="hidden md:block">
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Divisi</TableHead>
                <TableHead>Jabatan</TableHead>
                <TableHead>Status kerja</TableHead>
                <TableHead>Masa kerja</TableHead>
                <TableHead>Akhir kontrak</TableHead>
                <TableHead>Kelengkapan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {barisTampil.map((k) => (
                <TableRow key={k.user_id} onClick={() => buka(k)} className="cursor-pointer hover:bg-surface">
                  <TableCell>
                    <Link to={`/kelola/karyawan/${k.user_id}`} className="flex min-h-11 items-center gap-3 font-semibold text-ink">
                      <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-ink', tintDivisi(k.divisi?.nama ?? null, k.divisi?.id))}>
                        {inisial(k.nama)}
                      </span>
                      {k.nama}
                    </Link>
                  </TableCell>
                  <TableCell><ChipDivisi nama={k.divisi?.nama} id={k.divisi?.id} /></TableCell>
                  <TableCell>{k.jabatan?.nama ?? <span className="text-steel">Belum dipetakan</span>}</TableCell>
                  <TableCell>
                    {k.tanggal_keluar ? (
                      <span className="rounded-md bg-coral-light px-2.5 py-1 text-xs font-medium text-coral-dark">Keluar</span>
                    ) : k.status_kerja ? (
                      <span className="flex flex-col items-start gap-1">
                        <span className="rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-slate">{LABEL_STATUS[k.status_kerja] ?? k.status_kerja}</span>
                        <LencanaKontrak sisa={k.kontrak_sisa_hari} />
                      </span>
                    ) : (
                      <span className="text-steel">Belum diisi</span>
                    )}
                  </TableCell>
                  <TableCell>{masaKerja(k.tanggal_gabung) || <span className="text-steel">Belum diisi</span>}</TableCell>
                  <TableCell><PenandaTenggat tgl={k.akhir_kontrak} /></TableCell>
                  <TableCell><Kelengkapan k={k} /></TableCell>
                </TableRow>
              ))}
              {dwHalIni.map((p) => (
                <TableRow key={`dw-${p.id}`} onClick={() => navigasi(`/kelola/karyawan/dw/${p.id}`)} className="cursor-pointer hover:bg-surface">
                  <TableCell>
                    <Link to={`/kelola/karyawan/dw/${p.id}`} className="flex min-h-11 items-center gap-3 font-semibold text-ink">
                      <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-ink', tintDivisi(daftarCsv(p.divisi)[0] ?? null))}>
                        {inisial(p.nama)}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="flex items-center gap-2">{p.nama}<Badge variant="info">DW</Badge></span>
                        <span className="text-sm font-normal text-slate">{kontakDw(p) || 'Nomor HP belum tercatat'}</span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell><ChipDw p={p} /></TableCell>
                  <TableCell>{daftarCsv(p.posisi).join(', ') || <span className="text-steel">Belum diisi</span>}</TableCell>
                  <TableCell>
                    <span className="flex flex-col items-start gap-1">
                      <span className="rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-slate">{p.status === 'AKTIF' ? 'Aktif' : 'Nonaktif'}</span>
                      <LencanaAkunDw p={p} />
                    </span>
                  </TableCell>
                  <TableCell>{kerjaBulanIni(p)}</TableCell>
                  <TableCell>{terakhirKerja(p)}</TableCell>
                  <TableCell><KelengkapanDw p={p} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Paginasi {...hal} total={nBaris} satuan={barisDw.length === 0 ? 'karyawan' : baris.length === 0 ? 'DW' : 'karyawan dan DW'} />
          <p className="text-sm text-steel">Pilih nama untuk membuka profil.</p>
        </>
      )}

      {dwData && (
        <FormDw
          terbuka={tambahDw}
          tutup={() => setTambahDw(false)}
          setting={dwData.setting}
          selesai={(id) => {
            setTambahDw(false);
            void dw.refetch();
            navigasi(`/kelola/karyawan/dw/${id}`);
          }}
        />
      )}
    </div>
  );
}
