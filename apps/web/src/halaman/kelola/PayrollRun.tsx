import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Bank, Download, FileText, Lock } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { KonfirmasiBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import {
  bacaRun,
  kembalikanRun,
  kunciRun,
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
import { useQueryAman } from '../../lib/query-aman';
import { labelTanggalPanjang } from '../../lib/tanggal-wib';
import { useToday } from '../../lib/today';
import { LembarTolak } from './LembarTolak';

// Payroll run: HR drafts, Finance approves, the owner locks. Every figure comes
// from the server. Opening the screen only reads; a draft is written when HR
// presses Susun draf, so looking at a month can never void its approval.
// Finance-only users get the same figures read-only plus approve/return.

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

// Gajian tanggal 5 mengerjakan bulan lalu, so the screen opens there.
function bulanLalu(): string {
  const k = new Date();
  k.setDate(1);
  k.setMonth(k.getMonth() - 1);
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

/** A deduction cell never shows minus zero: zero is plain Rp0. */
const rpKurang = (n: number): string => (Math.round(n) > 0 ? `−${rp(n)}` : rp(0));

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
export function barisSusun(run: RunBaca, ubahan: Record<string, Partial<KehadiranBaris>>, kembali: ReadonlySet<string> = new Set(), item: Record<string, ItemKru> = {}): MasukanBaris[] {
  const keluar: MasukanBaris[] = [];
  for (const b of run.baris) {
    const u = ubahan[b.kru] ?? {};
    const m = run.masukan.baris.find((x) => x.user_id === b.kru);
    const baris: MasukanBaris = { user_id: b.kru };
    for (const [kunci, kolom] of Object.entries(PETA_MASUKAN) as [keyof typeof PETA_MASUKAN, (typeof PETA_MASUKAN)[keyof typeof PETA_MASUKAN]][]) {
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
  if ((r.hari_bulan ?? 0) > 0 && (r.hari_aktif ?? 0) < (r.hari_bulan ?? 0)) teks.unshift(`aktif ${r.hari_aktif ?? 0} dari ${r.hari_bulan} hari`);
  if (b.uangMakan > 0) teks.push(`uang makan ${rp(b.uangMakan)} (${b.hariMakan} hari)`);
  return teks.join(' · ');
}

const KOLOM_HADIR: { kunci: keyof typeof PETA_MASUKAN; label: string }[] = [
  { kunci: 'hariKerja', label: 'Hari kerja' },
  { kunci: 'hadir', label: 'Hadir' },
  { kunci: 'hariDibayar', label: 'Dibayar' },
  { kunci: 'alpa', label: 'Alpa' },
  { kunci: 'telat', label: 'Telat' },
  { kunci: 'masaKerja', label: 'Masa kerja' },
];

const TAUTAN_PRASYARAT: Record<string, string> = {
  ketukan_menunggu: '/kelola/keputusan?jenis=absen',
  pengajuan_menunggu: '/kelola/keputusan?jenis=pengajuan',
  koreksi_menunggu: '/kelola/keputusan?jenis=koreksi',
  ubah_shift_menunggu: '/kelola/keputusan?jenis=ubah',
  lembur_klaim_menunggu: '/kelola/payroll/lembur',
  tanpa_struktur: '/kelola/payroll/struktur',
};

const LABEL_SUMBER: Record<BarisRun['sumberHadir'], { teks: string; varian: 'netral' | 'info' | 'tolak' }> = {
  absensi: { teks: 'Absensi', varian: 'netral' },
  manual: { teks: 'Diubah HR', varian: 'info' },
  bawaan: { teks: 'Tanpa jadwal', varian: 'tolak' },
  keluar: { teks: 'Sudah keluar', varian: 'netral' },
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

export function PayrollRun() {
  const [cari] = useSearchParams();
  const [bulan, setBulan] = useState(() => {
    const q = cari.get('bulan') ?? '';
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : bulanLalu();
  });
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
  const [tanyaKunci, setTanyaKunci] = useState(false);
  const [tanyaKembali, setTanyaKembali] = useState(false);
  const [rapelKru, setRapelKru] = useState('');
  const [rapelNominal, setRapelNominal] = useState('');
  const daring = useDaring();
  const today = useToday();
  // HR and the owner keep the drafting controls; Finance-only users only get
  // the figures, approve and return.
  const financeSaja = today.data?.bolehFinance === true && today.data.lingkup !== 'semua';

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const runQ = useQueryAman(['payroll-run', bulan], () => bacaRun(bulan));

  const run = runQ.data ?? null;
  const nilai = (b: BarisRun): KehadiranBaris => ({ ...(run ? nilaiServer(run, b) : {} as KehadiranBaris), ...ubahan[b.kru] });
  const hariRayaAktif = hariRaya ?? run?.masukan.hari_raya ?? '';
  const terkunci = run?.status === 'TERKUNCI';
  const berubah = Object.keys(ubahan).length > 0 || Object.keys(itemUbah).length > 0 || kembali.size > 0 || (hariRaya !== null && hariRaya !== (run?.masukan.hari_raya ?? ''));
  const prasyarat = run?.prasyarat ?? [];

  const gantiBulan = (v: string) => {
    setBulan(v);
    setUbahan({});
    setKembali(new Set());
    setItemUbah({});
    setHariRaya(null);
    setSalah('');
    setOk('');
  };

  const itemDari = (kru: string): ItemKru => itemUbah[kru] ?? (run ? itemServer(run, kru) : { tambahan: [], potongan: [] });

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
      const tadinyaSetuju = run.disetujui_finance;
      const hasil = await susunRun(bulan, { hari_raya: hariRayaAktif === '' ? null : hariRayaAktif, baris: barisSusun(run, ubahan, kembali, itemUbah) });
      setUbahan({});
      setKembali(new Set());
      setItemUbah({});
      setHariRaya(null);
      return tadinyaSetuju && !hasil.disetujui_finance
        ? 'Draf disusun. Angkanya berubah, jadi persetujuan Finance gugur dan perlu diulang.'
        : 'Draf disusun.';
    }, 'Gagal menyusun draf.');

  const setujui = () =>
    jalankan(async () => {
      const hasil = await setujuRun(bulan);
      return `Persetujuan tercatat oleh ${hasil.disetujui_finance_oleh}.`;
    }, 'Gagal menyimpan persetujuan.');

  const kembalikanDraf = (catatan: string) =>
    jalankan(async () => {
      const hasil = await kembalikanRun(bulan, catatan);
      setTanyaKembali(false);
      return `Draf dikembalikan ke HR. Catatan: ${hasil.catatan_finance}.`;
    }, 'Gagal mengembalikan draf.');

  const kunci = () =>
    jalankan(async () => {
      const hasil = await kunciRun(bulan);
      setTanyaKunci(false);
      return `Run ${hasil.bulan} terkunci oleh ${hasil.kunci_oleh}.`;
    }, 'Gagal mengunci run.');

  const kirimRapel = () =>
    jalankan(async () => {
      const selisih = Math.round(Number(rapelNominal));
      if (rapelKru === '' || !Number.isFinite(selisih) || selisih === 0) throw new Error('Pilih kru dan isi selisih selain nol.');
      const hasil = await rapelRun(bulan, { user_id: rapelKru, selisih });
      setRapelKru('');
      setRapelNominal('');
      return `Rapel ${rp(hasil.selisih)} dibayar di run ${hasil.bulanTarget}.`;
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
        const lembar = run.baris.map(({ kru, nama, bank, rekening, slip, tambahan, potonganLain }) => ({ kru, nama, bank, rekening, ...slip, bonus: jumlah(tambahan), potonganLain: jumlah(potonganLain) }));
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

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Run payroll</h1>
        <StatusAsync
          status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan payroll."
          cobaLagi={() => pengaturanQ.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const lencana = terkunci
    ? { varian: 'sukses' as const, teks: 'Terkunci' }
    : run?.status === 'REVIEW'
      ? { varian: 'info' as const, teks: 'Disetujui Finance' }
      : run?.status === 'DRAF'
        ? { varian: 'tunggu' as const, teks: 'Draf' }
        : { varian: 'netral' as const, teks: 'Belum disusun' };

  const baris = run?.baris ?? [];
  // A slip table only earns its width: a column that is zero for every row
  // stays hidden, except Pokok and THP which always anchor the row.
  const kodeKomponenUnik = ambilKodeKomponen(baris);

  const adaBarisTanpaKomponen = baris.some((b) => !b.komponen || b.komponen.length === 0);
  const adaTunjanganJabatan = adaBarisTanpaKomponen && baris.some((b) => (!b.komponen || b.komponen.length === 0) && b.slip.tunjanganJabatan > 0);
  const adaTransportMakan = adaBarisTanpaKomponen && baris.some((b) => (!b.komponen || b.komponen.length === 0) && b.slip.transportMakan > 0);
  const adaTunjanganKehadiran = adaBarisTanpaKomponen && baris.some((b) => (!b.komponen || b.komponen.length === 0) && b.slip.tunjanganKehadiran > 0);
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
  const tanpaJadwal = baris.filter((b) => b.sumberHadir === 'bawaan').length;
  const belumLewat = baris.some((b) => (b.rincianHadir.akan_datang ?? 0) > 0);
  const perluSusun = !run || run.status === 'BELUM' || run.draf_berubah || berubah;
  const alasanKunci = perluSusun
    ? 'Susun draf dulu supaya angkanya tersimpan.'
    : run.status !== 'REVIEW'
      ? 'Minta Finance menyetujui draf dulu.'
      : '';

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Run payroll" className={cardVariants({ variant: 'kuning' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Lock size={18} aria-hidden /> {financeSaja ? 'Finance memeriksa - pemilik kunci' : 'HR susun - Finance setuju - pemilik kunci'}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-[26px] font-semibold tracking-tight text-ink">Run payroll</h1>
          <Badge variant={lencana.varian}>{lencana.teks}</Badge>
        </div>
        {!financeSaja && (
          <p className="mt-1 max-w-prose text-sm text-steel">
            THR proporsional ikut bila bulan run dalam H-{pengaturanQ.data.thrHMinus} Hari Raya, atau isi nominal per kru.
          </p>
        )}
        <p className="mt-3 text-sm text-steel">
          Total THP {baris.length > 0 ? <span className="text-[24px] font-semibold tracking-tight text-ink">{rp(run?.total_thp ?? 0)}</span> : <span className="font-medium text-ink">belum ada baris</span>}
          {baris.length > 0 && <span> · {baris.length} kru</span>}
        </p>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Periode" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Periode
            <Input type="month" value={bulan} onChange={(e) => gantiBulan(e.target.value)} />
          </Label>
          {!financeSaja && (
            <Label>
              Hari Raya (untuk THR otomatis)
              <Input type="date" value={hariRayaAktif} onChange={(e) => setHariRaya(e.target.value)} disabled={terkunci} />
              <span className="text-xs font-normal text-steel">Dibayar H-{pengaturanQ.data.thrHMinus}; kosong berarti tanpa THR otomatis.</span>
            </Label>
          )}
        </CardContent>
        {(run?.peringatan.tanpaStruktur.length ?? 0) > 0 && !terkunci && (
          <div role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            <p>{run?.peringatan.tanpaStruktur.length} karyawan belum punya struktur gaji, jadi tidak ikut run ini:</p>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-normal">
              {run?.peringatan.tanpaStruktur.map((o) => (
                <li key={o.user_id}>
                  <Link className="underline" to={`/kelola/payroll/struktur?id=${encodeURIComponent(o.user_id)}`}>{o.nama}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {(run?.peringatan.pergantianGaji.length ?? 0) > 0 && !terkunci && (
          <div role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            <p>{run?.peringatan.pergantianGaji.length} karyawan berganti gaji bulan ini, tetapi harinya tidak bisa dibagi per tanggal:</p>
            <ul className="mt-1 flex flex-col gap-1 font-normal">
              {run?.peringatan.pergantianGaji.map((o) => (
                <li key={o.user_id}>
                  <span className="font-medium">{o.nama}.</span> {o.pesan}
                </li>
              ))}
            </ul>
          </div>
        )}
        {tanpaJadwal > 0 && (
          <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            {tanpaJadwal} kru tidak punya jadwal bulan ini, jadi dihitung penuh selama masa kerjanya. Periksa rosternya atau isi manual.
          </p>
        )}
        {belumLewat && !terkunci && (
          <p className="mt-2 text-sm text-steel">Bulan ini belum selesai. Hari yang belum lewat dihitung dibayar sampai absensinya masuk.</p>
        )}
        {run?.draf_berubah && !berubah && (
          <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            Data bulan ini berubah sejak draf disusun, misalnya struktur gaji, lembur, atau klaim. Susun ulang sebelum dikunci.
          </p>
        )}
      </section>

      <StatusAsync
        status={runQ.isPending ? 'memuat' : runQ.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah="Gagal memuat run payroll."
        cobaLagi={() => runQ.refetch()}
        offline={!daring}
      >
        {() => (
          <>
            {!terkunci && !financeSaja && baris.length > 0 && (
              <section aria-label="Kehadiran dan THR per kru" className={cardVariants()}>
                <CardTitle>Kehadiran &amp; THR per kru</CardTitle>
                <p className="mt-1 text-sm text-steel">Angka diambil dari absensi, cuti, dan izin. Pada isian Dibayar, isi 0 untuk unpaid training saat mundur di minggu pertama. Ubah hanya bila perlu, lalu Susun draf.</p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[860px] border-collapse text-sm">
                    <thead>
                      <tr className="text-left text-steel">
                        <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                        {KOLOM_HADIR.map((k) => (
                          <th key={k.kunci} scope="col" className="py-1 pr-2 text-right font-medium">{k.label}</th>
                        ))}
                        <th scope="col" className="py-1 pr-2 text-right font-medium">THR manual (Rp)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baris.map((b) => (
                        <tr key={b.kru} className="border-t border-hairline-soft text-ink">
                          <td className="py-1 pr-2">
                            <span className="flex flex-wrap items-center gap-2">
                              {b.nama}
                              <Badge variant={LABEL_SUMBER[b.sumberHadir].varian}>{LABEL_SUMBER[b.sumberHadir].teks}</Badge>
                              {b.pergantianGaji && <Badge variant="info">Gaji berubah mulai {labelTanggalPanjang(b.pergantianGaji.tanggal)}</Badge>}
                              {b.pergantianTertahan && <Badge variant="tolak">Gaji lama sebulan penuh</Badge>}
                              {(b.sumberHadir === 'manual' || ubahan[b.kru]) && !kembali.has(b.kru) && (
                                <Button variant="link" size="sm" onClick={() => pakaiAbsensi(b.kru)}>Pakai absensi</Button>
                              )}
                            </span>
                            {ringkasRincian(b) !== '' && <span className="mt-0.5 block text-xs text-steel">{ringkasRincian(b)}</span>}
                          </td>
                          {KOLOM_HADIR.map((k) => (
                            <td key={k.kunci} className="py-1 pr-2 text-right">
                              <Input
                                type="number"
                                min={0}
                                className="ml-auto w-20 text-right"
                                value={nilai(b)[k.kunci]}
                                onChange={(e) => ubahHadir(b.kru, { [k.kunci]: Math.max(0, Number(e.target.value) || 0) })}
                                aria-label={`${k.label} ${b.nama}`}
                                title={k.kunci === 'hariDibayar' ? 'Isi 0 untuk unpaid training saat mundur di minggu pertama' : undefined}
                              />
                            </td>
                          ))}
                          <td className="py-1 pr-2 text-right">
                            <Input
                              inputMode="numeric"
                              className="ml-auto w-28 text-right"
                              value={nilai(b).thrManual}
                              onChange={(e) => ubahHadir(b.kru, { thrManual: e.target.value.replace(/[^0-9]/g, '') })}
                              aria-label={`THR manual ${b.nama}`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {!terkunci && !financeSaja && keluar.length > 0 && (
              <section aria-label="Karyawan keluar bulan ini" className={cardVariants()}>
                <CardTitle>Karyawan keluar bulan ini</CardTitle>
                <p className="mt-1 text-sm text-steel">Gaji akhir mengikuti hari kerjanya sampai tanggal keluar. Kompensasi sisa cuti hanya dibayar kalau ditambahkan di sini; saldonya terpotong saat run dikunci.</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {keluar.map((k) => {
                    const adaBaris = baris.some((b) => b.kru === k.userId);
                    const sudah = itemDari(k.userId).tambahan.some((t) => (t.kompensasi_cuti_hari ?? 0) > 0);
                    return (
                      <li key={k.userId} className="flex flex-col gap-2 rounded-2xl border border-hairline-soft p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-sm text-ink">
                          <p className="font-semibold">{k.nama} · keluar {k.tanggalKeluar}</p>
                          <p className="text-steel">
                            {k.sisaCuti > 0 ? `Sisa cuti ${k.sisaCuti} hari × ${rp(k.upahHarian)} = ${rp(k.usulanKompensasi)}` : 'Tidak ada sisa cuti.'}
                          </p>
                        </div>
                        {sudah ? (
                          <Badge variant="sukses">Kompensasi ditambahkan</Badge>
                        ) : k.sisaCuti > 0 && (
                          adaBaris ? (
                            <Button size="sm" variant="outline" onClick={() => ubahItem(k.userId, 'tambahan', [...itemDari(k.userId).tambahan, { nama: `Kompensasi sisa cuti (${k.sisaCuti} hari)`, nominal: k.usulanKompensasi, kompensasi_cuti_hari: k.sisaCuti }])}>
                              Tambahkan kompensasi
                            </Button>
                          ) : (
                            <Link className="text-sm underline" to={`/kelola/payroll/struktur?id=${encodeURIComponent(k.userId)}`}>Isi struktur gajinya dulu</Link>
                          )
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {!terkunci && !financeSaja && baris.length > 0 && (
              <section aria-label="Bonus dan potongan" className={cardVariants()}>
                <CardTitle>Bonus dan potongan</CardTitle>
                <p className="mt-1 text-sm text-steel">Hanya untuk bulan ini. Service charge diisi di sini per bulan. Masuk ke slip setelah Susun draf.</p>
                <CardContent className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-[1fr_140px_1fr_140px_auto] md:items-end">
                  <Label>
                    Kru
                    <NativeSelect value={itemKru} onChange={(e) => setItemKru(e.target.value)} aria-label="Kru bonus atau potongan">
                      <option value="">Pilih kru</option>
                      {baris.map((b) => <option key={b.kru} value={b.kru}>{b.nama}</option>)}
                    </NativeSelect>
                  </Label>
                  <Label>
                    Jenis
                    <NativeSelect value={itemJenis} onChange={(e) => setItemJenis(e.target.value as keyof ItemKru)} aria-label="Jenis">
                      <option value="tambahan">Bonus</option>
                      <option value="potongan">Potongan</option>
                    </NativeSelect>
                  </Label>
                  <Label>
                    Keterangan
                    <Input value={itemNama} maxLength={64} onChange={(e) => setItemNama(e.target.value)} placeholder="Contoh: Bonus event" />
                  </Label>
                  <Label>
                    Nominal (Rp)
                    <Input inputMode="numeric" value={itemNominal} onChange={(e) => setItemNominal(e.target.value.replace(/[^0-9]/g, ''))} />
                  </Label>
                  <Button variant="outline" onClick={tambahItem}>Tambah</Button>
                </CardContent>
                {baris.some((b) => itemDari(b.kru).tambahan.length + itemDari(b.kru).potongan.length > 0) && (
                  <ul className="mt-3 flex flex-col gap-1 text-sm text-ink">
                    {baris.flatMap((b) => (['tambahan', 'potongan'] as const).flatMap((jenis) => itemDari(b.kru)[jenis].map((it, i) => (
                      <li key={`${b.kru}-${jenis}-${i}`} className="flex items-center justify-between gap-2 border-t border-hairline-soft py-1">
                        <span>{b.nama} · {it.nama}</span>
                        <span className="flex items-center gap-2">
                          <span className="font-medium">{jenis === 'potongan' ? '−' : '+'}{rp(it.nominal)}</span>
                          <Button size="sm" variant="link" aria-label={`Hapus ${it.nama} ${b.nama}`} onClick={() => ubahItem(b.kru, jenis, itemDari(b.kru)[jenis].filter((_, x) => x !== i))}>Hapus</Button>
                        </span>
                      </li>
                    ))))}
                  </ul>
                )}
              </section>
            )}

            <section aria-label="Slip gaji" className={cardVariants()}>
              <CardTitle>Slip gaji · {terkunci ? 'terkunci' : 'draf'}</CardTitle>
              {baris.length === 0 ? (
                <p className="mt-2 text-sm text-steel">{financeSaja ? 'Belum ada draf untuk bulan ini.' : 'Belum ada data. Mulai dari mengisi struktur gaji di layar Struktur gaji.'}</p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[880px] border-collapse text-sm">
                    <thead>
                      <tr className="text-left text-steel">
                        <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Pokok</th>
                        {kodeKomponenUnik.map((k) => (
                          <th key={k.kode} scope="col" className="py-1 pr-2 text-right font-medium">{k.nama}</th>
                        ))}
                        {adaTunjanganJabatan && <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. jabatan</th>}
                        {adaTransportMakan && <th scope="col" className="py-1 pr-2 text-right font-medium">Transport + makan</th>}
                        {adaTunjanganKehadiran && <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. kehadiran</th>}
                        {adaUangMakan && <th scope="col" className="py-1 pr-2 text-right font-medium">Uang makan</th>}
                        {adaLembur && <th scope="col" className="py-1 pr-2 text-right font-medium">Lembur</th>}
                        {adaThr && <th scope="col" className="py-1 pr-2 text-right font-medium">THR</th>}
                        {adaKlaim && <th scope="col" className="py-1 pr-2 text-right font-medium">Klaim</th>}
                        {adaRapel && <th scope="col" className="py-1 pr-2 text-right font-medium">Rapel</th>}
                        {adaBonus && <th scope="col" className="py-1 pr-2 text-right font-medium">Bonus</th>}
                        {adaPajak && <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. pajak</th>}
                        {adaPajak && <th scope="col" className="py-1 pr-2 text-right font-medium">PPh TER</th>}
                        {adaBpjs && <th scope="col" className="py-1 pr-2 text-right font-medium">BPJS kry.</th>}
                        {adaPotonganLain && <th scope="col" className="py-1 pr-2 text-right font-medium">Potongan</th>}
                        {adaDenda && <th scope="col" className="py-1 pr-2 text-right font-medium">Denda</th>}
                        <th scope="col" className="py-1 pr-2 text-right font-medium">THP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baris.map((b) => {
                        const { kru, nama, slip, tambahan, potonganLain, komponen, uangMakan } = b;
                        const punyaKomponen = Array.isArray(komponen) && komponen.length > 0;
                        return (
                          <tr key={kru} className="border-t border-hairline-soft text-ink">
                            <td className="py-1 pr-2">
                              <span className="flex flex-wrap items-center gap-2">
                                {nama}
                                {terkunci && (
                                  <Link
                                    className="text-xs underline"
                                    to={`/kelola/payroll/slip/${encodeURIComponent(kru)}?bulan=${encodeURIComponent(run?.bulan ?? bulan)}`}
                                    aria-label={`Lihat slip ${nama}`}
                                  >
                                    Lihat slip
                                  </Link>
                                )}
                              </span>
                            </td>
                            <td className="py-1 pr-2 text-right">{rp(slip.pokok)}</td>
                            {kodeKomponenUnik.map((k) => {
                              const itemK = komponen?.find((x) => x.kode === k.kode);
                              return (
                                <td key={k.kode} className="py-1 pr-2 text-right">{rp(itemK?.nilai ?? 0)}</td>
                              );
                            })}
                            {adaTunjanganJabatan && <td className="py-1 pr-2 text-right">{rp(punyaKomponen ? 0 : slip.tunjanganJabatan)}</td>}
                            {adaTransportMakan && <td className="py-1 pr-2 text-right">{rp(punyaKomponen ? 0 : slip.transportMakan)}</td>}
                            {adaTunjanganKehadiran && <td className="py-1 pr-2 text-right">{rp(punyaKomponen ? 0 : slip.tunjanganKehadiran)}</td>}
                            {adaUangMakan && <td className="py-1 pr-2 text-right">{rp(uangMakan)}</td>}
                            {adaLembur && <td className="py-1 pr-2 text-right">{rp(slip.lembur)}</td>}
                            {adaThr && <td className="py-1 pr-2 text-right">{rp(slip.thr)}</td>}
                            {adaKlaim && <td className="py-1 pr-2 text-right">{rp(slip.klaim)}</td>}
                            {adaRapel && <td className="py-1 pr-2 text-right">{rp(slip.rapel)}</td>}
                            {adaBonus && <td className="py-1 pr-2 text-right">{rp(tambahan.reduce((n, t) => n + t.nominal, 0))}</td>}
                            {adaPajak && <td className="py-1 pr-2 text-right">{rp(slip.tunjanganPajak)}</td>}
                            {adaPajak && <td className="py-1 pr-2 text-right">{rp(slip.pphTer)}</td>}
                            {adaBpjs && <td className="py-1 pr-2 text-right">{rpKurang(slip.bpjsKaryawan.total)}</td>}
                            {adaPotonganLain && <td className="py-1 pr-2 text-right">{rpKurang(potonganLain.reduce((n, p) => n + p.nominal, 0))}</td>}
                            {adaDenda && <td className="py-1 pr-2 text-right">{rpKurang(slip.dendaTelat + slip.dendaAlpa)}</td>}
                            <td className="py-1 pr-2 text-right font-semibold">{rp(slip.thp)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {!terkunci && !financeSaja && (
                  <Button onClick={() => void susun()} disabled={sibuk || baris.length === 0} variant={perluSusun ? 'default' : 'outline'}>
                    <FileText size={18} aria-hidden /> Susun draf
                  </Button>
                )}
                <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk || baris.length === 0}>
                  <Download size={18} aria-hidden /> {eksporSibuk ? 'Mengekspor…' : terkunci ? 'Ekspor Excel' : 'Ekspor Excel draf'}
                </Button>
                {terkunci && (
                  <Button variant="outline" onClick={() => void unduhBank()} disabled={eksporSibuk}>
                    <Bank size={18} aria-hidden /> Unduh file bank
                  </Button>
                )}
              </div>
            </section>

            {!terkunci && baris.length > 0 && (
              <section aria-label="Persetujuan" className={cardVariants()}>
                <CardTitle>Persetujuan</CardTitle>
                <p className="mt-1 text-sm text-steel">
                  {run?.disetujui_finance
                    ? `Disetujui Finance oleh ${run.disetujui_finance_oleh}.`
                    : financeSaja
                      ? 'Periksa angka draf, lalu setujui atau kembalikan ke HR dengan catatan.'
                      : run?.status === 'DRAF' && !run.draf_berubah
                        ? 'Menunggu Finance memeriksa draf.'
                        : 'Finance memeriksa draf yang sudah disusun, lalu pemilik mengunci.'}
                </p>
                {(run?.catatan_finance ?? '') !== '' && (
                  <p role="alert" className="mt-2 rounded-lg border border-hairline-soft bg-rose-light px-3 py-2 text-sm font-medium text-coral-dark">
                    Catatan Finance: {run?.catatan_finance}
                  </p>
                )}
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  {financeSaja ? (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => void setujui()}
                        disabled={sibuk || perluSusun || run?.disetujui_finance === true}
                      >
                        Setujui draf
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setTanyaKembali(true)}
                        disabled={sibuk || !run || run.status === 'BELUM'}
                      >
                        Kembalikan ke HR
                      </Button>
                    </>
                  ) : (
                    <Button onClick={() => setTanyaKunci(true)} disabled={sibuk || alasanKunci !== '' || prasyarat.length > 0}>
                      <Lock size={18} aria-hidden /> Kunci run
                    </Button>
                  )}
                </div>
                {!financeSaja && alasanKunci !== '' && <p className="mt-2 text-sm text-steel">{alasanKunci}</p>}
                {!financeSaja && prasyarat.length > 0 && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-ink">Sebelum bisa dikunci:</p>
                    <ul className="mt-1 flex flex-col gap-1 text-sm text-coral-dark">
                      {prasyarat.map((b) => (
                        <li key={b.kode}>
                          {TAUTAN_PRASYARAT[b.kode] ? <Link className="underline" to={TAUTAN_PRASYARAT[b.kode] ?? ''}>{b.pesan}</Link> : b.pesan}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {terkunci && !financeSaja && baris.length > 0 && (
              <section aria-label="Rapel koreksi" className={cardVariants()}>
                <CardTitle>Rapel koreksi</CardTitle>
                <p className="mt-1 text-sm text-steel">Run terkunci tidak berubah. Selisih (positif kurang bayar, negatif lebih bayar) dibayar di run berikutnya.</p>
                <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Label>
                    Kru
                    <NativeSelect value={rapelKru} onChange={(e) => setRapelKru(e.target.value)} aria-label="Kru rapel">
                      <option value="">Pilih kru</option>
                      {baris.map((b) => (
                        <option key={b.kru} value={b.kru}>{b.nama}</option>
                      ))}
                    </NativeSelect>
                  </Label>
                  <Label>
                    Selisih (Rp, bisa negatif)
                    <Input inputMode="numeric" value={rapelNominal} onChange={(e) => setRapelNominal(e.target.value)} placeholder="Contoh: 50000 atau -20000" />
                  </Label>
                </CardContent>
                <div className="mt-2">
                  <Button size="sm" onClick={() => void kirimRapel()} disabled={sibuk}>
                    Kirim rapel
                  </Button>
                </div>
              </section>
            )}
          </>
        )}
      </StatusAsync>

      <LembarTolak
        terbuka={tanyaKembali}
        judul={`Kembalikan draf ${bulan} ke HR?`}
        sibuk={sibuk}
        tutup={() => { if (!sibuk) setTanyaKembali(false); }}
        kirim={(catatan) => { if (catatan !== '') void kembalikanDraf(catatan); }}
        label="Catatan untuk HR"
        placeholder="Contoh: tunjangan transport belum masuk"
        teksKirim="Kembalikan"
      />

      {/* Lock sheet: the backdrop never closes it and sibuk blocks Escape + X,
          so a double tap cannot lock twice. */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={tanyaKunci}
        tutup={() => { if (!sibuk) setTanyaKunci(false); }}
        judul="Kunci run?"
        sibuk={sibuk}
      >
        <KonfirmasiBuang
          judul={`Kunci run ${bulan}?`}
          deskripsi="Mengunci run membekukan slip dan absensi bulan ini. Setelah itu absensi bulan ini tidak bisa diubah; koreksi gaji dicatat sebagai rapel bulan berikutnya."
          teksLanjut="Kembali"
          teksBuang={sibuk ? 'Mengunci…' : 'Kunci run'}
          lanjut={() => setTanyaKunci(false)}
          buang={() => void kunci()}
          sibuk={sibuk}
        />
      </LembarBawah>
    </div>
  );
}
