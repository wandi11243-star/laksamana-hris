import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CaretDown, CaretLeft, CaretRight, Check, Warning } from '@phosphor-icons/react';
import { ApiError, type PeranPersetujuan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { KonfirmasiBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { useSaklarNominal } from '../../komponen/SaklarNominal';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import {
  bacaRun,
  kembalikanRun,
  muatPengaturan,
  rapelRun,
  setujuRun,
  susunRun,
  unduhExportRun,
  unduhFileBank,
  type BarisRun,
  type ItemRun,
  type MasukanBaris,
  type RunBaca,
} from '../../lib/payroll-api';
import { jumlahSetuju, LABEL_PERAN, namaBulan, persetujuanTerakhir, URUTAN_PERAN } from '../../lib/payroll/persetujuan';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { PenandaTahap, statusRun } from './gaji-bulanan/PenandaTahap';
import { Tahap1Kehadiran } from './gaji-bulanan/Tahap1Kehadiran';
import { Tahap2BonusPotongan } from './gaji-bulanan/Tahap2BonusPotongan';
import { Tahap3SusunDraf } from './gaji-bulanan/Tahap3SusunDraf';
import { Tahap4Persetujuan } from './gaji-bulanan/Tahap4Persetujuan';
import { Tahap6Bayar } from './gaji-bulanan/Tahap6Bayar';
import { LembarTolak } from './LembarTolak';

// Payroll run: HR drafts, then HR, Finance and Owner each approve the same
// draft in any order; the third approval locks the run on the server. Every
// figure comes from the server. Opening the screen only reads; a draft is
// written when HR presses Susun draf, so looking at a month can never void its
// approvals. Finance-only users get the same figures read-only plus
// approve/return.

export interface KehadiranBaris {
  hariKerja: number;
  hadir: number;
  hariDibayar: number;
  alpa: number;
  telat: number;
  masaKerja: number;
  /** Empty = THR follows the feast-date window; a figure overrides it. */
  thrManual: string;
}

function geserBulan(bulan: string, arah: number): string {
  const [t = 0, b = 1] = bulan.split('-').map(Number);
  const d = new Date(t, b - 1 + arah, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Gajian tanggal 5 mengerjakan bulan lalu, so the screen opens there.
function bulanLalu(): string {
  const k = new Date();
  k.setDate(1);
  k.setMonth(k.getMonth() - 1);
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

/** One person's bonus and deduction lines while HR is editing them. */
export interface ItemKru {
  tambahan: ItemRun[];
  potongan: ItemRun[];
}

function itemServer(run: RunBaca, kru: string): ItemKru {
  const m = run.masukan.baris.find((x) => x.user_id === kru);
  return { tambahan: m?.tambahan ?? [], potongan: m?.potongan_lain ?? [] };
}

/** The figures a row shows before HR types anything. */
function nilaiServer(run: RunBaca, b: BarisRun): KehadiranBaris {
  const m = run.masukan.baris.find((x) => x.user_id === b.kru);
  return {
    // A partial month stretches the roster, so scheduled days can be fractional.
    hariKerja: Math.round(b.hariKerja * 100) / 100,
    hadir: b.hadir,
    hariDibayar: b.hariDibayar,
    alpa: b.alpa,
    telat: b.telat,
    masaKerja: b.masaKerja,
    thrManual: m?.thr_manual === null || m?.thr_manual === undefined ? '' : String(m.thr_manual),
  };
}

const PETA_MASUKAN = {
  hariKerja: 'hari_kerja',
  hadir: 'hadir',
  hariDibayar: 'prorata_hari',
  alpa: 'alpa_hari',
  telat: 'telat_kali',
  masaKerja: 'masa_kerja_bulan',
} as const;

/**
 * Body rows for susun: only what HR overrides, so everything else keeps
 * following attendance. Earlier overrides stay until `kembali` drops them.
 */
export function barisSusun(
  run: RunBaca,
  ubahan: Record<string, Partial<KehadiranBaris>>,
  kembali: ReadonlySet<string> = new Set(),
  item: Record<string, ItemKru> = {},
): MasukanBaris[] {
  const keluar: MasukanBaris[] = [];
  for (const b of run.baris) {
    const u = ubahan[b.kru] ?? {};
    const m = run.masukan.baris.find((x) => x.user_id === b.kru);
    const baris: MasukanBaris = { user_id: b.kru };
    for (const [kunci, kolom] of Object.entries(PETA_MASUKAN) as [
      keyof typeof PETA_MASUKAN,
      (typeof PETA_MASUKAN)[keyof typeof PETA_MASUKAN],
    ][]) {
      const lama = kolom === 'masa_kerja_bulan' || !kembali.has(b.kru) ? m?.[kolom] : null;
      baris[kolom] = u[kunci] ?? lama ?? null;
    }
    const thr = u.thrManual ?? (m?.thr_manual === null || m?.thr_manual === undefined ? '' : String(m.thr_manual));
    baris.thr_manual = thr.trim() === '' ? null : Number(thr);
    const lines = item[b.kru] ?? itemServer(run, b.kru);
    baris.tambahan = lines.tambahan.length > 0 ? lines.tambahan : null;
    baris.potongan_lain = lines.potongan.length > 0 ? lines.potongan : null;
    if (Object.entries(baris).some(([k, v]) => k !== 'user_id' && v !== null)) keluar.push(baris);
  }
  return keluar;
}

/** One line of what sits behind the numbers; zero counts stay out. */
export function ringkasRincian(b: BarisRun): string {
  const r = b.rincianHadir;
  const potong: [string, number][] = [
    ['cuti', r.cuti ?? 0],
    ['PH', r.ph ?? 0],
    ['izin dibayar', r.izin_dibayar ?? 0],
    ['izin tak dibayar', r.izin_tak_dibayar ?? 0],
    ['absen tak lengkap', r.tidak_lengkap ?? 0],
    ['belum dijadwalkan', r.belum_dijadwalkan ?? 0],
    ['belum lewat', r.akan_datang ?? 0],
  ];
  const teks = potong.filter(([, n]) => n > 0).map(([label, n]) => `${label} ${n}`);
  if ((r.hari_bulan ?? 0) > 0 && (r.hari_aktif ?? 0) < (r.hari_bulan ?? 0))
    teks.unshift(`aktif ${r.hari_aktif ?? 0} dari ${r.hari_bulan} hari`);
  if (b.uangMakan > 0) teks.push(`uang makan ${rp(b.uangMakan)} (${b.hariMakan} hari)`);
  return teks.join(' · ');
}

const TAUTAN_PRASYARAT: Record<string, string> = {
  ketukan_menunggu: '/kelola/keputusan?jenis=absen',
  pengajuan_menunggu: '/kelola/keputusan?jenis=pengajuan',
  koreksi_menunggu: '/kelola/keputusan?jenis=koreksi',
  ubah_shift_menunggu: '/kelola/keputusan?jenis=ubah',
  lembur_klaim_menunggu: '/kelola/payroll/lembur',
  tanpa_struktur: '/kelola/payroll/struktur',
};

function ambilKodeKomponen(baris: BarisRun[]): { kode: string; nama: string }[] {
  const urutan: { kode: string; nama: string }[] = [];
  const pernah = new Set<string>();
  for (const b of baris) {
    if (Array.isArray(b.komponen)) {
      for (const k of b.komponen) {
        if (!pernah.has(k.kode)) {
          pernah.add(k.kode);
          urutan.push({ kode: k.kode, nama: k.nama });
        }
      }
    }
  }
  return urutan.filter((item) =>
    baris.some((b) => {
      const k = b.komponen?.find((x) => x.kode === item.kode);
      return (k?.nilai ?? 0) > 0;
    }),
  );
}

export function hitungTahapAktif(run: RunBaca | null, berubah: boolean): number {
  if (!run) return 1;
  // Paid through Talenta: past the last step, so every step shows as done.
  if (run.dariTalenta) return 6;
  if (run.status === 'TERKUNCI') return 5;
  if (run.status !== 'BELUM' && (run.draf_berubah || berubah)) return 3;
  if (run.status === 'REVIEW' || run.status === 'DRAF') return 4;
  return 1;
}

export function PayrollRun() {
  const { tampil: nominalTampil, rp: rpAman, tombol: tombolMata } = useSaklarNominal('nominal gaji');
  // A deduction cell never shows minus zero: zero is plain Rp0.
  const rpKurangAman = (n: number): string => (Math.round(n) > 0 ? `−${rpAman(n)}` : rpAman(0));
  // The month lives in the address, so Back and a shared link land on it.
  const [cari, setCari] = useSearchParams();
  const diminta = cari.get('bulan') ?? '';
  const bulan = /^\d{4}-(0[1-9]|1[0-2])$/.test(diminta) ? diminta : bulanLalu();
  const [tahapManual, setTahapManual] = useState<number | null>(null);
  const [hariRaya, setHariRaya] = useState<string | null>(null);
  const [ubahan, setUbahan] = useState<Record<string, Partial<KehadiranBaris>>>({});
  const [kembali, setKembali] = useState<ReadonlySet<string>>(new Set());
  const [itemUbah, setItemUbah] = useState<Record<string, ItemKru>>({});
  const [itemKru, setItemKru] = useState('');
  const [itemJenis, setItemJenis] = useState<keyof ItemKru>('tambahan');
  const [itemNama, setItemNama] = useState('');
  const [itemNominal, setItemNominal] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [tanyaSetuju, setTanyaSetuju] = useState<PeranPersetujuan | null>(null);
  const [tanyaSusun, setTanyaSusun] = useState(false);
  const [tanyaKembali, setTanyaKembali] = useState(false);
  const [rapelKru, setRapelKru] = useState('');
  const [rapelNominal, setRapelNominal] = useState('');
  const [lihatTanpaStruktur, setLihatTanpaStruktur] = useState(false);
  const daring = useDaring();
  const today = useToday();

  // HR and the owner keep the drafting controls; Finance-only users only get
  // the figures, approve and return.
  const financeSaja = today.data?.bolehFinance === true && today.data.lingkup !== 'semua';
  const bolehFinance = today.data?.bolehFinance === true;

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const runQ = useQueryAman(['payroll-run', bulan], () => bacaRun(bulan));

  const run = runQ.data ?? null;
  const nilai = (b: BarisRun): KehadiranBaris => ({
    ...(run ? nilaiServer(run, b) : ({} as KehadiranBaris)),
    ...ubahan[b.kru],
  });
  const hariRayaAktif = hariRaya ?? run?.masukan.hari_raya ?? '';
  const terkunci = run?.status === 'TERKUNCI';
  const berubah =
    Object.keys(ubahan).length > 0 ||
    Object.keys(itemUbah).length > 0 ||
    kembali.size > 0 ||
    (hariRaya !== null && hariRaya !== (run?.masukan.hari_raya ?? ''));
  const prasyarat = run?.prasyarat ?? [];
  const peranSaya = run?.peran_saya ?? [];
  const bolehKembalikan = bolehFinance || peranSaya.includes('finance') || peranSaya.includes('owner');
  // Finance wins when the caller holds both; an owner-only caller names the role.
  const peranKembali: PeranPersetujuan | undefined =
    bolehFinance || peranSaya.includes('finance') ? undefined : 'owner';

  const tahapAktif = hitungTahapAktif(run, berubah);
  const tahapTerbuka = tahapManual ?? Math.min(tahapAktif, 5);

  const gantiBulan = (v: string) => {
    setCari({ bulan: v }, { replace: true });
    setTahapManual(null);
    setUbahan({});
    setKembali(new Set());
    setItemUbah({});
    setHariRaya(null);
    setSalah('');
    setOk('');
  };

  const itemDari = (kru: string): ItemKru =>
    itemUbah[kru] ?? (run ? itemServer(run, kru) : { tambahan: [], potongan: [] });

  const ubahItem = (kru: string, jenis: keyof ItemKru, daftar: ItemRun[]) => {
    setItemUbah((s) => ({ ...s, [kru]: { ...itemDari(kru), [jenis]: daftar } }));
    setOk('');
  };

  const tambahItem = () => {
    const nominal = Number(itemNominal);
    if (itemKru === '' || itemNama.trim() === '' || !(nominal > 0)) {
      setSalah('Pilih kru, isi keterangan, dan isi nominal di atas nol.');
      return;
    }
    setSalah('');
    ubahItem(itemKru, itemJenis, [...itemDari(itemKru)[itemJenis], { nama: itemNama.trim(), nominal }]);
    setItemNama('');
    setItemNominal('');
  };

  const ubahHadir = (kru: string, patch: Partial<KehadiranBaris>) => {
    setUbahan((s) => ({ ...s, [kru]: { ...s[kru], ...patch } }));
  };

  const pakaiAbsensi = (kru: string) => {
    setUbahan((s) => {
      const sisa = { ...s };
      delete sisa[kru];
      return sisa;
    });
    setKembali((s) => new Set(s).add(kru));
  };

  const jalankan = async (aksi: () => Promise<string>, gagal: string) => {
    if (sibuk) return;
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      setOk(await aksi());
      void runQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : gagal);
    } finally {
      setSibuk(false);
    }
  };

  const susun = () =>
    jalankan(async () => {
      if (!run) return '';
      const tadinyaSetuju = jumlahSetuju(run.persetujuan) > 0;
      const hasil = await susunRun(bulan, {
        hari_raya: hariRayaAktif === '' ? null : hariRayaAktif,
        baris: barisSusun(run, ubahan, kembali, itemUbah),
      });
      setUbahan({});
      setKembali(new Set());
      setItemUbah({});
      setHariRaya(null);
      setTanyaSusun(false);
      return tadinyaSetuju && jumlahSetuju(hasil.persetujuan) === 0
        ? 'Draf disusun. Angkanya berubah, jadi semua persetujuan gugur dan perlu diulang.'
        : 'Draf disusun.';
    }, 'Gagal menyusun draf.');

  // Approvals bind to the draft figures, so ask before a re-susun that could void them.
  const mintaSusun = () => {
    if (run && jumlahSetuju(run.persetujuan) > 0) setTanyaSusun(true);
    else void susun();
  };

  const kirimSetuju = (peran: PeranPersetujuan) =>
    jalankan(async () => {
      if (!run) return '';
      try {
        const hasil = await setujuRun(bulan, peran, run.sidik_draf);
        setTanyaSetuju(null);
        return hasil.status === 'TERKUNCI'
          ? `Gaji bulan ${namaBulan(bulan)} terkunci. Slip dan file bank sudah dibekukan.`
          : `Persetujuan ${LABEL_PERAN[peran]} tercatat oleh ${hasil.persetujuan[peran]?.oleh ?? ''}.`;
      } catch (e) {
        setTanyaSetuju(null);
        if (e instanceof ApiError) {
          // The figures or the queue moved on: show what the server holds now.
          void runQ.refetch();
          if (e.code !== 'sidik_berubah' && (e.status === 409 || e.status === 422))
            throw new Error(`${e.message} Persetujuan ini tidak tersimpan. Selesaikan dulu daftar di Tahap 4, lalu setujui lagi.`, { cause: e });
        }
        throw e;
      }
    }, 'Gagal menyimpan persetujuan.');

  // The last missing approval locks the run, so it needs an explicit yes first.
  const setujui = (peran: PeranPersetujuan) => {
    if (run && persetujuanTerakhir(run.persetujuan, peran)) setTanyaSetuju(peran);
    else void kirimSetuju(peran);
  };

  const kembalikanDraf = (catatan: string) =>
    jalankan(async () => {
      const hasil = await kembalikanRun(bulan, catatan, peranKembali);
      setTanyaKembali(false);
      return `Draf dikembalikan ke HR dan semua persetujuan dihapus. Catatan: ${hasil.catatan_finance || catatan}.`;
    }, 'Gagal mengembalikan draf.');

  const kirimRapel = () =>
    jalankan(async () => {
      const selisih = Math.round(Number(rapelNominal));
      if (rapelKru === '' || !Number.isFinite(selisih) || selisih === 0)
        throw new Error('Pilih kru dan isi selisih selain nol.');
      const hasil = await rapelRun(bulan, { user_id: rapelKru, selisih });
      setRapelKru('');
      setRapelNominal('');
      return `Rapel ${rpAman(hasil.selisih)} dibayar di gaji bulanan ${hasil.bulanTarget}.`;
    }, 'Gagal membuat rapel.');

  const ekspor = async () => {
    if (eksporSibuk || !run || run.baris.length === 0) return;
    setEksporSibuk(true);
    setSalah('');
    try {
      if (terkunci) {
        await unduhExportRun(bulan);
      } else {
        const jumlah = (d: ItemRun[]) => d.reduce((n, i) => n + i.nominal, 0);
        const lembar = run.baris.map(({ kru, nama, bank, rekening, slip, tambahan, potonganLain }) => ({
          kru,
          nama,
          bank,
          rekening,
          ...slip,
          bonus: jumlah(tambahan),
          potonganLain: jumlah(potonganLain),
        }));
        await eksporXlsx(`payroll-${bulan}-draft.xlsx`, [[bulan, lembar]]);
      }
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengekspor.');
    } finally {
      setEksporSibuk(false);
    }
  };

  const unduhBank = async () => {
    setEksporSibuk(true);
    setSalah('');
    try {
      await unduhFileBank(bulan);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengunduh file bank.');
    } finally {
      setEksporSibuk(false);
    }
  };

  const tautanTahun = (
    <Link to={`/kelola/payroll/run?tahun=${bulan.slice(0, 4)}`} className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold">
      <CaretLeft size={16} aria-hidden /> Kembali ke {bulan.slice(0, 4)}
    </Link>
  );

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        {tautanTahun}
        <h1 className="judul-halaman text-ink">Gaji bulanan</h1>
        <StatusAsync
          status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan payroll."
          cobaLagi={() => pengaturanQ.refetch()}
          offline={!daring}
        >
          {() => null}
        </StatusAsync>
      </div>
    );
  }

  const status = statusRun(run, terkunci, berubah);

  const baris = run?.baris ?? [];
  const tanpaJadwal = baris.filter((b) => b.sumberHadir === 'bawaan').length;
  const kodeKomponenUnik = ambilKodeKomponen(baris);

  const adaBarisTanpaKomponen = baris.some((b) => !b.komponen || b.komponen.length === 0);
  const adaTunjanganJabatan =
    adaBarisTanpaKomponen &&
    baris.some((b) => (!b.komponen || b.komponen.length === 0) && b.slip.tunjanganJabatan > 0);
  const adaTransportMakan =
    adaBarisTanpaKomponen &&
    baris.some((b) => (!b.komponen || b.komponen.length === 0) && b.slip.transportMakan > 0);
  const adaTunjanganKehadiran =
    adaBarisTanpaKomponen &&
    baris.some((b) => (!b.komponen || b.komponen.length === 0) && b.slip.tunjanganKehadiran > 0);
  const adaUangMakan = baris.some((b) => b.uangMakan > 0);
  const adaLembur = baris.some((b) => b.slip.lembur > 0);
  const adaThr = baris.some((b) => b.slip.thr > 0);
  const adaKlaim = baris.some((b) => b.slip.klaim > 0);
  const adaRapel = baris.some((b) => b.slip.rapel > 0);
  const adaPajak = baris.some((b) => b.slip.tunjanganPajak > 0 || b.slip.pphTer > 0);
  const adaBpjs = baris.some((b) => b.slip.bpjsKaryawan.total > 0);
  const adaBonus = baris.some((b) => b.tambahan.length > 0);
  const adaPotonganLain = baris.some((b) => b.potonganLain.length > 0);
  const adaDenda = baris.some((b) => b.slip.dendaTelat + b.slip.dendaAlpa > 0);
  const keluar = run?.keluarBulanIni ?? [];
  const pencairanCuti = run?.pencairanCuti ?? [];
  const perluSusun = !run || run.status === 'BELUM' || run.draf_berubah || berubah;

  const tanpaStruktur = terkunci ? [] : run?.peringatan.tanpaStruktur ?? [];
  const pergantian = terkunci ? [] : run?.peringatan.pergantianGaji ?? [];
  const drafTersimpan = run && run.status !== 'BELUM';
  const adaDrafBerubah = run?.draf_berubah === true || (drafTersimpan && berubah);
  const jumlahPerhatian = [
    (run?.catatan_finance ?? '') !== '',
    Boolean(adaDrafBerubah),
    tanpaStruktur.length > 0,
    pergantian.length > 0,
    tanpaJadwal > 0 && !terkunci,
  ].filter(Boolean).length;

  return (
    <div className="flex flex-col gap-5">
      {tautanTahun}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="judul-halaman flex items-center gap-1 text-ink">Gaji bulanan {tombolMata}</h1>
            <Badge variant={status.varian}>{status.teks}</Badge>
          </div>
          <p className="mt-1 max-w-prose text-sm text-slate">
            {financeSaja
              ? 'Finance memeriksa angka, lalu menyetujui atau mengembalikan draf ke HR.'
              : 'HR menyusun draf, lalu HR, Finance, dan Owner menyetujui. Persetujuan ketiga mengunci gaji.'}
          </p>
        </div>
        <div role="group" aria-label="Periode" className="flex items-center gap-1">
          <Button type="button" size="icon" variant="ghost" aria-label="Bulan sebelumnya" onClick={() => gantiBulan(geserBulan(bulan, -1))}>
            <CaretLeft size={20} aria-hidden />
          </Button>
          <span aria-live="polite" className="min-w-36 text-center text-lg font-semibold text-ink">{namaBulan(bulan)}</span>
          <Button type="button" size="icon" variant="ghost" aria-label="Bulan berikutnya" onClick={() => gantiBulan(geserBulan(bulan, 1))}>
            <CaretRight size={20} aria-hidden />
          </Button>
        </div>
      </header>

      {salah !== '' && (
        <p role="alert" className="text-sm font-medium text-coral-dark">
          {salah}
        </p>
      )}
      {ok !== '' && (
        <p role="status" className="text-sm font-medium text-moss-dark">
          {ok}
        </p>
      )}

      {/* Control card: the figures, who approved, and where the run stands. */}
      <section aria-label="Ringkasan dan tahap" className={`${cardVariants()} flex flex-col gap-4`}>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline-soft pb-4">
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <div>
              <dt className="text-xs text-slate">Total THP</dt>
              <dd className="text-[22px] font-semibold tracking-tight tabular-nums text-ink">{drafTersimpan ? rpAman(run?.total_thp ?? 0) : <span className="text-base font-medium tracking-normal text-slate">Muncul setelah draf disusun</span>}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate">Kru dalam gaji</dt>
              <dd className="text-[22px] font-semibold tracking-tight tabular-nums text-ink">{baris.length}</dd>
            </div>
          </dl>
          {!run?.dariTalenta && <ul aria-label="Persetujuan" className="flex flex-wrap gap-2">
            {URUTAN_PERAN.map((p) => {
              const sudah = run?.persetujuan[p] != null;
              return (
                <li key={p} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${sudah ? 'bg-mint-light text-moss-dark' : 'bg-surface text-slate'}`}>
                  {sudah ? <Check size={14} weight="bold" aria-hidden /> : <span aria-hidden className="size-1.5 rounded-full bg-stone" />}
                  {LABEL_PERAN[p]}
                  <span className="sr-only">{sudah ? 'sudah menyetujui' : 'belum menyetujui'}</span>
                </li>
              );
            })}
          </ul>}
        </div>
        <PenandaTahap
          tahapAktif={tahapAktif}
          tahapTerbuka={tahapTerbuka}
          onPilihTahap={(no) => setTahapManual(no)}
          run={run}
          terkunci={terkunci}
          financeSaja={financeSaja}
          berubah={berubah}
        />
      </section>

      {/* Everything that needs a decision before the numbers are right, in one
          place. Red = the draft itself is wrong or returned; amber = people or
          days the draft handles in a way HR may not want. */}
      {jumlahPerhatian > 0 && (
        <section aria-labelledby="judul-perhatian" className={`${cardVariants()} flex flex-col gap-3`}>
          <h2 id="judul-perhatian" className="text-ink text-lg font-bold lg:text-xl">Perlu perhatian ({jumlahPerhatian})</h2>
          <ul className="flex flex-col divide-y divide-hairline-soft">
            {(run?.catatan_finance ?? '') !== '' && (
              <li role="alert" className="flex gap-3 py-3 first:pt-0">
                <Warning size={20} weight="fill" className="mt-0.5 shrink-0 text-coral-dark" aria-hidden />
                <p className="text-sm text-coral-dark"><span className="font-semibold">Catatan Finance: {run?.catatan_finance}</span></p>
              </li>
            )}
            {adaDrafBerubah && (
              <li role="alert" className="flex flex-wrap items-start gap-3 py-3 first:pt-0">
                <Warning size={20} weight="fill" className="mt-0.5 shrink-0 text-coral-dark" aria-hidden />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-coral-dark">Draf perlu disusun ulang</p>
                  <p className="mt-0.5 text-slate">Kehadiran, struktur, lembur, klaim, atau bonus/potongan berubah sejak draf disimpan.</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setTahapManual(3)}>Buka Susun draf</Button>
              </li>
            )}
            {tanpaStruktur.length > 0 && (
              <li className="flex flex-col gap-2 py-3 first:pt-0">
                <div className="flex flex-wrap items-start gap-3">
                  <Warning size={20} weight="fill" className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold text-ink">{tanpaStruktur.length} karyawan belum punya struktur gaji, jadi tidak ikut gaji bulan ini</p>
                    <button type="button" aria-expanded={lihatTanpaStruktur} onClick={() => setLihatTanpaStruktur((v) => !v)}
                      className="mt-0.5 inline-flex min-h-11 items-center gap-1 text-gold-deep hover:underline sm:min-h-0">
                      {lihatTanpaStruktur ? 'Sembunyikan nama' : `Lihat ${tanpaStruktur.length} nama`}
                      <CaretDown size={14} className={lihatTanpaStruktur ? 'rotate-180' : ''} aria-hidden />
                    </button>
                  </div>
                  {!financeSaja && (
                    <Link to="/kelola/payroll/struktur/massal" className={buttonVariants({ size: 'sm', variant: 'outline' })}>Atur struktur gaji massal</Link>
                  )}
                </div>
                {lihatTanpaStruktur && (
                  <ul className="grid gap-x-4 gap-y-1 pl-8 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    {tanpaStruktur.map((o) => (
                      <li key={o.user_id}>
                        <Link className="text-gold-deep hover:underline" to={`/kelola/payroll/struktur?id=${encodeURIComponent(o.user_id)}`}>{o.nama}</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )}
            {pergantian.length > 0 && (
              <li className="flex gap-3 py-3 first:pt-0">
                <Warning size={20} weight="fill" className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-ink">{pergantian.length} karyawan berganti gaji bulan ini, tetapi harinya tidak bisa dibagi per tanggal:</p>
                  <ul className="mt-1 flex flex-col gap-1 text-slate">
                    {pergantian.map((o) => (
                      <li key={o.user_id}><span className="font-medium text-ink">{o.nama}.</span> {o.pesan}</li>
                    ))}
                  </ul>
                </div>
              </li>
            )}
            {tanpaJadwal > 0 && !terkunci && (
              <li className="flex flex-wrap items-start gap-3 py-3 first:pt-0">
                <Warning size={20} weight="fill" className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
                <p className="min-w-0 flex-1 text-sm text-ink">
                  <span className="font-semibold">{tanpaJadwal} kru tidak punya jadwal bulan ini</span>, jadi dihitung penuh selama masa kerjanya. Periksa rosternya atau isi manual di tahap 1.
                </p>
                {!financeSaja && <Link to="/kelola/roster" className={buttonVariants({ size: 'sm', variant: 'outline' })}>Buka roster</Link>}
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Konten Tahap yang Sedang Dibuka */}
      <StatusAsync
        status={runQ.isPending ? 'memuat' : runQ.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah="Gagal memuat draf gaji bulanan."
        cobaLagi={() => runQ.refetch()}
        offline={!daring}
      >
        {() => (
          <>
            {tahapTerbuka === 1 && (
              <Tahap1Kehadiran
                run={run}
                baris={baris}
                nilai={nilai}
                ubahan={ubahan}
                kembali={kembali}
                ubahHadir={ubahHadir}
                pakaiAbsensi={pakaiAbsensi}
                ringkasRincian={ringkasRincian}
                terkunci={terkunci}
                financeSaja={financeSaja}
                onLanjut={() => setTahapManual(2)}
              />
            )}

            {tahapTerbuka === 2 && (
              <Tahap2BonusPotongan
                baris={baris}
                keluar={keluar}
                pencairanCuti={pencairanCuti}
                itemDari={itemDari}
                ubahItem={ubahItem}
                itemKru={itemKru}
                setItemKru={setItemKru}
                itemJenis={itemJenis}
                setItemJenis={setItemJenis}
                itemNama={itemNama}
                setItemNama={setItemNama}
                itemNominal={itemNominal}
                setItemNominal={setItemNominal}
                tambahItem={tambahItem}
                terkunci={terkunci}
                financeSaja={financeSaja}
                rp={rpAman}
                hariRaya={hariRayaAktif}
                setHariRaya={setHariRaya}
                thrHMinus={pengaturanQ.data.thrHMinus}
                onLanjut={() => setTahapManual(3)}
              />
            )}

            {tahapTerbuka === 3 && (
              <Tahap3SusunDraf
                run={run}
                baris={baris}
                susun={mintaSusun}
                ekspor={ekspor}
                sibuk={sibuk}
                eksporSibuk={eksporSibuk}
                perluSusun={perluSusun}
                terkunci={terkunci}
                financeSaja={financeSaja}
                berubah={berubah}
                rp={rpAman}
                rpKurang={rpKurangAman}
                kodeKomponenUnik={kodeKomponenUnik}
                adaTunjanganJabatan={adaTunjanganJabatan}
                adaTransportMakan={adaTransportMakan}
                adaTunjanganKehadiran={adaTunjanganKehadiran}
                adaUangMakan={adaUangMakan}
                adaLembur={adaLembur}
                adaThr={adaThr}
                adaKlaim={adaKlaim}
                adaRapel={adaRapel}
                adaBonus={adaBonus}
                adaPajak={adaPajak}
                adaBpjs={adaBpjs}
                adaPotonganLain={adaPotonganLain}
                adaDenda={adaDenda}
                onLanjut={() => setTahapManual(4)}
              />
            )}

            {tahapTerbuka === 4 && (
              <Tahap4Persetujuan
                run={run}
                setujui={setujui}
                bukaKembalikan={() => setTanyaKembali(true)}
                bolehKembalikan={bolehKembalikan}
                sibuk={sibuk}
                perluSusun={perluSusun}
                terkunci={terkunci}
                prasyarat={prasyarat}
                tautanPrasyarat={TAUTAN_PRASYARAT}
                rp={rpAman}
                onLanjut={() => setTahapManual(5)}
              />
            )}

            {tahapTerbuka === 5 && (
              <>
                <Tahap6Bayar
                  bulan={bulan}
                  rekeningTampil={nominalTampil}
                  run={run}
                  baris={baris}
                  terkunci={terkunci}
                  financeSaja={financeSaja}
                  unduhBank={unduhBank}
                  ekspor={ekspor}
                  eksporSibuk={eksporSibuk}
                  rapelKru={rapelKru}
                  setRapelKru={setRapelKru}
                  rapelNominal={rapelNominal}
                  setRapelNominal={setRapelNominal}
                  kirimRapel={kirimRapel}
                  sibuk={sibuk}
                  rp={rpAman}
                />
              </>
            )}
          </>
        )}
      </StatusAsync>

      {/* Dialog Kembalikan Draf ke HR */}
      <LembarTolak
        terbuka={tanyaKembali}
        judul={`Kembalikan draf ${namaBulan(bulan)} ke HR?`}
        penjelasan="Semua persetujuan (HR, Finance, Owner) dihapus dan draf kembali ke HR. Persetujuan harus diulang setelah HR menyusun ulang."
        sibuk={sibuk}
        tutup={() => {
          if (!sibuk) setTanyaKembali(false);
        }}
        kirim={(catatan) => {
          if (catatan !== '') void kembalikanDraf(catatan);
        }}
        label="Catatan untuk HR"
        placeholder="Contoh: tunjangan transport belum masuk"
        teksKirim="Kembalikan"
      />

      {/* Konfirmasi persetujuan terakhir: menyetujui berarti mengunci */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={tanyaSetuju !== null}
        tutup={() => {
          if (!sibuk) setTanyaSetuju(null);
        }}
        judul="Setujui dan kunci gaji?"
        sibuk={sibuk}
      >
        <KonfirmasiBuang
          judul={`Setujui dan kunci gaji ${namaBulan(bulan)}?`}
          deskripsi={`Ini persetujuan terakhir. Begitu disimpan, gaji ${namaBulan(bulan)} langsung terkunci: slip dan file bank dibekukan, absensi bulan itu ditutup, dan tidak bisa dibatalkan. Koreksi sesudahnya hanya lewat rapel di gaji bulan berikutnya.`}
          teksLanjut="Kembali"
          teksBuang={sibuk ? 'Mengunci…' : `Setujui sebagai ${tanyaSetuju ? LABEL_PERAN[tanyaSetuju] : ''} dan kunci`}
          lanjut={() => setTanyaSetuju(null)}
          buang={() => {
            if (tanyaSetuju) void kirimSetuju(tanyaSetuju);
          }}
          sibuk={sibuk}
        />
      </LembarBawah>

      {/* Peringatan susun ulang saat persetujuan sudah ada */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={tanyaSusun}
        tutup={() => {
          if (!sibuk) setTanyaSusun(false);
        }}
        judul="Susun ulang draf?"
        sibuk={sibuk}
      >
        <KonfirmasiBuang
          judul={`Susun ulang draf ${namaBulan(bulan)}?`}
          deskripsi={`Draf ini sudah disetujui ${run ? URUTAN_PERAN.filter((p) => run.persetujuan[p] !== null).map((p) => LABEL_PERAN[p]).join(' dan ') : ''}. Kalau angkanya berubah setelah disusun ulang, semua persetujuan dihapus dan HR, Finance, dan Owner harus menyetujui lagi. Kalau angkanya sama, persetujuan tetap.`}
          teksLanjut="Batal"
          teksBuang={sibuk ? 'Menyusun…' : 'Susun ulang'}
          lanjut={() => setTanyaSusun(false)}
          buang={() => void susun()}
          sibuk={sibuk}
        />
      </LembarBawah>
    </div>
  );
}
