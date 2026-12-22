import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { CaretLeft, CaretRight, Plus } from '@phosphor-icons/react';
import { pesanError, type DwAjuan, type DwDadakanBaris, type DwKoreksiBaris, type DwOverview, type DwPermintaan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Pilih } from '@/komponen/Pilih';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { ApiError, klien } from '../../../lib/api';
import {
  KUNCI_DW, barisDivisiku, cocokChip, divisiKuasaDw, kelompokkanAjuan, namaDw, rupiahDw,
  ringkasAjuan, seninWib, useDw, useDwRentang, type ChipDw,
} from '../../../lib/dw';
import { geserBulanWib, rentangBulanWib, tanggalKalenderBulan } from '../../../lib/dw-kalender';
import { tolakDadakan, useDadakan } from '../../../lib/dw-dadakan';
import { putusKoreksi, useKoreksiHrd } from '../../../lib/dw-riwayat';
import { hariIniWib, labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { FormAbsenManual } from './FormAbsenManual';
import { FormAjukan } from './FormAjukan';
import { FormMinta } from './FormMinta';
import { SheetPutus } from './SheetPutus';
import { SheetSahkan } from './SheetSahkan';
import { SheetShift } from './SheetShift';
import { SheetTunjuk } from './SheetTunjuk';
import { TabelPenugasan } from './TabelPenugasan';
import { TabDadakan } from './TabDadakan';
import { TabKoreksi } from './TabKoreksi';
import { TabelPermintaan } from './TabelPermintaan';
import { TabOrangDw } from './TabOrangDw';
import { kelasJalurHalaman, kelasTabHalaman } from '@/komponen/ui/tabs';
import { cn } from '@/lib/utils';

// Jadwal Parttime (Pekerja Harian / DW): one dense page. The data and every rule stay in the
// DW module; this page reads /dw/overview for the shown month and writes the
// granular /dw/* endpoints. A head sees only their own divisions and never
// sees money; HRD sees everything.

type Tab = 'hari' | 'permintaan' | 'dadakan' | 'koreksi' | 'penugasan' | 'orang';
const TAB_URL: Record<string, Tab> = { permintaan: 'permintaan', dadakan: 'dadakan', koreksi: 'koreksi', penugasan: 'penugasan', orang: 'orang' };

type Putus =
  | { jenis: 'permintaan'; id: string; status: 'DITOLAK' | 'BATAL' }
  | { jenis: 'ajuan'; id: string; status: 'DITOLAK' }
  | null;

const CHIP: { kunci: ChipDw; label: string; kelas: string }[] = [
  { kunci: 'MENUNGGU', label: 'Menunggu', kelas: 'bg-surface-yellow text-yellow-dark' },
  { kunci: 'DISETUJUI', label: 'Disetujui', kelas: 'bg-surface-pricing text-blue-pressed' },
  { kunci: 'HADIR', label: 'Hadir', kelas: 'bg-teal-light text-moss-dark' },
  { kunci: 'ALFA', label: 'Alfa', kelas: 'bg-coral-light text-coral-dark' },
];

export function PekerjaHarian() {
  const qc = useQueryClient();
  const dw = useDw();
  const [params, setParams] = useSearchParams();
  const tabDiminta: Tab = TAB_URL[params.get('tab') ?? ''] ?? 'hari';
  const tab: Tab = (tabDiminta === 'dadakan' || tabDiminta === 'koreksi') && dw.data?.peran.hrd !== 1 && dw.data?.peran.ubahAbsen !== 1
    ? 'hari'
    : tabDiminta;
  const hari = hariIniWib();
  const [tgl, setTgl] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get('tgl') ?? '') ? (params.get('tgl') as string) : hari);
  const bulan = tgl.slice(0, 7);
  const senin = seninWib(tgl);
  const cakupanBulan = rentangBulanWib(bulan);
  const rentang = useDwRentang(cakupanBulan.dari, cakupanBulan.sampai, dw.data != null);
  const tabRef = useRef<HTMLDivElement | null>(null);
  const [chip, setChip] = useState<ChipDw | null>(null);
  const [statusMinta, setStatusMinta] = useState('semua');
  const [statusTugas, setStatusTugas] = useState('semua');
  const [cari, setCari] = useState('');
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [minta, setMinta] = useState<{ awal?: DwPermintaan } | null>(null);
  const [ajukan, setAjukan] = useState<{ dwId?: string; tgl?: string } | null>(null);
  const [manual, setManual] = useState(false);
  const [isi, setIsi] = useState<DwAjuan | null>(null);
  const [tunjuk, setTunjuk] = useState<DwPermintaan | null>(null);
  const [putus, setPutus] = useState<Putus>(null);
  const [shift, setShift] = useState<{ mode: 'hadir' | 'ganti'; a: DwAjuan } | null>(null);
  const [sahkan, setSahkan] = useState<DwDadakanBaris | null>(null);
  const [tolakBaris, setTolakBaris] = useState<DwDadakanBaris | null>(null);
  const [putusBaris, setPutusBaris] = useState<{ baris: DwKoreksiBaris; keputusan: 'SETUJU' | 'TOLAK' } | null>(null);
  // Only HRD reads the dadakan queue; its pending count rides on the tab.
  const dadakan = useDadakan('MENUNGGU', dw.data?.peran.hrd === 1 || dw.data?.peran.ubahAbsen === 1);
  const koreksi = useKoreksiHrd('MENUNGGU', dw.data?.peran.hrd === 1);

  // Tables read the shown month; forms and sheets read the wider shared
  // bootstrap, so their clash checks see neighbouring days too.
  const umum: DwOverview | null = dw.data ?? null;
  const data: DwOverview | null = rentang.data ?? umum;
  // Keep the selected date in the URL so a calendar day can be shared directly.
  useEffect(() => {
    const dariUrl = params.get('tgl');
    if (dariUrl && /^\d{4}-\d{2}-\d{2}$/.test(dariUrl) && dariUrl !== tgl) setTgl(dariUrl);
  }, [params, tgl]);
  const pilihTanggal = (tanggal: string) => {
    setTgl(tanggal);
    const berikut = new URLSearchParams(params);
    berikut.set('tgl', tanggal);
    setParams(berikut, { replace: true });
  };
  const segarkan = () => qc.invalidateQueries({ queryKey: KUNCI_DW }).then(() => qc.invalidateQueries({ queryKey: ['keputusan'] }));
  const selesai = (teks: string) => {
    setPesan(teks);
    setSalah('');
    setMinta(null);
    setAjukan(null);
    setTunjuk(null);
    setShift(null);
    setSahkan(null);
    setTolakBaris(null);
    setPutusBaris(null);
    void segarkan();
  };
  const galat = (e: unknown, cadangan: string) => setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : cadangan);

  // One decision call; the server keeps the gate and says why when it refuses.
  const putuskan = async (kunci: string, jalur: string, status: string, nota = '') => {
    setSibuk(kunci);
    setSalah('');
    try {
      await klien.post(jalur, { status, nota });
      selesai('Tersimpan.');
    } catch (e) {
      galat(e, 'Gagal menyimpan.');
    } finally {
      setSibuk('');
    }
  };
  // One tap on H/T/A; the stored note travels along so it is not erased.
  const setHadir = async (a: DwAjuan, nilai: string) => {
    setSibuk(a.id);
    setSalah('');
    try {
      await klien.post(`/dw/assignments/${encodeURIComponent(a.id)}/attendance`, { hadir: nilai, nota: a.hadirNota });
      setPesan('');
      await segarkan();
    } catch (e) {
      galat(e, 'Gagal mencatat kehadiran.');
    } finally {
      setSibuk('');
    }
  };

  const semuaAjuan = useMemo(() => (data ? data.ajuan.filter((a) => barisDivisiku(a.divisi, data.peran)) : []), [data]);
  const rowsHari = useMemo(() => semuaAjuan.filter((a) => a.tgl === tgl), [semuaAjuan, tgl]);
  const lingkup = tab === 'hari' ? rowsHari : semuaAjuan;
  const ringkas = ringkasAjuan(lingkup, data?.setting ?? null);

  const tabelHari = useMemo(() => {
    if (!data) return [];
    const rows = rowsHari.filter((a) => (chip ? cocokChip(a, chip) : a.status === 'MENUNGGU' || a.status === 'DISETUJUI'));
    return kelompokkanAjuan(rows, data.permintaan, data.ajuan);
  }, [data, rowsHari, chip]);

  const tabelTugas = useMemo(() => {
    if (!data) return [];
    const q = cari.trim().toLowerCase();
    const rows = semuaAjuan
      .filter((a) => (chip ? cocokChip(a, chip) : statusTugas === 'semua' || a.status === statusTugas))
      .filter((a) => q === '' || namaDw(data.pekerja, a.dwId).toLowerCase().includes(q));
    return kelompokkanAjuan(rows, data.permintaan, data.ajuan);
  }, [data, semuaAjuan, chip, statusTugas, cari]);

  const daftarMinta = useMemo(() => {
    if (!data) return [];
    return data.permintaan
      .filter((x) => barisDivisiku(x.divisi, data.peran) && (statusMinta === 'semua' || x.status === statusMinta))
      .sort((a, b) => a.tgl.localeCompare(b.tgl) || a.m.localeCompare(b.m));
  }, [data, statusMinta]);

  if (dw.isPending || dw.isError) {
    return (
      <StatusAsync
        status={dw.isPending ? 'memuat' : 'gagal'}
        kosong={false}
        salah={pesanError((dw.error as { code?: string } | null)?.code ?? '', 'Data DW belum dapat dimuat.')}
        cobaLagi={() => void dw.refetch()}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
  }
  if (data === null || umum === null) {
    return (
      <Card asChild>
        <p role="status" className="text-sm text-steel">Akun ini tidak punya akses ke data DW.</p>
      </Card>
    );
  }

  const { peran, setting } = data;
  const hrd = peran.hrd === 1;
  const bisaAbsen = hrd || peran.ubahAbsen === 1;
  // A head asks for DW from the crew screen (Permintaan tenaga); HRD keeps both doors here.
  const bisaMinta = hrd && divisiKuasaDw(peran, setting).length > 0;
  const menungguMinta = data.permintaan.filter((x) => x.status === 'MENUNGGU' && barisDivisiku(x.divisi, peran)).length;
  const menungguDadakan = dadakan.data?.length ?? 0;
  const menungguKoreksi = koreksi.data?.length ?? 0;
  const gantiTab = (t: Tab) => {
    const p = new URLSearchParams(params);
    if (t === 'hari') p.delete('tab');
    else p.set('tab', t);
    setParams(p, { replace: true });
  };
  const tanggalBulan = tanggalKalenderBulan(bulan);
  const namaBulan = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${bulan}-01T00:00:00Z`));
  const dataBulanDimuat = rentang.data !== undefined && rentang.data !== null;
  const jumlahPerHari = (tanggal: string) => dataBulanDimuat
    ? semuaAjuan.filter((a) => a.tgl === tanggal && (a.status === 'MENUNGGU' || a.status === 'DISETUJUI')).length
    : null;
  const pilihanTab: [Tab, string][] = [
    ['hari', 'Hari ini'],
    ['permintaan', `Permintaan${menungguMinta > 0 ? ` (${menungguMinta})` : ''}`],
    ...(bisaAbsen ? [['dadakan', `Perlu disahkan${menungguDadakan > 0 ? ` (${menungguDadakan})` : ''}`] as [Tab, string]] : []),
    ...(bisaAbsen ? [['koreksi', `Koreksi absen${menungguKoreksi > 0 ? ` (${menungguKoreksi})` : ''}`] as [Tab, string]] : []),
    ['penugasan', 'Penugasan'],
    ['orang', `Orang DW (${data.pekerja.filter((p) => p.status === 'AKTIF').length})`],
  ];

  return (
    <div className="flex min-w-0 max-w-full flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="judul-halaman text-ink">Jadwal Parttime</h1>
          {!hrd && peran.head === 1 && (
            <p className="mt-1 text-sm text-steel">Minta DW lewat <Link to="/permintaan-tenaga" className="text-gold-deep underline">Permintaan tenaga</Link>. Di sini Anda memantau divisi Anda.</p>
          )}
        </div>
        {(bisaMinta || bisaAbsen) && (
          <div className="flex flex-wrap gap-2">
            {bisaAbsen && <Button variant="outline" onClick={() => setManual(true)}><Plus size={18} weight="bold" aria-hidden />Tambah absen manual</Button>}
            {bisaMinta && (
              <>
                <Button variant="outline" onClick={() => setAjukan({ tgl })}><Plus size={18} weight="bold" aria-hidden />Tambah shift</Button>
                <Button onClick={() => setMinta({})}><Plus size={18} weight="bold" aria-hidden />Minta DW</Button>
              </>
            )}
          </div>
        )}
      </div>

      <div ref={tabRef} role="group" aria-label="Bagian" className="max-w-full min-w-0 snap-x overflow-x-auto pb-1 [scrollbar-width:none]">
        <div className={kelasJalurHalaman}>
        {pilihanTab.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => gantiTab(k)}
            className={cn(kelasTabHalaman(tab === k), 'snap-start')}
          >
            {label}
          </button>
        ))}
        </div>
      </div>

      <section aria-label="Kalender jadwal parttime" className="rounded-panel border border-hairline-soft bg-canvas shadow-panel p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="Bulan sebelumnya" onClick={() => pilihTanggal(geserBulanWib(tgl, -1))}><CaretLeft size={16} aria-hidden /></Button>
            <h2 className="min-w-36 text-center capitalize text-ink text-lg font-bold lg:text-xl" aria-live="polite">{namaBulan}</h2>
            <Button variant="outline" size="icon" aria-label="Bulan berikutnya" onClick={() => pilihTanggal(geserBulanWib(tgl, 1))}><CaretRight size={16} aria-hidden /></Button>
          </div>
          <Button variant="outline" size="sm" aria-label="Ke hari ini" onClick={() => pilihTanggal(hari)} disabled={tgl === hari}>Hari ini</Button>
        </div>
        <div role="group" aria-label={`Kalender ${namaBulan}`} className="grid grid-cols-7 gap-1 sm:gap-2">
          {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((nama) => (
            <div key={nama} className="py-1 text-center text-xs font-medium text-steel">{nama}</div>
          ))}
          {tanggalBulan.map((tanggal) => {
            const dalamBulan = tanggal.startsWith(bulan);
            const terpilih = tanggal === tgl;
            const n = dalamBulan ? jumlahPerHari(tanggal) : null;
            return (
              <button
                key={tanggal}
                type="button"
                aria-pressed={terpilih}
                aria-label={`${new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${tanggal}T00:00:00Z`))}${tanggal === hari ? ', hari ini' : ''}${n === null ? '' : `, ${n} shift`}`}
                onClick={() => pilihTanggal(tanggal)}
                className={cn(
                  'flex min-h-[3.75rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-[4.5rem]',
                  terpilih ? 'border-primary bg-primary text-primary-foreground' : tanggal === hari ? 'border-yellow-deep bg-yellow-light text-ink' : dalamBulan ? 'border-hairline-soft bg-surface text-ink hover:bg-accent' : 'border-transparent bg-canvas text-steel/60',
                )}
              >
                <span className="text-sm font-semibold">{Number(tanggal.slice(8))}</span>
                {n !== null && <span className="text-[12px] leading-none">{n} shift</span>}
              </button>
            );
          })}
        </div>
        {!dataBulanDimuat && (rentang.isError ? (
          <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-coral-dark">
            <span>Data kalender belum dapat dimuat.</span>
            <Button variant="outline" size="sm" onClick={() => void rentang.refetch()}>Coba lagi</Button>
          </div>
        ) : (
          <p role="status" className="mt-3 text-xs text-steel">Memuat data kalender…</p>
        ))}
      </section>

      <div role="group" aria-label="Ringkasan" className="flex flex-wrap gap-2">
        {CHIP.map((c) => (
          <button
            key={c.kunci}
            type="button"
            aria-pressed={chip === c.kunci}
            onClick={() => setChip(chip === c.kunci ? null : c.kunci)}
            className={cn('min-h-9 rounded-field px-3 text-sm font-semibold', c.kelas, chip === c.kunci && 'ring-2 ring-gold')}
          >
            {c.label} {ringkas[c.kunci === 'MENUNGGU' ? 'menunggu' : c.kunci === 'DISETUJUI' ? 'disetujui' : c.kunci === 'HADIR' ? 'hadir' : 'alfa']}
          </button>
        ))}
        {hrd && <span className="inline-flex min-h-9 items-center rounded-field bg-surface px-3 text-sm font-semibold text-ink">Est. biaya {rupiahDw(ringkas.biaya)}</span>}
      </div>

      {pesan !== '' && <p role="status" className="rounded-xl bg-teal-light p-3 text-sm font-medium text-ink">{pesan}</p>}
      {salah !== '' && <p role="alert" className="rounded-xl bg-coral-light p-3 text-sm font-medium text-coral-dark">{salah}</p>}

      {tab === 'hari' && (
        tabelHari.length === 0
          ? <Card asChild><p role="status" className="text-sm text-steel">Tidak ada shift DW pada tanggal ini.</p></Card>
          : <TabelPenugasan hari={tabelHari} data={data} sibuk={sibuk} putus={(a, s) => void putuskan(a.id, `/dw/assignments/${encodeURIComponent(a.id)}/decision`, s)} tolak={(a) => setPutus({ jenis: 'ajuan', id: a.id, status: 'DITOLAK' })} setHadir={(a, v) => void setHadir(a, v)} bukaShift={(mode, a) => setShift({ mode, a })} {...(bisaAbsen ? { isiAbsen: setIsi } : {})} />
      )}

      {tab === 'penugasan' && (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_1fr]">
            <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
              Cari
              <Input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama DW" />
            </label>
            <Pilih
              label="Status"
              nilai={statusTugas}
              ubah={setStatusTugas}
              opsi={[{ kunci: 'semua', label: 'Semua' }, { kunci: 'MENUNGGU', label: 'Menunggu HR' }, { kunci: 'DISETUJUI', label: 'Disetujui' }, { kunci: 'DITOLAK', label: 'Ditolak' }, { kunci: 'BATAL', label: 'Dibatalkan' }]}
            />
          </div>
          {tabelTugas.length === 0
            ? <Card asChild><p role="status" className="text-sm text-steel">Belum ada penugasan DW di sini.</p></Card>
            : <TabelPenugasan hari={tabelTugas} data={data} sibuk={sibuk} putus={(a, s) => void putuskan(a.id, `/dw/assignments/${encodeURIComponent(a.id)}/decision`, s)} tolak={(a) => setPutus({ jenis: 'ajuan', id: a.id, status: 'DITOLAK' })} setHadir={(a, v) => void setHadir(a, v)} bukaShift={(mode, a) => setShift({ mode, a })} {...(bisaAbsen ? { isiAbsen: setIsi } : {})} />}
        </>
      )}

      {tab === 'permintaan' && (
        <>
          <div className="max-w-xs">
            <Pilih
              label="Status"
              nilai={statusMinta}
              ubah={setStatusMinta}
              opsi={[{ kunci: 'semua', label: 'Semua' }, { kunci: 'MENUNGGU', label: 'Menunggu HR' }, { kunci: 'DISETUJUI', label: 'Disetujui' }, { kunci: 'DITOLAK', label: 'Ditolak' }, { kunci: 'BATAL', label: 'Dibatalkan' }, { kunci: 'KEDALUWARSA', label: 'Lewat tanggal' }]}
            />
          </div>
          {daftarMinta.length === 0
            ? <Card asChild><p role="status" className="text-sm text-steel">Belum ada permintaan DW di sini.</p></Card>
            : <TabelPermintaan
              baris={daftarMinta}
              data={data}
              tunjuk={setTunjuk}
              tolak={(x) => setPutus({ jenis: 'permintaan', id: x.id, status: 'DITOLAK' })}
              batalkan={(x) => setPutus({ jenis: 'permintaan', id: x.id, status: 'BATAL' })}
              ubah={(x) => setMinta({ awal: x })}
              antre={(x) => void putuskan(x.id, `/dw/requests/${encodeURIComponent(x.id)}/decision`, 'MENUNGGU')}
            />}
        </>
      )}

      {tab === 'dadakan' && bisaAbsen && <TabDadakan sahkan={setSahkan} tolak={setTolakBaris} />}

      {tab === 'koreksi' && bisaAbsen && <TabKoreksi setuju={(b) => setPutusBaris({ baris: b, keputusan: 'SETUJU' })} tolak={(b) => setPutusBaris({ baris: b, keputusan: 'TOLAK' })} />}

      {tab === 'orang' && (
        <TabOrangDw data={umum} ajuan={semuaAjuan} senin={senin} tanggalHariIni={hari} segarkan={() => void segarkan()} tambahShift={bisaMinta ? (dwId, tanggal) => setAjukan({ dwId, tgl: tanggal }) : undefined} />
      )}

      <FormMinta terbuka={minta !== null} tutup={() => setMinta(null)} data={umum} awal={minta?.awal} tglAwal={tgl} selesai={selesai} />
      <FormAbsenManual terbuka={manual || isi !== null} shift={isi} awalTgl={tgl} tutup={() => { setManual(false); setIsi(null); }} data={umum} selesai={(t) => { setManual(false); setIsi(null); selesai(t); }} />
      <FormAjukan terbuka={ajukan !== null} awal={ajukan} tutup={() => setAjukan(null)} data={umum} selesai={selesai} />
      <SheetTunjuk permintaan={tunjuk} data={umum} tutup={() => setTunjuk(null)} selesai={selesai} />
      <SheetShift mode={shift?.mode ?? 'hadir'} ajuan={shift?.a ?? null} pekerja={data.pekerja} tutup={() => setShift(null)} selesai={selesai} />
      <SheetSahkan baris={sahkan} data={umum} tutup={() => setSahkan(null)} selesai={selesai} />
      <SheetPutus
        terbuka={tolakBaris !== null}
        tutup={() => setTolakBaris(null)}
        judul="Tolak DW dadakan"
        teksKirim="Tolak"
        notaWajib
        petunjuk="Hari ini tidak dibayar. DW melihat catatanmu di jadwalnya."
        kirim={async (nota) => {
          if (!tolakBaris) return;
          await tolakDadakan({ dw_id: tolakBaris.dw_id, tgl: tolakBaris.tgl, catatan: nota });
          selesai(`${tolakBaris.nama} ditolak untuk ${labelTanggalPanjang(tolakBaris.tgl)}.`);
        }}
      />
      <SheetPutus
        terbuka={putusBaris !== null}
        tutup={() => setPutusBaris(null)}
        judul={putusBaris?.keputusan === 'SETUJU' ? 'Setujui koreksi absen' : 'Tolak koreksi absen'}
        teksKirim={putusBaris?.keputusan === 'SETUJU' ? 'Setujui' : 'Tolak'}
        notaWajib={putusBaris?.keputusan === 'TOLAK'}
        petunjuk={putusBaris?.keputusan === 'SETUJU'
          ? 'Absen DW diubah sesuai permintaannya dan ikut dihitung di upah.'
          : 'DW melihat catatanmu di riwayat absennya.'}
        kirim={async (nota) => {
          if (!putusBaris) return;
          await putusKoreksi(putusBaris.baris.id, { keputusan: putusBaris.keputusan, catatan: nota });
          selesai(`Koreksi ${putusBaris.baris.nama} ${putusBaris.keputusan === 'SETUJU' ? 'disetujui' : 'ditolak'}.`);
        }}
      />
      <SheetPutus
        terbuka={putus !== null}
        tutup={() => setPutus(null)}
        judul={putus?.status === 'BATAL' ? 'Batalkan permintaan' : putus?.jenis === 'ajuan' ? 'Tolak penugasan' : 'Tolak permintaan'}
        teksKirim={putus?.status === 'BATAL' ? 'Batalkan permintaan' : 'Tolak'}
        notaWajib={putus?.status === 'DITOLAK'}
        kirim={async (nota) => {
          if (!putus) return;
          const jalur = putus.jenis === 'permintaan' ? 'requests' : 'assignments';
          await klien.post(`/dw/${jalur}/${encodeURIComponent(putus.id)}/decision`, { status: putus.status, nota });
          selesai('Tersimpan.');
        }}
      />
    </div>
  );
}
