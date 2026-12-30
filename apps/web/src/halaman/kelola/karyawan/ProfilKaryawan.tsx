import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft, CalendarBlank, CaretRight, PencilSimple, WarningCircle,
} from '@phosphor-icons/react';
import {
  pesanError, type Divisi, type JabatanResponse, type Karyawan, type KaryawanDetail,
  type Kontrak, type KontrakMeta, type Pelanggaran, type PunchesResponse, type RosterBulan, type SaldoRow, type Shift
} from '@laksamana/api';
import { useSaklarNominal } from '../../../komponen/SaklarNominal';
import { NilaiTersamar } from '../../../komponen/NilaiTersamar';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../../lib/api';
import { muatStruktur, type StrukturKaryawan } from '../../../lib/payroll-api';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { SeksiWajah } from '../../../komponen/SeksiWajah';
import { bolehPayroll } from '../PenjagaPayroll';
import { inisial, tintDivisi } from '../organisasi/warna';
import { KUNCI_KARYAWAN, hariIniWib, kelengkapan, labelJenisDivisi, labelStatusKerja, sisaHari, teksSisa, type TabProfil } from './kontrak';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { KartuPin } from './KartuPin';
import { TombolHapusKaryawan } from './HapusKaryawan';
import { ProsesKeluar, TombolBatalKeluar } from './ProsesKeluar';
import { KUNCI_KONTRAK, TabKontrak, type AwalanKeluar } from './TabKontrak';
import { TabDokumen } from './TabDokumen';
import {
  KOLOM_TAMBAHAN, OPSI_AGAMA, OPSI_GOLONGAN_DARAH, OPSI_STATUS_NIKAH, dukungProfilTambahan, labelOpsi, nilaiAwalTambahan,
} from './profil-tambahan';
import { kelasJalurHalaman, kelasTabHalaman } from '@/komponen/ui/tabs';
import { cn } from '@/lib/utils';

type TabProfilLokal = TabProfil;
type FormProfil = Record<string, string>;
type FormBagian = 'pekerjaan' | 'pribadi';
const TAB_AWAL: Array<{ id: TabProfil; label: string }> = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'pekerjaan', label: 'Pekerjaan' },
];
// Kontrak and Dokumen are HR only: the API answers 403 to everyone else.
const TAB_HR: Array<{ id: TabProfil; label: string }> = [
  { id: 'kontrak', label: 'Kontrak' },
  { id: 'dokumen', label: 'Dokumen' },
];
const TAB_AKHIR: Array<{ id: TabProfil; label: string }> = [
  { id: 'pribadi', label: 'Data pribadi' },
  { id: 'riwayat', label: 'Riwayat' },
];
const TAB_GAJI = { id: 'gaji', label: 'Gaji' } as const;

function tanggalISO(tgl: Date): string {
  return `${tgl.getFullYear()}-${String(tgl.getMonth() + 1).padStart(2, '0')}-${String(tgl.getDate()).padStart(2, '0')}`;
}

function tambahHari(iso: string, jumlah: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + jumlah);
  return tanggalISO(d);
}

function nilaiAwal(d: KaryawanDetail, bagian: FormBagian): FormProfil {
  if (bagian === 'pekerjaan') return {
    divisi_id: d.divisi ? String(d.divisi.id) : '',
    jabatan_id: d.jabatan ? String(d.jabatan.id) : '',
    atasan_user_id: d.atasan_user_id ?? '',
    status_kerja: d.status_kerja ?? '',
    tanggal_gabung: d.tanggal_gabung ?? '',
    akhir_percobaan: d.akhir_percobaan ?? '',
    akhir_kontrak: d.akhir_kontrak ?? '',
    shift_bawaan: d.shift_bawaan ?? '',
  };
  return {
    nik: d.nik ?? '', jenis_kelamin: d.jenis_kelamin ?? '', tanggal_lahir: d.tanggal_lahir ?? '',
    alamat: d.alamat ?? '', kontak_darurat_nama: d.kontak_darurat_nama ?? '',
    kontak_darurat_hp: d.kontak_darurat_hp ?? '', no_hp: d.no_hp ?? '', email: d.email ?? '',
    ...(dukungProfilTambahan(d) ? nilaiAwalTambahan(d) : {}),
  };
}

function InfoBaris({ label, nilai }: { label: string; nilai: React.ReactNode }) {
  if (nilai == null || nilai === '') return null;
  return <div className="grid grid-cols-[minmax(7rem,0.7fr)_minmax(0,1.3fr)] gap-3 border-b border-hairline-soft py-2 last:border-0">
    <dt className="text-sm text-steel">{label}</dt>
    <dd className="break-words text-sm font-medium text-ink">{nilai}</dd>
  </div>;
}

function Kartu({ judul, children, className = '' }: { judul: string; children: React.ReactNode; className?: string }) {
  return <section aria-label={judul} className={`rounded-xl border border-hairline bg-white p-4 shadow-sm ${className}`}>
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-ink text-lg font-bold lg:text-xl">{judul}</h2>
      <CalendarBlank aria-hidden="true" className="size-5 text-steel" />
    </div>
    {children}
  </section>;
}

function KartuAsinkron<T>({
  judul, query, kosong, children,
}: {
  judul: string;
  query: ReturnType<typeof useQueryAman<T>>;
  kosong: boolean;
  children: (data: T) => React.ReactNode;
}) {
  return <Kartu judul={judul}>
    {query.isPending || query.isError ? <StatusAsync
      status={query.isPending ? 'memuat' : 'gagal'}
      kosong={false}
      salah={query.error ? pesanError((query.error as { code?: string }).code ?? '', `Gagal memuat ${judul.toLowerCase()}.`) : ''}
      cobaLagi={() => void query.refetch()}
      offline={!navigator.onLine}
    >{() => null}</StatusAsync> : kosong ? <p className="text-sm text-steel">Belum ada data.</p> : children(query.data as T)}
  </Kartu>;
}

function LabelKolom(kolom: string): string {
  const label: Record<string, string> = {
    divisi: 'Divisi', jabatan: 'Jabatan', atasan: 'Atasan', status_kerja: 'Status kerja',
    tanggal_gabung: 'Tanggal gabung', akhir_percobaan: 'Akhir percobaan',
    akhir_kontrak: 'Akhir kontrak', shift_bawaan: 'Shift bawaan',
  };
  return label[kolom] ?? kolom;
}

export function ProfilKaryawan() {
  const { userId = '' } = useParams();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as TabProfilLokal | null;
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  // Tab Gaji memakai gerbang payroll (lingkup 'semua'), bukan bolehTulis
  // daftar: kepala divisi tidak pernah melihat nominal.
  const bolehGaji = bolehPayroll(today.data);
  const TABS = [...TAB_AWAL, ...(bolehTulis ? TAB_HR : []), ...TAB_AKHIR, ...(bolehGaji ? [TAB_GAJI] : [])];
  const tab: TabProfil = TABS.some((item) => item.id === tabParam) ? tabParam! : 'ringkasan';
  const [editor, setEditor] = useState<FormBagian | null>(null);
  const [form, setForm] = useState<FormProfil>({});
  const [awal, setAwal] = useState<FormProfil>({});
  const [berlakuDari, setBerlakuDari] = useState(hariIniWib());
  const [catatan, setCatatan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [pesan, setPesan] = useState('');
  const [keluarBuka, setKeluarBuka] = useState(false);
  const [awalanKeluar, setAwalanKeluar] = useState<AwalanKeluar | undefined>(undefined);
  const [salahKode, setSalahKode] = useState('');
  const karyawan = useQueryAman(
    KUNCI_KARYAWAN.detail(userId),
    () => klien.get<KaryawanDetail>(`/hris/kelola/karyawan/${userId}`),
    { enabled: userId !== '' },
  );
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'), { enabled: bolehTulis });
  const jabatan = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'), { enabled: bolehTulis });
  const shift = useQueryAman(['kelola-shift'], () => klien.get<Shift[]>('/hris/kelola/shift'), { enabled: bolehTulis });
  const atasan = useQueryAman(['profil-karyawan-aktif'], () => klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'),
    { enabled: bolehTulis && editor === 'pekerjaan' });
  // Once contract rows exist the API owns status_kerja / akhir_*: read-only here.
  const kontrakQ = useQueryAman(
    KUNCI_KONTRAK(userId),
    () => klien.halaman<Kontrak[], KontrakMeta>(`/hris/kelola/karyawan/${userId}/kontrak`),
    { enabled: userId !== '' && bolehTulis && (tab === 'pekerjaan' || editor === 'pekerjaan') },
  );
  const dikelolaKontrak = Array.isArray(kontrakQ.data?.data) && kontrakQ.data.data.some((k) => k.sumber === 'kontrak');
  const d = karyawan.data;
  const bulan = hariIniWib().slice(0, 7);
  const dariBulan = `${bulan}-01`;
  const sampai = hariIniWib();
  const punches = useQueryAman(['profil-punches', userId, dariBulan, sampai], () =>
    klien.get<PunchesResponse>(`/hris/punches?user=${encodeURIComponent(userId)}&from=${dariBulan}&to=${sampai}`),
    { enabled: userId !== '' && tab === 'ringkasan' },
  );
  const saldo = useQueryAman(
    ['profil-saldo', userId],
    () => klien.get<SaldoRow[]>(`/hris/balances?user=${encodeURIComponent(userId)}`),
    { enabled: userId !== '' && tab === 'ringkasan' },
  );
  const pelanggaran = useQueryAman(
    ['profil-pelanggaran', userId],
    () => klien.get<Pelanggaran[]>(`/hris/pelanggaran?user=${encodeURIComponent(userId)}`),
    { enabled: userId !== '' && tab === 'ringkasan' },
  );
  // Tab Gaji read-only: ringkasan struktur + bank/NPWP/PTKP, tanpa edit.
  const gajiQ = useQueryAman(
    ['profil-gaji', userId],
    () => muatStruktur(userId),
    { enabled: userId !== '' && tab === 'gaji' && bolehGaji },
  );
  const kodeDivisi = d?.divisi?.kode ?? '';
  const hariMinggu = useMemo(() => Array.from({ length: 7 }, (_, i) => tambahHari(sampai, i)), [sampai]);
  const bulanRoster = [...new Set(hariMinggu.map((tgl) => tgl.slice(0, 7)))];
  const rosterQueries = [
    useQueryAman(
      ['profil-roster', kodeDivisi, bulanRoster[0] ?? ''],
      () => klien.get<RosterBulan>(
        `/hris/roster?bulan=${bulanRoster[0] ?? ''}&divisi=${encodeURIComponent(kodeDivisi)}`,
      ),
      { enabled: Boolean(kodeDivisi) && tab === 'ringkasan' },
    ),
    useQueryAman(
      ['profil-roster', kodeDivisi, bulanRoster[1] ?? ''],
      () => klien.get<RosterBulan>(
        `/hris/roster?bulan=${bulanRoster[1] ?? ''}&divisi=${encodeURIComponent(kodeDivisi)}`,
      ),
      { enabled: Boolean(kodeDivisi && bulanRoster[1]) && tab === 'ringkasan' },
    ),
  ];
  const kotor = JSON.stringify(form) !== JSON.stringify(awal) || berlakuDari !== (editor === 'pekerjaan' ?
    hariIniWib() : berlakuDari) || catatan !== '';
  const tutupEditor = () => {
    setEditor(null); setSalah(''); setSalahKode(''); setForm({}); setAwal({});
    setCatatan(''); setBerlakuDari(hariIniWib());
  };
  const penjaga = useTanyaBuang(editor !== null, kotor, sibuk, tutupEditor);

  const bukaEditor = (bagian: FormBagian, fokus = '') => {
    if (!d || !bolehTulis) return;
    const initial = nilaiAwal(d, bagian);
    setAwal(initial);
    setForm(initial);
    setEditor(bagian);
    setBerlakuDari(hariIniWib());
    setCatatan('');
    setSalah('');
    setSalahKode('');
    if (fokus) window.setTimeout(() => document.getElementById(`profil-${fokus}`)?.focus(), 60);
  };

  const simpan = async () => {
    if (!d || !editor) return;
    if (editor === 'pekerjaan' && berlakuDari === '') { setSalah('Isi tanggal berlaku.'); return; }
    setSibuk(true);
    setSalah('');
    setPesan('');
    const pekerjaan = ['divisi_id', 'jabatan_id', 'atasan_user_id', 'status_kerja', 'tanggal_gabung',
      'akhir_percobaan', 'akhir_kontrak', 'shift_bawaan'];
    const personal: string[] = ['nik', 'jenis_kelamin', 'tanggal_lahir', 'alamat', 'kontak_darurat_nama', 'kontak_darurat_hp', 'no_hp', 'email',
      ...(dukungProfilTambahan(d) ? KOLOM_TAMBAHAN : [])];
    const keys = editor === 'pekerjaan' ? pekerjaan : personal;
    const body: Record<string, string | number> = { berubah: d.berubah };
    // With contract rows the server rejects changes to these three; leave them out.
    const dikelola = editor === 'pekerjaan' && dikelolaKontrak
      ? ['status_kerja', 'akhir_percobaan', 'akhir_kontrak'] : [];
    keys.filter((key) => !dikelola.includes(key)).forEach((key) => { body[key] = form[key] ?? ''; });
    if (editor === 'pekerjaan') {
      body.berlaku_dari = berlakuDari;
      if (catatan.trim()) body.catatan = catatan.trim();
    }
    try {
      const hasil = await klien.patch<KaryawanDetail & { tim_berubah?: { dari: string; ke: string } }>(
        `/hris/kelola/karyawan/${userId}`, body);
      // The server moves an applied Tim along with a new Divisi/Jabatan; say so.
      const tim = hasil?.tim_berubah;
      setPesan(tim ? `Perubahan disimpan. Tim ikut berubah: ${tim.dari} → ${tim.ke}.` : 'Perubahan disimpan.');
      tutupEditor();
      void karyawan.refetch();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.code === 'conflict')) {
        if (e.code === 'conflict') {
          setSalah(`${e.message} Muat ulang lalu coba lagi.`);
          void karyawan.refetch();
        } else setSalah(pesanError(e.code, e.message));
      } else {
        setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan perubahan.');
        setSalahKode(e instanceof ApiError ? e.code : '');
      }
    } finally { setSibuk(false); }
  };

  const pindahTab = (id: TabProfil) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', id);
    setSearchParams(next, { replace: true });
  };

  if (karyawan.isPending || karyawan.isError || !d) return <StatusAsync
    status={karyawan.isPending ? 'memuat' : 'gagal'} kosong={false}
    salah={karyawan.error ? pesanError((karyawan.error as { code?: string }).code ?? '', 'Profil belum dapat dimuat.') : ''}
    cobaLagi={() => void karyawan.refetch()} offline={!navigator.onLine}
  >{() => null}</StatusAsync>;

  const kelengkapanData = kelengkapan(d);
  const tenggat = d.status_kerja === 'KONTRAK' ? d.akhir_kontrak : d.status_kerja === 'PROBATION' ? d.akhir_percobaan : null;
  const tenggatHari = sisaHari(tenggat);
  const perluBanner = tenggatHari !== null && tenggatHari <= (d.status_kerja === 'PROBATION' ? 14 : 30);
  const riwayatTerbaru = [...d.riwayat].sort((a, b) => b.berlaku_dari.localeCompare(a.berlaku_dari));

  return <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6">
    <nav aria-label="Jejak navigasi" className="text-sm text-steel">
      <Link to="/kelola/karyawan" className="underline-offset-2 hover:underline">Kelola</Link>
      <span className="mx-2">/</span>
      <Link to="/kelola/karyawan" className="font-medium text-ink">Karyawan</Link>
    </nav>
    <Link to="/kelola/karyawan" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-ink hover:underline">
      <ArrowLeft aria-hidden="true" />Kembali ke karyawan</Link>
    <header className="flex flex-wrap items-center gap-4">
      <div
        aria-hidden="true"
        className={`flex size-16 items-center justify-center rounded-full text-xl font-semibold text-ink ${
          tintDivisi(d.divisi?.nama ?? null, d.divisi?.id)
        }`}
      >
        {inisial(d.nama)}
      </div>
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="judul-halaman text-ink">{d.nama}</h1>
          <span className="rounded-md bg-yellow-light px-3 py-1 text-xs font-semibold text-ink">{labelStatusKerja(d.status_kerja)}</span>
          {d.tanggal_keluar &&
            <span className="rounded-md bg-coral-light px-3 py-1 text-xs font-semibold text-ink">Keluar</span>}</div>
        <p className="text-sm text-steel">{d.jabatan?.nama ?? (
          d.jabatan_impor ? `Impor: ${d.jabatan_impor} (perlu dipetakan)` : 'Jabatan belum dipetakan'
        )} · {d.divisi?.nama ?? (d.divisi_impor ? `Impor:
  ${d.divisi_impor} (perlu dipetakan)` : 'Divisi belum dipetakan')}</p>
      </div>
      {bolehTulis && <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => bukaEditor(tab === 'pribadi' ? 'pribadi' : 'pekerjaan')}>
          <PencilSimple aria-hidden="true" />Ubah</Button>{d.tanggal_keluar ? <TombolBatalKeluar karyawan={d} tersimpan={() =>
            void karyawan.refetch()} /> : <Button variant="outline" onClick={() => { setAwalanKeluar(undefined); setKeluarBuka(true); }}>Proses keluar</Button>}
        <TombolHapusKaryawan karyawan={d} /></div>}
    </header>
    {pesan && <p role="status" className="text-sm font-medium text-moss-dark">{pesan}</p>}
    <div className="max-w-full overflow-x-auto pb-1"><div role="tablist" aria-label="Bagian profil" className={kelasJalurHalaman}>
      {TABS.map((item) => <button
        key={item.id}
        type="button"
        role="tab"
        id={`tab-${item.id}`}
        aria-selected={tab === item.id}
        aria-controls={`panel-${item.id}`}
        onClick={() => pindahTab(item.id)}
        onKeyDown={(e) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
          e.preventDefault();
          const index = TABS.findIndex((t) => t.id === tab);
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (index + (e.key === 'ArrowRight' ?
            1 : -1) + TABS.length) % TABS.length;
          pindahTab(TABS[next]!.id);
          document.getElementById(`tab-${TABS[next]!.id}`)?.focus();
        }} className={cn(kelasTabHalaman(tab === item.id), 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep')}>{item.label}</button>)}
    </div></div>

    <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-4">
      {tab === 'ringkasan' && <>
        {perluBanner && <div
          className="flex flex-wrap items-center gap-3 rounded-xl border border-yellow-deep bg-surface-yellow px-4 py-3 text-sm text-ink"
        >
          <WarningCircle aria-hidden="true" className="size-5 text-yellow-deep" />
          <strong>{d.status_kerja === 'PROBATION' ? 'Masa percobaan' : 'Kontrak'} {teksSisa(tenggatHari!)}{tenggat ?
            ` · berakhir ${tenggat}` : ''}</strong>
          <button
            type="button"
            onClick={() => pindahTab('pekerjaan')}
            className={`${buttonVariants({ variant: 'outline', size: 'sm' })} ml-auto`}
          >
            Lihat pekerjaan <CaretRight aria-hidden="true" />
          </button>
        </div>}
        <div className="grid gap-3 lg:grid-cols-[1.15fr_0.85fr]">
          <KartuAsinkron judul="Kehadiran bulan ini" query={punches} kosong={false}>{(res) => {
            const items = res.ketukan ?? [];
            const masuk = items.filter((p) => p.arah === 'MASUK' && p.status === 'VALID');
            const hadir = new Set(masuk.map((p) => p.tanggal_kerja)).size;
            const telat = new Set(masuk.filter((p) => (p.telat_menit ?? 0) > 0).map((p) => p.tanggal_kerja)).size;
            const cepat = new Set(items.filter((p) => p.arah === 'PULANG' && p.pulang_awal).map((p) => p.tanggal_kerja)).size;
            const tunggu = new Set(items.filter((p) => p.status === 'MENUNGGU').map((p) => p.tanggal_kerja)).size;
            return <>
              <p className="mb-3 text-sm text-steel">{new Intl.DateTimeFormat('id-ID', {
                month: 'long',
                year: 'numeric'
              }).format(new Date(`${sampai}T12:00:00`))}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['Hadir', hadir], ['Telat',
                telat], ['Pulang cepat', cepat], ['Menunggu HR', tunggu]].map(([label, jumlah]) =>
                  <div key={label} className="rounded-lg bg-surface px-2 py-3 text-center">
                    <strong className="block text-2xl text-ink">{jumlah}</strong>
                    <span className="text-xs text-steel">{label}</span>
                  </div>)}</div>
            </>;
          }}</KartuAsinkron>
          <KartuAsinkron judul="Cuti & PH" query={saldo} kosong={(saldo.data ?? []).length === 0}>{(rows) => {
            const row = rows.find((r) => r.user_id === userId);
            return row ? <div className="divide-y divide-hairline-soft text-sm">
              <p className="flex justify-between py-2">
                <span>Cuti tahunan</span>
                <strong>{row.CUTI.saldo} hari</strong>
              </p>
              <p className="flex justify-between py-2">
                <span>Libur pengganti (PH)</span>
                <strong>{row.PH.saldo} hari</strong>
              </p>
              <div className="pt-2 text-xs text-steel">{row.PH.hangus_dekat.length ? row.PH.hangus_dekat.map((h) =>
                <p key={h.id}>{h.sisa} hari PH hangus {labelTanggalPanjang(h.kedaluwarsa ?? h.tanggal)}</p>) : 'Tidak ada PH yang segera hangus.'}</div>
            </div> : <p className="text-sm text-steel">Saldo belum tersedia.</p>;
          }}</KartuAsinkron>
        </div>
        <Kartu judul="Jadwal minggu ini">
          <p className="mb-3 text-sm text-steel">{hariMinggu[0]} – {hariMinggu[6]}</p>{d.divisi?.jenis !== 'shift' ?
            <p className="text-sm text-steel">{d.shift_bawaan ? `Shift bawaan ${d.shift_bawaan}` : 'Jadwal kantor'}</p> :
            rosterQueries.some((q, i) => (i === 0 || Boolean(bulanRoster[1])) && q.isPending) ?
              <p className="text-sm text-steel">Memuat jadwal…</p> :
              rosterQueries.some((q, i) => (i === 0 || Boolean(bulanRoster[1])) && q.isError) ?
                <div role="alert" className="flex items-center justify-between text-sm text-coral-dark">
                  <span>Jadwal belum dapat dimuat.</span>
                  <Button variant="outline" onClick={() => rosterQueries.forEach((q) => void q.refetch())}>Coba lagi</Button>
                </div> : <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">{hariMinggu.map((tgl) => {
                  const dataBulan = rosterQueries.find((q) => q.data?.bulan === tgl.slice(0, 7))?.data;
                  const sel = dataBulan?.sel.find((s) => s.u === userId && s.d === tgl);
                  const definisiShift = dataBulan?.shift.find((item) => item.kode === sel?.t);
                  const label = !sel ? 'Belum diatur' : sel.t === 'OFF' || definisiShift?.libur ? 'OFF' : definisiShift?.nama ?? sel.t;
                  return <div key={tgl} className="rounded-lg bg-surface px-2 py-2 text-center">
                    <span className="block text-xs text-steel">{new Intl.DateTimeFormat('id-ID',
                      { weekday: 'short' }).format(new Date(`${tgl}T12:00:00`))} {tgl.slice(8)}</span>
                    <strong className="mt-1 block text-xs text-ink">{label}</strong>
                  </div>;
                })}</div>}</Kartu>
        <div className="grid gap-3 lg:grid-cols-2">
          <KartuAsinkron judul="Pelanggaran & SP aktif" query={pelanggaran} kosong={false}>{(rows) => {
            const aktif = rows.filter((p) => p.user_id === userId && p.status === 'AKTIF');
            return aktif.length ? <ul className="divide-y divide-hairline-soft">{aktif.map((p) =>
              <li key={p.id} className="py-2 text-sm">
                <strong>{p.jenis} · SP {p.sp_ke}</strong>
                <span className="block text-xs text-steel">{labelTanggalPanjang(p.tanggal)} · {p.keterangan}</span>
              </li>)}</ul> : <p className="text-sm text-steel">Tidak ada pelanggaran atau SP aktif.</p>;
          }}</KartuAsinkron>
          <Kartu judul="Perlu dilengkapi">{(bolehTulis ? kelengkapanData.kurang : kelengkapanData.kurang.filter((item) =>
            item.tab === 'pekerjaan')).length ? <ul className="divide-y divide-hairline-soft">{(bolehTulis ?
              kelengkapanData.kurang : kelengkapanData.kurang.filter((item) => item.tab === 'pekerjaan')).map((item) =>
                <li key={item.kunci} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
                  <span>{item.label}</span>
                  <button type="button" onClick={() => {
                    pindahTab(item.tab); bukaEditor(item.tab,
                      item.kunci === 'kontak_darurat' ? 'kontak_darurat_nama' : item.kunci);
                  }}
                    className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
                  >
                    Lengkapi <CaretRight aria-hidden="true" />
                  </button>
                </li>)}</ul> : <p className="text-sm text-steel">Data karyawan sudah lengkap.</p>}</Kartu>
        </div>
        {bolehTulis && <SeksiWajah userId={d.user_id} nama={d.nama} />}
        <KartuPin key={d.user_id} userId={d.user_id} nama={d.nama} />
      </>}

      {tab === 'pekerjaan' && <>
        <section aria-label="Pekerjaan" className="rounded-xl border border-hairline bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-ink text-lg font-bold lg:text-xl">Pekerjaan</h2>
          <dl>
            <InfoBaris label="Divisi" nilai={d.divisi?.nama ?? ''} />
            {d.divisi_impor && !d.divisi && <InfoBaris label="Divisi" nilai={`Impor:
  ${d.divisi_impor} (perlu dipetakan)`} />}
            <InfoBaris label="Pola kerja" nilai={labelJenisDivisi(d.divisi?.jenis)} />
            <InfoBaris label="Jabatan" nilai={d.jabatan ? `${d.jabatan.nama}${d.jabatan.level ?
              ` · ${d.jabatan.level}` : ''}` : ''} />
            {d.jabatan_impor && !d.jabatan && <InfoBaris
              label="Jabatan"
              nilai={`Impor: ${d.jabatan_impor} (perlu dipetakan)`}
            />}
            <InfoBaris label="Atasan" nilai={d.atasan ? `${d.atasan.nama}${d.atasan.otomatis ?
              ' · otomatis dari kepala divisi' : ''}` : 'Otomatis dari kepala divisi'} />
            <InfoBaris label="Status kerja" nilai={labelStatusKerja(d.status_kerja)} />
            <InfoBaris label="Tanggal gabung" nilai={d.tanggal_gabung ? labelTanggalPanjang(d.tanggal_gabung) : d.tanggal_gabung} />
            <InfoBaris label="Akhir percobaan" nilai={d.akhir_percobaan ? labelTanggalPanjang(d.akhir_percobaan) : d.akhir_percobaan} />
            <InfoBaris label="Akhir kontrak" nilai={d.akhir_kontrak ? labelTanggalPanjang(d.akhir_kontrak) : d.akhir_kontrak} />
            {d.divisi?.jenis === 'kantor' && <InfoBaris label="Shift bawaan" nilai={d.shift_bawaan || 'Jadwal kantor'} />}
          </dl>
          {bolehTulis && dikelolaKontrak && <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-steel">
            Status kerja dan tanggal akhir diatur dari data kontrak.
            <button
              type="button"
              onClick={() => pindahTab('kontrak')}
              className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-2 flex w-fit`}
            >Ubah di tab Kontrak</button>
          </p>}
        </section>
        <RiwayatDaftar item={riwayatTerbaru.slice(0, 2)} judul="Riwayat terakhir" />
      </>}

      {tab === 'kontrak' && bolehTulis && <TabKontrak
        userId={userId}
        nama={d.nama}
        statusKerja={d.status_kerja}
        mulaiKeluar={(awalan) => { setAwalanKeluar(awalan); setKeluarBuka(true); }}
      />}

      {tab === 'dokumen' && bolehTulis && <TabDokumen userId={userId} nama={d.nama} />}

      {tab === 'pribadi' && (bolehTulis ? <section
        aria-label="Data pribadi"
        className="rounded-xl border border-hairline bg-white p-4 shadow-sm"
      >
        <h2 className="mb-2 text-ink text-lg font-bold lg:text-xl">Data pribadi</h2>
        <dl>
          <InfoBaris label="NIK" nilai={d.nik} />
          <InfoBaris label="Jenis kelamin" nilai={d.jenis_kelamin === 'L' ? 'Laki-laki' : d.jenis_kelamin === 'P' ? 'Perempuan' : ''} />
          <InfoBaris label="Tanggal lahir" nilai={d.tanggal_lahir ? labelTanggalPanjang(d.tanggal_lahir) : d.tanggal_lahir} />
          <InfoBaris label="Tempat lahir" nilai={d.tempat_lahir} />
          <InfoBaris label="Agama" nilai={labelOpsi(OPSI_AGAMA, d.agama)} />
          <InfoBaris label="Status nikah" nilai={labelOpsi(OPSI_STATUS_NIKAH, d.status_nikah)} />
          <InfoBaris label="Golongan darah" nilai={labelOpsi(OPSI_GOLONGAN_DARAH, d.golongan_darah)} />
          <InfoBaris label="Alamat" nilai={d.alamat} />
          <InfoBaris label="Alamat KTP" nilai={d.alamat_ktp} />
          <InfoBaris label="BPJS Ketenagakerjaan" nilai={d.bpjs_tk} />
          <InfoBaris label="BPJS Kesehatan" nilai={d.bpjs_kes} />
          <InfoBaris label="Kontak darurat" nilai={[d.kontak_darurat_nama, d.kontak_darurat_hp].filter(Boolean).join(' · ')} />
          <InfoBaris label="Nomor HP" nilai={d.no_hp} />
          <InfoBaris label="Email" nilai={d.email} />
        </dl>
      </section> : <p className="rounded-xl border border-hairline bg-white p-4 text-sm text-steel">
        Data pribadi hanya tersedia untuk Pengelola.
      </p>)}

      {tab === 'riwayat' && <RiwayatDaftar item={riwayatTerbaru} judul="Riwayat perubahan" />}

      {tab === 'gaji' && (bolehGaji ? <TabGaji
        userId={userId}
        nama={d.nama}
        statusKerja={d.status_kerja ?? ''}
        menunggu={gajiQ.isPending}
        gagal={gajiQ.isError}
        cobaLagi={() => void gajiQ.refetch()}
        data={gajiQ.data ?? null}
      /> : <p className="rounded-xl border border-hairline bg-white p-4 text-sm text-steel">
        Tab gaji hanya tersedia untuk Pengelola.
      </p>)}
    </section>

    <LembarBawah pusat ukuran="lebar" terbuka={editor !== null} tutup={penjaga.mintaTutup} sibuk={sibuk} kaki={editor && !penjaga.tanya ? <>
      <Button variant="outline" onClick={penjaga.mintaTutup} disabled={sibuk}>Batal</Button>
      <Button onClick={() => void simpan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan perubahan'}</Button>
    </> : undefined} judul={editor === 'pribadi' ?
      'Ubah data pribadi' : 'Ubah pekerjaan'}>
      {editor && <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {editor === 'pekerjaan' ? <>
            <Label>Divisi<NativeSelect id="profil-divisi_id" value={form.divisi_id ?? ''} onChange={(e) => setForm({
              ...form,
              divisi_id: e.target.value
            })}>
              <option value="">Belum dipetakan</option>{(divisi.data ?? []).map((v) =>
                <option key={v.id} value={v.id}>{v.nama}</option>)}</NativeSelect>
            </Label>
            <Label>Jabatan<NativeSelect id="profil-jabatan_id" value={form.jabatan_id ?? ''} onChange={(e) => setForm({
              ...form,
              jabatan_id: e.target.value
            })}>
              <option value="">Belum dipetakan</option>{(jabatan.data?.jabatan ?? []).filter((v) =>
                v.aktif).map((v) => <option key={v.id} value={v.id}>{v.nama}{v.level ? ` · ${v.level}` : ''}</option>)}</NativeSelect>
            </Label>
            <Label>Atasan<NativeSelect id="profil-atasan_user_id" value={form.atasan_user_id ?? ''} onChange={(e) => setForm({
              ...form,
              atasan_user_id: e.target.value
            })}>
              <option value="">Otomatis dari kepala divisi</option>{(atasan.data ?? []).filter((k) =>
                k.user_id !== userId).map((k) => <option key={k.user_id} value={k.user_id}>{k.nama}</option>)}</NativeSelect>
            </Label>
            {dikelolaKontrak && <div className="flex flex-col gap-1 rounded-xl bg-surface px-3 py-3 text-sm text-ink sm:col-span-2">
              <p><strong>{labelStatusKerja(d.status_kerja) || 'Status kerja belum diisi'}</strong>
                {d.akhir_kontrak ? ` · berakhir ${labelTanggalPanjang(d.akhir_kontrak)}` : ''}
                {!d.akhir_kontrak && d.akhir_percobaan ? ` · percobaan sampai ${labelTanggalPanjang(d.akhir_percobaan)}` : ''}</p>
              <p className="text-steel">Status kerja dan tanggal akhir diatur dari data kontrak.</p>
              <button
                type="button"
                onClick={() => { tutupEditor(); pindahTab('kontrak'); }}
                className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`}
              >Ubah di tab Kontrak</button>
            </div>}
            {!dikelolaKontrak && <Label>Status kerja<NativeSelect id="profil-status_kerja" value={form.status_kerja ?? ''} onChange={(e) => setForm({
              ...form,
              status_kerja: e.target.value
            })}>
              <option value="PROBATION">Probation</option>
              <option value="KONTRAK">Kontrak</option>
              <option value="TETAP">Tetap</option>
              <option value="MAGANG">Magang</option>
            </NativeSelect>
            </Label>}
            <Label>Tanggal gabung<Input id="profil-tanggal_gabung" type="date" value={form.tanggal_gabung ?? ''} onChange={(e) =>
              setForm({
                ...form,
                tanggal_gabung: e.target.value
              })} />
            </Label>
            {!dikelolaKontrak && form.status_kerja === 'PROBATION' && <Label>Akhir percobaan<Input
              id="profil-akhir_percobaan"
              type="date"
              value={form.akhir_percobaan ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  akhir_percobaan: e.target.value
                })} />
            </Label>}
            {!dikelolaKontrak && form.status_kerja === 'KONTRAK' && <Label>Akhir kontrak<Input
              id="profil-akhir_kontrak"
              type="date"
              value={form.akhir_kontrak ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  akhir_kontrak: e.target.value
                })} />
            </Label>}
            {(divisi.data ?? []).find((v) => String(v.id) === form.divisi_id)?.jenis === 'kantor' &&
              <Label>Shift bawaan<NativeSelect id="profil-shift_bawaan" value={form.shift_bawaan ?? ''} onChange={(e) =>
                setForm({
                  ...form,
                  shift_bawaan: e.target.value
                })}>
                <option value="">Jadwal kantor</option>{(shift.data ?? []).filter((v) =>
                  v.aktif && !v.libur).map((v) => <option key={v.kode} value={v.kode}>{v.nama}</option>)}</NativeSelect>
              </Label>}
          </> : <>
            <Label>NIK<Input id="profil-nik" value={form.nik ?? ''} onChange={(e) => setForm({ ...form, nik: e.target.value })} />
            </Label>
            <Label>Jenis kelamin<NativeSelect id="profil-jenis_kelamin" value={form.jenis_kelamin ?? ''} onChange={(e) =>
              setForm({
                ...form,
                jenis_kelamin: e.target.value
              })}>
              <option value="">Pilih</option>
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </NativeSelect>
            </Label>
            <Label>Tanggal lahir<Input id="profil-tanggal_lahir" type="date" value={form.tanggal_lahir ?? ''} onChange={(e) =>
              setForm({
                ...form,
                tanggal_lahir: e.target.value
              })} />
            </Label>
            <Label>HP<Input id="profil-no_hp" type="tel" value={form.no_hp ?? ''} onChange={(e) => setForm({
              ...form,
              no_hp: e.target.value
            })} />
            </Label>
            <Label>Email<Input id="profil-email" type="email" value={form.email ?? ''} onChange={(e) => setForm({
              ...form,
              email: e.target.value
            })} />
            </Label>
            <Label>Nama kontak darurat<Input id="profil-kontak_darurat_nama" value={form.kontak_darurat_nama ?? ''} onChange={(e) =>
              setForm({
                ...form,
                kontak_darurat_nama: e.target.value
              })} />
            </Label>
            <Label>HP kontak darurat<Input id="profil-kontak_darurat_hp" type="tel" value={form.kontak_darurat_hp ?? ''} onChange={(e) =>
              setForm({
                ...form,
                kontak_darurat_hp: e.target.value
              })} />
            </Label>
            <Label className="sm:col-span-2">Alamat<Textarea id="profil-alamat" value={form.alamat ?? ''} onChange={(e) =>
              setForm({
                ...form,
                alamat: e.target.value
              })} />
            </Label>
            {dukungProfilTambahan(d) && <>
              <Label>Tempat lahir<Input id="profil-tempat_lahir" value={form.tempat_lahir ?? ''} onChange={(e) =>
                setForm({ ...form, tempat_lahir: e.target.value })} />
              </Label>
              <Label>Agama<NativeSelect id="profil-agama" value={form.agama ?? ''} onChange={(e) =>
                setForm({ ...form, agama: e.target.value })}>
                <option value="">Pilih</option>
                {OPSI_AGAMA.map(([kode, label]) => <option key={kode} value={kode}>{label}</option>)}
              </NativeSelect>
              </Label>
              <Label>Status nikah<NativeSelect id="profil-status_nikah" value={form.status_nikah ?? ''} onChange={(e) =>
                setForm({ ...form, status_nikah: e.target.value })}>
                <option value="">Pilih</option>
                {OPSI_STATUS_NIKAH.map(([kode, label]) => <option key={kode} value={kode}>{label}</option>)}
              </NativeSelect>
              </Label>
              <Label>Golongan darah<NativeSelect id="profil-golongan_darah" value={form.golongan_darah ?? ''} onChange={(e) =>
                setForm({ ...form, golongan_darah: e.target.value })}>
                <option value="">Pilih</option>
                {OPSI_GOLONGAN_DARAH.map(([kode, label]) => <option key={kode} value={kode}>{label}</option>)}
              </NativeSelect>
              </Label>
              <Label className="sm:col-span-2">Alamat KTP<Textarea id="profil-alamat_ktp" value={form.alamat_ktp ?? ''} onChange={(e) =>
                setForm({ ...form, alamat_ktp: e.target.value })} />
              </Label>
              <Label>BPJS Ketenagakerjaan<Input id="profil-bpjs_tk" inputMode="numeric" value={form.bpjs_tk ?? ''} onChange={(e) =>
                setForm({ ...form, bpjs_tk: e.target.value })} />
              </Label>
              <Label>BPJS Kesehatan<Input id="profil-bpjs_kes" inputMode="numeric" value={form.bpjs_kes ?? ''} onChange={(e) =>
                setForm({ ...form, bpjs_kes: e.target.value })} />
              </Label>
            </>}
          </>}
        </div>
        {editor === 'pekerjaan' && <section className="border-t border-hairline pt-4">
          <h3 className="mb-3 font-semibold text-ink">Pencatatan perubahan</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label>Tanggal berlaku <span className="text-destructive">*</span>
              <Input type="date" value={berlakuDari} onChange={(e) => setBerlakuDari(e.target.value)} required />
            </Label>
            <span />
          </div>
          <Label className="mt-3 block">Catatan<Textarea value={catatan} onChange={(e) =>
            setCatatan(e.target.value)} placeholder="Catatan perubahan" />
          </Label>
          <p className="mt-2 text-xs text-steel">Perubahan dicatat di riwayat.</p>
        </section>}
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        {salahKode === 'kontrak_dikelola' && <button
          type="button"
          onClick={() => { tutupEditor(); pindahTab('kontrak'); }}
          className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`}
        >Buka tab Kontrak</button>}
        {penjaga.tanya && <KonfirmasiBuang lanjut={penjaga.lanjut} buang={penjaga.buang} />}
      </div>}
    </LembarBawah>
    {d && <ProsesKeluar
      karyawan={d}
      terbuka={keluarBuka}
      awalan={awalanKeluar}
      tutup={() => setKeluarBuka(false)}
      tersimpan={() => {
        setKeluarBuka(false);
        void qc.invalidateQueries({ queryKey: KUNCI_KONTRAK(userId) });
        void karyawan.refetch();
      }}
    />}
  </main>;
}

function samarkanRekening(no: string): string {
  const bersih = no.trim();
  if (bersih === '') return 'Belum diisi';
  return bersih.length <= 4 ? '****' : `****${bersih.slice(-4)}`;
}

function TabGaji({ userId, nama, statusKerja, menunggu, gagal, cobaLagi, data }: {
  userId: string;
  nama: string;
  statusKerja: string;
  menunggu: boolean;
  gagal: boolean;
  cobaLagi: () => void;
  data: StrukturKaryawan | null;
}) {
  const { rp, tombol: tombolMata } = useSaklarNominal('nominal gaji');
  if (menunggu) {
    return <p role="status" className="rounded-xl border border-hairline bg-white p-4 text-sm text-steel">Memuat struktur gaji…</p>;
  }
  if (gagal || !data) {
    return <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-white p-4 text-sm text-coral-dark">
      <span>Struktur gaji belum dapat dimuat.</span>
      <Button variant="outline" onClick={cobaLagi}>Coba lagi</Button>
    </div>;
  }
  return (
    <section aria-label="Gaji" className="rounded-xl border border-hairline bg-white p-4 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1 text-ink text-lg font-bold lg:text-xl">Gaji · {nama} {tombolMata}</h2>
        <Button variant="outline" asChild>
          <Link to={`/kelola/payroll/struktur?id=${encodeURIComponent(userId)}`}>Ubah di Struktur gaji</Link>
        </Button>
      </div>
      <dl>
        <InfoBaris label="Gaji pokok" nilai={rp(data.struktur.pokok)} />
        <InfoBaris label="Tunjangan jabatan" nilai={rp(data.struktur.tunjanganJabatan.nilai)} />
        <InfoBaris label="Tunjangan transport" nilai={rp(data.struktur.tunjanganTransport.nilai)} />
        <InfoBaris label="Tunjangan kehadiran" nilai={rp(data.struktur.tunjanganKehadiran.nilai)} />
        <InfoBaris label="Kategori TER" nilai={data.struktur.kategoriTer} />
        <InfoBaris label="Status" nilai={statusKerja !== '' ? statusKerja : 'Belum diisi'} />
        <InfoBaris label="Bank" nilai={data.bank !== '' ? data.bank : 'Belum diisi'} />
        {data.rekening.trim() === '' ? (
          <InfoBaris label="Rekening" nilai="Belum diisi" />
        ) : (
          <InfoBaris
            label="Rekening"
            nilai={<NilaiTersamar key={userId} label="nomor rekening" samar={samarkanRekening(data.rekening)} buka={() => data.rekening} />}
          />
        )}
        <InfoBaris label="NPWP" nilai={data.npwp !== '' ? data.npwp : 'Belum diisi'} />
        <InfoBaris label="PTKP" nilai={data.ptkp} />
      </dl>
    </section>
  );
}

function RiwayatDaftar({ item, judul }: { item: KaryawanDetail['riwayat']; judul: string }) {
  return (
    <section aria-label={judul} className="rounded-xl border border-hairline bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-ink text-lg font-bold lg:text-xl">{judul}</h2>
      {item.length === 0 ? (
        <p className="text-sm text-steel">Belum ada perubahan tercatat.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-hairline-soft">
          {item.map((r, i) => (
            <li
              key={`${r.berlaku_dari}-${r.kolom}-${i}`}
              className="grid grid-cols-[5.5rem_1fr] gap-3 py-3 first:pt-0"
            >
              <time className="text-xs text-steel">{r.berlaku_dari}</time>
              <div className="border-l-2 border-gold pl-3">
                <p className="text-sm font-semibold text-ink">{LabelKolom(r.kolom)}</p>
                <p className="text-sm text-ink">{r.dari ?? '-'} → {r.ke ?? '-'}</p>
                <p className="mt-1 text-xs text-steel">
                  Oleh {r.oleh}{r.catatan ? ` · ${r.catatan}` : ''}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
