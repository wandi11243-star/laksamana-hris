import { useMemo, useState } from 'react';
import { Bank, Download, Lock } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { KonfirmasiBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { daftarKlaim } from '../../lib/klaim/aturan';
import { daftarLembur } from '../../lib/lembur/aturan';
import { bacaBeku, simpanBeku } from '../../lib/payroll-store/beku';
import { eksporBank, namaFileBank, type BarisBank } from '../../lib/payroll/bank';
import { hitungGaji, type SlipHitung } from '../../lib/payroll/hitung';
import { getPengaturan } from '../../lib/payroll-store/pengaturan';
import {
  ambilAuditPayroll,
  ambilRun,
  ambilStruktur,
  daftarAntrean,
  daftarStrukturId,
  kunciIdempotenBaru,
  kunciRun,
  simpanSlip,
  strukturDummy,
  tambahAuditPayroll,
  tambahRapel,
  totalRapel,
} from '../../lib/payroll-store/simpan';
import {
  kunciRunServer,
  rapelRunServer,
  setujuRunServer,
  susunRunServer,
} from '../../lib/payroll-api';
import { useQueryAman } from '../../lib/query-aman';
import { bacaMeta } from './PayrollStruktur';

// Draft payroll run (Task 6): HR drafts from salary structures plus the
// approved overtime/claims of Tasks 4–5, Finance reviews (checkbox + name),
// then the owner locks. Locking reuses kunciRun (queue must be empty) and
// tambahRapel (locked history is never edited) from Task 2.

export interface BarisSlip {
  kru: string;
  nama: string;
  bank: string;
  rekening: string;
  slip: SlipHitung;
  lemburJam: number;
  klaim: number;
  rapel: number;
  masaKerja: number;
  /** Whether this row carries THR (auto-window or manual toggle). */
  mauThr: boolean;
  kehadiran: KehadiranKru;
}

export interface KehadiranKru {
  hadir: number;
  hariKerja: number;
  alpa: number;
  sakit: number;
  telat: number;
}

export const KEHADIRAN_AWAL: KehadiranKru = { hadir: 26, hariKerja: 26, alpa: 0, sakit: 0, telat: 0 };

// TODO (follow-up): tarik kehadiran otomatis dari absensi/roster per kru —
// hari ini HR mengetiknya per baris di layar run (default 26/26). Lihat
// docs/paralel-talenta.md "Tindak lanjut".
function kehadiranAman(k: Partial<KehadiranKru> | undefined): KehadiranKru {
  const bulat = (v: unknown, d: number): number => {
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : d;
    return Math.max(0, n);
  };
  const hariKerja = Math.max(1, bulat(k?.hariKerja, 26));
  return {
    hadir: Math.min(hariKerja, bulat(k?.hadir, 26)),
    hariKerja,
    alpa: bulat(k?.alpa, 0),
    sakit: bulat(k?.sakit, 0),
    telat: bulat(k?.telat, 0),
  };
}

export interface OpsiSusun {
  sertakanThr?: boolean;
  masaKerjaBulan?: number;
  /** Attendance per crew (C2): editable per row on the run screen. */
  kehadiran?: Record<string, Partial<KehadiranKru>>;
  /** Feast date (YYYY-MM-DD): rows auto-include when the run month falls
   *  within the thrHMinus window before it; manual override still wins. */
  hariRaya?: string;
  /** Months of service per crew for proportional THR (default 12). */
  masaKerjaPerKru?: Record<string, number>;
  /** Manual per-row THR toggle: true forces include, false forces exclude. */
  thrManual?: Record<string, boolean>;
}

// Run month (YYYY-MM) overlaps [raya - thrHMinus, raya]? Then THR is paid
// with this run (H-thrHMinus). Backward compatible: no date → no auto.
export function bulanDalamJendelaThr(bulan: string, hariRaya: string, thrHMinus: number): boolean {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(bulan);
  const r = /^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/.exec(hariRaya);
  if (!m || !r) return false;
  const awalBulan = Date.UTC(Number(m[1]), Number(m[2]) - 1, 1);
  const akhirBulan = Date.UTC(Number(m[1]), Number(m[2]), 1) - 1;
  const raya = Date.UTC(Number(r[1]), Number(r[2]) - 1, Number(r[3]));
  if (!Number.isFinite(raya)) return false;
  const buka = raya - Math.max(0, Math.floor(thrHMinus)) * 86400000;
  return awalBulan <= raya && akhirBulan >= buka;
}

const KUNCI_SETUJU = 'hris_payroll_setuju_v1';
const KUNCI_SIDIK = 'hris_payroll_setuju_sidik_v1';

/** Pesan quota ramah-UI untuk tulis persetujuan/snapshot lokal. */
const PESAN_QUOTA_RUN = 'Penyimpanan lokal penuh - perubahan tidak tersimpan. Hapus data lama atau pakai peramban lain lalu coba lagi.';

interface Persetujuan {
  nama: string;
  kapan: string;
}

// Frozen-snapshot helpers live in lib/payroll-store/beku.ts (satu-satunya
// sumber); layar ini hanya mengimpor, tanpa implementasi lokal (I1).

function bacaSetuju(bulan: string): Persetujuan | null {
  try {
    const semua = JSON.parse(localStorage.getItem(KUNCI_SETUJU) ?? '{}') as Record<string, Persetujuan>;
    const s = semua[bulan];
    return typeof s?.nama === 'string' && s.nama.trim() !== '' ? s : null;
  } catch {
    return null;
  }
}

function simpanSetuju(bulan: string, nama: string): void {
  let semua: Record<string, Persetujuan>;
  try {
    semua = JSON.parse(localStorage.getItem(KUNCI_SETUJU) ?? '{}') as Record<string, Persetujuan>;
  } catch {
    semua = {};
  }
  semua[bulan] = { nama: nama.trim(), kapan: new Date().toISOString() };
  try {
    localStorage.setItem(KUNCI_SETUJU, JSON.stringify(semua));
  } catch {
    throw new Error(PESAN_QUOTA_RUN);
  }
}

function hapusSetuju(bulan: string): void {
  let semua: Record<string, Persetujuan>;
  try {
    semua = JSON.parse(localStorage.getItem(KUNCI_SETUJU) ?? '{}') as Record<string, Persetujuan>;
  } catch {
    return;
  }
  delete semua[bulan];
  try {
    localStorage.setItem(KUNCI_SETUJU, JSON.stringify(semua));
  } catch {
    throw new Error(PESAN_QUOTA_RUN);
  }
}

function bacaSidik(bulan: string): string | null {
  try {
    const semua = JSON.parse(localStorage.getItem(KUNCI_SIDIK) ?? '{}') as Record<string, string>;
    return typeof semua[bulan] === 'string' ? (semua[bulan] as string) : null;
  } catch {
    return null;
  }
}

function simpanSidik(bulan: string, sidik: string): void {
  let semua: Record<string, string>;
  try {
    semua = JSON.parse(localStorage.getItem(KUNCI_SIDIK) ?? '{}') as Record<string, string>;
  } catch {
    semua = {};
  }
  semua[bulan] = sidik;
  try {
    localStorage.setItem(KUNCI_SIDIK, JSON.stringify(semua));
  } catch {
    throw new Error(PESAN_QUOTA_RUN);
  }
}

function hapusSidik(bulan: string): void {
  let semua: Record<string, string>;
  try {
    semua = JSON.parse(localStorage.getItem(KUNCI_SIDIK) ?? '{}') as Record<string, string>;
  } catch {
    return;
  }
  delete semua[bulan];
  try {
    localStorage.setItem(KUNCI_SIDIK, JSON.stringify(semua));
  } catch {
    // Gagal membersihkan sidik: persetujuan sudah dihapus di atas, sidik
    // basi akan digagalkan oleh perbandingan sidikDraf saat mengunci.
  }
}

export function bulanBerikut(bulan: string): string {
  const [t = 0, m = 1] = bulan.split('-').map(Number);
  const d = new Date(Date.UTC(t, m - 1, 1));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

// Split a month-level rapel correction across rows so it still flows through
// the engine gross-up; a single crew keeps the exact figure.
function bagiRapel(total: number, n: number): number[] {
  if (n <= 0) return [];
  const tiap = Math.trunc(total / n);
  const sisa = total - tiap * n;
  return Array.from({ length: n }, (_, i) => tiap + (i === 0 ? sisa : 0));
}

// Draft rows for a month: crew = everyone with a saved structure plus anyone
// with an approved overtime/claim item that month (matched on the same id).
// Attendance is per crew per row (editable on the run screen, default full
// month) so probation fines (E2) actually fire; auto-pull from attendance/
// roster is a follow-up (see TODO on kehadiranAman + docs/paralel-talenta.md).
// THR auto-includes when the run month falls within the thrHMinus window
// before the feast date, prorated per crew by months of service and capped at
// one salary by hitungTHR; the manual per-row toggle always wins.
export function susunRun(bulan: string, opsi?: OpsiSusun): BarisSlip[] {
  const pengaturan = getPengaturan();
  const tahun = Number(bulan.slice(0, 4));
  const sertakanThr = opsi?.sertakanThr ?? false;
  const masaKerjaGlobal = Math.min(12, Math.max(0, Math.round(opsi?.masaKerjaBulan ?? 12)));
  const otomatisThr = (opsi?.hariRaya ?? '') !== '' && bulanDalamJendelaThr(bulan, opsi?.hariRaya ?? '', pengaturan.thrHMinus);
  const lemburOk = daftarLembur().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  const klaimOk = daftarKlaim().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  const kru = [...new Set([...daftarStrukturId(), ...lemburOk.map((i) => i.oleh), ...klaimOk.map((i) => i.oleh)])].sort();
  const rapelBagi = bagiRapel(totalRapel(bulan), kru.length);
  return kru.map((id, i) => {
    const ada = daftarStrukturId().includes(id);
    const struktur = ada ? ambilStruktur(id) : strukturDummy();
    const meta = bacaMeta(id);
    const hadir = kehadiranAman(opsi?.kehadiran?.[id]);
    const lemburJam = lemburOk.filter((l) => l.oleh === id).reduce((a, l) => a + l.jam, 0);
    const klaim = klaimOk.filter((k) => k.oleh === id).reduce((a, k) => a + k.nominal, 0);
    const rapel = rapelBagi[i] ?? 0;
    const manual = opsi?.thrManual?.[id];
    const mauThr = manual ?? (sertakanThr || otomatisThr);
    const masaKerja = Math.min(12, Math.max(0, Math.round(opsi?.masaKerjaPerKru?.[id] ?? masaKerjaGlobal)));
    const slip = hitungGaji(
      {
        ...struktur,
        hadir: hadir.hadir,
        hariKerja: hadir.hariKerja,
        lemburJam,
        klaimDisetujui: klaim,
        alpaHari: hadir.alpa,
        sakitHari: hadir.sakit,
        telatKali: hadir.telat,
        statusKaryawan: meta.status,
        rapel,
        bulan,
        tahun,
        ...(mauThr ? { thrBulanKerja: masaKerja } : {}),
      },
      pengaturan,
    );
    return {
      kru: id,
      nama: id,
      bank: meta.bank !== '' ? meta.bank : pengaturan.bankUtama,
      rekening: meta.rekening,
      slip,
      lemburJam,
      klaim,
      rapel,
      masaKerja,
      mauThr,
      kehadiran: hadir,
    };
  });
}

// Fingerprint of every amount-affecting draft input. Stored at Finance
// approval time; the lock re-checks it so a silent edit (THR toggle, feast
// date, masa kerja per crew, attendance per row, struktur, lembur/klaim
// verdicts, rapel, pengaturan) invalidates the approval instead of riding
// on it.
export function sidikDraf(bulan: string, opsi?: OpsiSusun): string {
  const pengaturan = getPengaturan();
  const sertakanThr = opsi?.sertakanThr ?? false;
  const masaKerja = Math.min(12, Math.max(0, Math.round(opsi?.masaKerjaBulan ?? 12)));
  const lemburOk = daftarLembur().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  const klaimOk = daftarKlaim().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  const ids = [...new Set([...daftarStrukturId(), ...lemburOk.map((i) => i.oleh), ...klaimOk.map((i) => i.oleh)])].sort();
  return JSON.stringify({
    bulan,
    sertakanThr,
    masaKerja,
    hariRaya: opsi?.hariRaya ?? '',
    masaKerjaPerKru: opsi?.masaKerjaPerKru ?? {},
    thrManual: opsi?.thrManual ?? {},
    kehadiran: Object.fromEntries(ids.map((id) => [id, kehadiranAman(opsi?.kehadiran?.[id])])),
    cutOff: pengaturan.cutOffTanggal,
    bulat: pengaturan.pembulatan,
    tarifLembur: pengaturan.tarifLemburJam,
    denda: pengaturan.dendaProbation,
    kru: ids.map((id) => [id, daftarStrukturId().includes(id) ? ambilStruktur(id) : null, bacaMeta(id).status]),
    lembur: lemburOk.map((l) => [l.oleh, l.jam]),
    klaim: klaimOk.map((k) => [k.oleh, k.nominal]),
    rapel: totalRapel(bulan),
  });
}

export function PayrollRun() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const [sertakanThr, setSertakanThr] = useState(false);
  const [masaKerja, setMasaKerja] = useState('12');
  const [hariRaya, setHariRaya] = useState('');
  const [masaKerjaPerKru, setMasaKerjaPerKru] = useState<Record<string, number>>({});
  const [thrManual, setThrManual] = useState<Record<string, boolean>>({});
  const [kehadiran, setKehadiran] = useState<Record<string, KehadiranKru>>({});
  const [financeNama, setFinanceNama] = useState('');
  const [pemilikNama, setPemilikNama] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [tanyaKunci, setTanyaKunci] = useState(false);
  const [rapelSibuk, setRapelSibuk] = useState(false);
  const [rapelKru, setRapelKru] = useState('');
  const [rapelNominal, setRapelNominal] = useState('');
  const [segar, setSegar] = useState(0);
  const daring = useDaring();

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());
  // Server mode reads the server-computed draft snapshot (never recomputes
  // client-side); local mode keeps the exact legacy preview behavior.
  const server = pengaturanQ.data?.sumberData === 'server';

  const drafServerQ = useQueryAman(
    ['payroll-draf-server', bulan, hariRaya],
    async () => susunRunServer(bulan, hariRaya !== '' ? { hari_raya: hariRaya } : undefined),
    { enabled: server },
  );

  // Canonical draft options (single object so approval, fingerprint, lock,
  // and preview can never disagree).
  const opsi: OpsiSusun = useMemo(
    () => ({
      sertakanThr,
      masaKerjaBulan: Number(masaKerja) || 0,
      hariRaya,
      masaKerjaPerKru,
      thrManual,
      kehadiran,
    }),
    [sertakanThr, masaKerja, hariRaya, masaKerjaPerKru, thrManual, kehadiran],
  );

  const hitung = useMemo(() => {
    void segar;
    const run = ambilRun(bulan);
    const antrean = daftarAntrean(bulan);
    const setuju = bacaSetuju(bulan);
    const audit = ambilAuditPayroll().filter((a) => a.aksi.includes(bulan)).slice(-10).reverse();
    const beku = bacaBeku(bulan);
    return { run, antrean, setuju, audit, beku };
  }, [bulan, segar]);

  const baris = useMemo(() => (server ? [] : susunRun(bulan, opsi)), [bulan, opsi, segar, server]);

  const drafServer = server ? (drafServerQ.data ?? null) : null;
  const terkunci = server ? (drafServer?.status === 'TERKUNCI') : hitung.run?.terkunci === true;

  // Final rows: frozen snapshot (matched by kru) once locked, live preview
  // only while drafting. Both exports below read from here. Server mode
  // renders the server-computed draft rows directly (no client recompute).
  const tampil = useMemo(
    () =>
      server
        ? ((drafServer?.baris ?? []).map((b) => ({ kru: b.kru, nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip })))
        : terkunci
          ? Object.entries(hitung.beku).map(([kru, b]) => ({ kru, nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip }))
          : baris.map((b) => ({ kru: b.kru, nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip })),
    [server, terkunci, drafServer, hitung.beku, baris],
  );

  const totalTampil = tampil.reduce((a, b) => a + (b.slip?.thp ?? 0), 0);

  // Locked view: live preview vs the frozen snapshot, matched by kru.
  const selisih = useMemo(() => {
    if (!terkunci) return new Map<string, number>();
    const peta = new Map(baris.map((b) => [b.kru, b.slip.thp]));
    const hasil = new Map<string, number>();
    for (const [kru, b] of Object.entries(hitung.beku)) {
      const beda = (peta.get(kru) ?? 0) - b.slip.thp;
      if (beda !== 0) hasil.set(kru, beda);
    }
    return hasil;
  }, [terkunci, baris, hitung.beku]);

  const segarkan = () => setSegar((n) => n + 1);

  // Any draft input change voids a standing Finance approval and records
  // why, so the lock can never ride on a stale review.
  const batalkanSetujuKarena = (sebab: string) => {
    if (terkunci) return;
    if (bacaSetuju(bulan)) {
      try {
        hapusSetuju(bulan);
        hapusSidik(bulan);
        tambahAuditPayroll(`persetujuan Finance batal otomatis ${bulan}`, [`sebab: ${sebab}`]);
      } catch (e) {
        setSalah(e instanceof Error ? e.message : 'Gagal membatalkan persetujuan.');
        return;
      }
      setOk(`Draf berubah (${sebab}); persetujuan Finance batal, minta setuju ulang.`);
      segarkan();
    }
  };

  const ubahThr = (v: boolean) => {
    setSertakanThr(v);
    batalkanSetujuKarena(v ? 'THR disertakan' : 'THR dibatalkan');
  };

  const ubahMasaKerja = (v: string) => {
    setMasaKerja(v);
    batalkanSetujuKarena(`masa kerja THR → ${v} bulan`);
  };

  const ubahHariRaya = (v: string) => {
    setHariRaya(v);
    batalkanSetujuKarena(v === '' ? 'tanggal Hari Raya dikosongkan' : `Hari Raya → ${v}`);
  };

  const ubahMasaKerjaKru = (kru: string, v: string) => {
    const n = Math.min(12, Math.max(0, Math.round(Number(v) || 0)));
    setMasaKerjaPerKru((s) => ({ ...s, [kru]: n }));
    batalkanSetujuKarena(`masa kerja THR ${kru} → ${n} bulan`);
  };

  const ubahThrKru = (kru: string, v: boolean) => {
    setThrManual((s) => ({ ...s, [kru]: v }));
    batalkanSetujuKarena(`THR ${kru} ${v ? 'disertakan' : 'dibatalkan'} manual`);
  };

  const ubahHadir = (kru: string, patch: Partial<KehadiranKru>) => {
    setKehadiran((s) => ({ ...s, [kru]: kehadiranAman({ ...s[kru], ...patch }) }));
    batalkanSetujuKarena(`kehadiran ${kru} diubah`);
  };

  // Unified approval state: server binds sidik_draf at Finance approval time.
  const setuju = server
    ? (drafServer?.disetujui_finance === true ? { nama: drafServer.disetujui_finance_oleh, kapan: '' } : null)
    : hitung.setuju;

  const ubahSetuju = async (centang: boolean) => {
    setSalah('');
    setOk('');
    if (server) {
      // No revoke endpoint: an approved server draft stays approved.
      if (!centang) {
        setSalah('Persetujuan server tidak bisa dibatalkan dari layar ini.');
        return;
      }
      try {
        const run = await setujuRunServer(bulan);
        setOk(`Persetujuan Finance tercatat (sidik ${run.sidik_draf.slice(0, 12)}…).`);
      } catch (e) {
        setSalah(e instanceof Error ? e.message : 'Gagal menyimpan persetujuan.');
        return;
      }
      void drafServerQ.refetch();
      return;
    }
    if (terkunci) return;
    try {
      if (centang) {
        if (financeNama.trim() === '') {
          setSalah('Isi nama Finance dulu sebelum mencentang persetujuan.');
          return;
        }
        const nama = financeNama.trim();
        simpanSetuju(bulan, nama);
        simpanSidik(bulan, sidikDraf(bulan, opsi));
        // Audit tanpa nominal gaji: hanya jumlah baris, bukan THP.
        tambahAuditPayroll(`finance setuju run ${bulan} oleh ${nama}`, [`baris: ${baris.length}`]);
        setOk(`Persetujuan Finance (${nama}) tercatat.`);
      } else {
        hapusSetuju(bulan);
        hapusSidik(bulan);
        tambahAuditPayroll(`finance batal setuju run ${bulan}`, []);
        setOk('Persetujuan Finance dibatalkan; run kembali ke draf.');
      }
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan persetujuan.');
      return;
    }
    segarkan();
  };

  // Double-submit guard for the lock: the store refuses a second lock,
  // but two fast taps must never surface a confusing "sudah terkunci".
  const jalankanKunci = async () => {
    setSalah('');
    setOk('');
    if (sibuk) return;
    if (server) {
      // Server binds approval + empties-queue gates itself (422/409 surfaced).
      if (!setuju) {
        setSalah('Minta Finance mencentang persetujuan dulu sebelum dikunci.');
        return;
      }
      if (pemilikNama.trim() === '') {
        setSalah('Isi nama pemilik pengunci.');
        return;
      }
      setSibuk(true);
      try {
        const run = await kunciRunServer(bulan);
        setOk(`Run ${run.bulan} terkunci oleh ${run.kunci_oleh === '' ? pemilikNama.trim() : run.kunci_oleh} (${drafServer?.jumlah_baris ?? 0} baris).`);
        setTanyaKunci(false);
        void drafServerQ.refetch();
      } catch (e) {
        setSalah(e instanceof Error ? e.message : 'Gagal mengunci run.');
      } finally {
        setSibuk(false);
      }
      return;
    }
    if (!bacaSetuju(bulan)) {
      setSalah('Minta Finance mencentang persetujuan dulu sebelum dikunci.');
      return;
    }
    if (bacaSidik(bulan) !== sidikDraf(bulan, opsi)) {
      try {
        hapusSetuju(bulan);
        hapusSidik(bulan);
        tambahAuditPayroll(`persetujuan Finance kedaluwarsa ${bulan}`, ['draf berubah setelah disetujui']);
      } catch (e) {
        setSalah(e instanceof Error ? e.message : 'Gagal membatalkan persetujuan.');
        return;
      }
      setSalah('Draf berubah setelah disetujui Finance; persetujuan batal. Minta Finance memeriksa ulang lalu kunci lagi.');
      segarkan();
      return;
    }
    if (pemilikNama.trim() === '') {
      setSalah('Isi nama pemilik pengunci.');
      return;
    }
    setSibuk(true);
    try {
      const draf = susunRun(bulan, opsi);
      simpanSlip(bulan, draf.map((b) => b.slip));
      const hasil = kunciRun(bulan, pemilikNama.trim(), { idempotencyKey: kunciIdempotenBaru() });
      simpanBeku(
        bulan,
        Object.fromEntries(draf.map((b) => [b.kru, { nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip }])),
      );
      setOk(`Run ${hasil.bulan} terkunci oleh ${hasil.dikunciOleh} (${hasil.slips.length} baris).`);
      setTanyaKunci(false);
      segarkan();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengunci run.');
    } finally {
      setSibuk(false);
    }
  };

  const jadikanRapel = (kruId: string) => {
    setSalah('');
    setOk('');
    const beda = selisih.get(kruId) ?? 0;
    if (beda === 0 || rapelSibuk) return;
    setRapelSibuk(true);
    try {
      const berikut = bulanBerikut(bulan);
      tambahRapel(berikut, beda, { idempotencyKey: kunciIdempotenBaru() });
      setOk(`Selisih ${rp(beda)} milik ${kruId} pindah jadi rapel ${berikut}.`);
      segarkan();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal membuat rapel.');
    } finally {
      setRapelSibuk(false);
    }
  };

  // Server correction: signed rapel paid out in the next month (409 when
  // the target month is already locked).
  const kirimRapel = async () => {
    setSalah('');
    setOk('');
    const userId = rapelKru.trim();
    const selisih = Number(rapelNominal);
    if (userId === '' || !Number.isFinite(selisih) || selisih === 0) {
      setSalah('Isi ID kru dan selisih bukan nol.');
      return;
    }
    if (rapelSibuk) return;
    setRapelSibuk(true);
    try {
      const hasil = await rapelRunServer(bulan, { user_id: userId, selisih: Math.round(selisih) });
      setOk(`Rapel ${rp(hasil.selisih)} milik ${userId} dibayar di ${hasil.bulanBerikut}.`);
      setRapelKru('');
      setRapelNominal('');
      void drafServerQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal membuat rapel.');
    } finally {
      setRapelSibuk(false);
    }
  };

  const ekspor = async () => {
    if (eksporSibuk || tampil.length === 0) return;
    setEksporSibuk(true);
    try {
      const lembar = tampil.map(({ kru, nama, bank, rekening, slip }) => ({ kru, nama, bank, rekening, ...slip }));
      await eksporXlsx(`payroll-${bulan}${terkunci ? '' : '-draft'}.xlsx`, [[bulan, lembar]]);
    } finally {
      setEksporSibuk(false);
    }
  };

  const unduhBank = async () => {
    const format = pengaturanQ.data?.formatFileBank ?? 'csv';
    const barisBank: BarisBank[] = tampil
      .filter((b) => (b.slip?.thp ?? 0) > 0)
      .map((b) => ({ nama: b.nama, rekening: b.rekening, nominal: b.slip.thp, bank: b.bank }));
    setEksporSibuk(true);
    try {
      if (format === 'xlsx') {
        await eksporXlsx(namaFileBank(bulan, terkunci, format), [[bulan, barisBank]]);
        return;
      }
      const csv = eksporBank(barisBank);
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = namaFileBank(bulan, terkunci, format);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setEksporSibuk(false);
    }
  };

  const lencana = terkunci
    ? { varian: 'sukses' as const, teks: 'Terkunci' }
    : setuju
      ? { varian: 'info' as const, teks: 'Review Finance' }
      : { varian: 'tunggu' as const, teks: 'Draf' };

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

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Run payroll" className={cardVariants({ variant: 'kuning' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Lock size={18} aria-hidden /> HR susun - Finance setuju - pemilik kunci
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-[26px] font-semibold tracking-tight text-ink">Run payroll</h1>
          <Badge variant={lencana.varian}>{lencana.teks}</Badge>
          {!terkunci && <Badge variant="netral">Preview draf</Badge>}
          {terkunci && <Badge variant="netral">Snapshot terkunci</Badge>}
          {server && <Badge variant="info">Mode server</Badge>}
        </div>
        <p className="mt-1 max-w-prose text-sm text-steel">
          HR menyusun draf, Finance menyetujui, pemilik mengunci. THR proporsional ikut bila bulan run dalam H-
          {pengaturanQ.data.thrHMinus} Hari Raya (atau dicentang manual per kru).
        </p>
        <p className="mt-3 text-sm text-steel">
          Total THP {tampil.length > 0 ? <span className="text-[24px] font-semibold tracking-tight text-ink">{rp(totalTampil)}</span> : <span className="font-medium text-ink">belum ada baris</span>}
          {tampil.length > 0 && <span> · {tampil.length} kru</span>}
        </p>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Periode" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Periode
            <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
          </Label>
          <Label>
            Hari Raya (untuk THR otomatis)
            <Input type="date" value={hariRaya} onChange={(e) => ubahHariRaya(e.target.value)} disabled={terkunci} />
            <span className="text-xs font-normal text-steel">Dibayar H-{pengaturanQ.data.thrHMinus}; kosong = tanpa THR otomatis.</span>
          </Label>
          <Label>
            Masa kerja THR global (bulan)
            <NativeSelect
              value={masaKerja}
              onChange={(e) => ubahMasaKerja(e.target.value)}
              aria-label="Masa kerja THR global dalam bulan"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={String(i + 1)}>{i + 1} bulan</option>
              ))}
            </NativeSelect>
          </Label>
        </CardContent>
        <div className="mt-2 flex items-end pb-1">
          <Checkbox isSelected={sertakanThr} onChange={ubahThr} isDisabled={terkunci}>
            Sertakan THR untuk semua kru (abaikan jendela)
          </Checkbox>
        </div>
        {!server && hitung.antrean.length > 0 && (
          <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            {hitung.antrean.length} item antrean ({hitung.antrean.map((a) => a.jenis).join(', ')}) masih menunggu - run
            tidak bisa dikunci sampai antrean kosong.
          </p>
        )}
      </section>

      {server && (drafServerQ.isPending || drafServerQ.isError) && (
        <StatusAsync
          status={drafServerQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat draf run server."
          cobaLagi={() => drafServerQ.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      )}

      {!server && !terkunci && baris.length > 0 && (
        <section aria-label="Kehadiran dan THR per kru" className={cardVariants()}>
          <CardTitle>Kehadiran &amp; THR per kru</CardTitle>
          <p className="mt-1 text-sm text-steel">Ketik manual per baris (bawaan 26/26). Penarikan otomatis dari absensi/roster menyusul.</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-steel">
                  <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Hadir</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Hari kerja</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Alpa</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Sakit</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Telat</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Masa kerja</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">THR</th>
                </tr>
              </thead>
              <tbody>
                {baris.map((b) => (
                  <tr key={b.kru} className="border-t border-hairline-soft text-ink">
                    <td className="py-1 pr-2">{b.nama}</td>
                    {(Object.keys(KEHADIRAN_AWAL) as (keyof KehadiranKru)[]).map((k) => (
                      <td key={k} className="py-1 pr-2 text-right">
                        <Input
                          type="number"
                          min={0}
                          className="ml-auto w-20 text-right"
                          value={b.kehadiran[k]}
                          onChange={(e) => ubahHadir(b.kru, { [k]: Number(e.target.value) || 0 })}
                          aria-label={`${k} ${b.nama}`}
                        />
                      </td>
                    ))}
                    <td className="py-1 pr-2 text-right">
                      <NativeSelect
                        value={String(masaKerjaPerKru[b.kru] ?? masaKerja)}
                        onChange={(e) => ubahMasaKerjaKru(b.kru, e.target.value)}
                        aria-label={`Masa kerja THR ${b.nama} dalam bulan`}
                      >
                        {Array.from({ length: 12 }, (_, i) => (
                          <option key={i + 1} value={String(i + 1)}>{i + 1}</option>
                        ))}
                      </NativeSelect>
                    </td>
                    <td className="py-1 pr-2 text-right">
                      <Checkbox isSelected={b.mauThr} onChange={(v) => ubahThrKru(b.kru, v)} aria-label={`Sertakan THR ${b.nama}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-label="Slip gaji" className={cardVariants()}>
        <CardTitle>Slip gaji · {terkunci ? 'snapshot' : 'preview'}</CardTitle>
        {tampil.length === 0 ? (
          <p className="mt-2 text-sm text-steel">
            Belum ada data - mulai dari mengisi struktur gaji di layar Struktur gaji, atau menyetujui lembur/klaim bulan ini.
          </p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-steel">
                  <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Pokok</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. jabatan</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Transport + makan</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. kehadiran</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Lembur</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">THR</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Klaim</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Rapel</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. pajak</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">PPh TER</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">BPJS kry.</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Denda</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">THP</th>
                  {terkunci && !server && <th scope="col" className="py-1 pr-2 text-right font-medium">Selisih</th>}
                </tr>
              </thead>
              <tbody>
                {tampil.map(({ kru, nama, slip }) => {
                  const beda = selisih.get(kru) ?? 0;
                  return (
                    <tr key={kru} className="border-t border-hairline-soft text-ink">
                      <td className="py-1 pr-2">{nama}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.pokok)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.tunjanganJabatan)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.transportMakan)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.tunjanganKehadiran)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.lembur)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.thr)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.klaim)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.rapel)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.tunjanganPajak)}</td>
                      <td className="py-1 pr-2 text-right">{rp(slip.pphTer)}</td>
                      <td className="py-1 pr-2 text-right">−{rp(slip.bpjsKaryawan.total)}</td>
                      <td className="py-1 pr-2 text-right">−{rp(slip.dendaTelat + slip.dendaAlpa)}</td>
                      <td className="py-1 pr-2 text-right font-semibold">{rp(slip.thp)}</td>
                      {terkunci && !server && (
                        <td className="py-1 pr-2 text-right">
                          {beda !== 0 ? (
                            <span className="inline-flex flex-col items-end gap-1">
                              <span className="font-medium text-coral-dark">{rp(beda)}</span>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void jadikanRapel(kru)}
                                disabled={rapelSibuk}
                                aria-label={`Jadikan selisih ${nama} rapel bulan depan`}
                              >
                                Jadikan rapel bulan depan
                              </Button>
                            </span>
                          ) : (
                            <span className="text-steel">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-sm font-medium text-ink">Total THP {rp(totalTampil)}</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk || tampil.length === 0}>
            <Download size={18} aria-hidden /> {eksporSibuk ? 'Mengekspor…' : 'Ekspor Excel'}
          </Button>
          <Button variant="outline" onClick={() => void unduhBank()} disabled={tampil.length === 0 || eksporSibuk}>
            <Bank size={18} aria-hidden /> Unduh file bank ({pengaturanQ.data.formatFileBank})
          </Button>
          {!terkunci && (
            <Button onClick={() => setTanyaKunci(true)} disabled={!setuju || tampil.length === 0 || sibuk}>
              <Lock size={18} aria-hidden /> Kunci run
            </Button>
          )}
        </div>
      </section>

      {!terkunci && (
        <section aria-label="Persetujuan" className={cardVariants()}>
          <CardTitle>Maker-checker</CardTitle>
          <p className="mt-1 text-sm text-steel">HR menyusun draf → Finance mencentang setuju → pemilik mengunci.</p>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Label>
              Nama Finance penyetuju
              <Input
                value={setuju?.nama ?? financeNama}
                onChange={(e) => setFinanceNama(e.target.value)}
                disabled={setuju !== null}
                placeholder="Nama Finance"
              />
            </Label>
            <Label>
              Nama pemilik pengunci
              <Input value={pemilikNama} onChange={(e) => setPemilikNama(e.target.value)} placeholder="Nama pemilik" />
            </Label>
          </CardContent>
          <div className="mt-3">
            <Checkbox isSelected={setuju !== null} onChange={(v) => void ubahSetuju(v)} isDisabled={server && setuju !== null}>
              Finance setuju run {bulan}
              {setuju ? ` oleh ${setuju.nama}` : ''}
            </Checkbox>
          </div>
        </section>
      )}

      {server && (
        <section aria-label="Rapel koreksi" className={cardVariants()}>
          <CardTitle>Rapel koreksi</CardTitle>
          <p className="mt-1 text-sm text-steel">Koreksi bertanda (positif = kurang bayar, negatif = kelebihan) dibayar di bulan berikut.</p>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Label>
              ID kru
              <Input value={rapelKru} onChange={(e) => setRapelKru(e.target.value)} placeholder="mis. u9" />
            </Label>
            <Label>
              Selisih (Rp, bisa negatif)
              <Input inputMode="numeric" value={rapelNominal} onChange={(e) => setRapelNominal(e.target.value)} placeholder="Contoh: 50000 atau -20000" />
            </Label>
          </CardContent>
          <div className="mt-2">
            <Button size="sm" onClick={() => void kirimRapel()} disabled={rapelSibuk}>
              Kirim rapel
            </Button>
          </div>
        </section>
      )}

      {!server && hitung.audit.length > 0 && (
        <section aria-label="Audit run" className={cardVariants()}>
          <CardTitle>Audit</CardTitle>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-ink">
            {hitung.audit.map((a, i) => (
              <li key={`${a.kapan}-${i}`} className="flex flex-col gap-0.5 border-t border-hairline-soft pt-1 first:border-t-0 first:pt-0">
                <span>{a.aksi} <span className="text-steel">· {a.oleh} · {a.kapan.slice(0, 16).replace('T', ' ')}</span></span>
                {a.ubah.length > 0 && <span className="text-xs text-steel">{a.ubah.join('; ')}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Kunci: backdrop tak pernah menutup (tutupLuar default false), Escape
          dan X diblokir via sibuk, jadi tap ganda tak bisa mengunci dua kali. */}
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
          deskripsi="Mengunci run membekukan slip bulan ini. Perubahan struktur, lembur, dan klaim bulan ini setelah dikunci tidak mengubah snapshot; selisihnya pindah jadi rapel bulan depan."
          teksLanjut="Kembali"
          teksBuang={sibuk ? 'Mengunci…' : 'Kunci run'}
          lanjut={() => setTanyaKunci(false)}
          buang={() => { setTanyaKunci(false); void jalankanKunci(); }}
          sibuk={sibuk}
        />
      </LembarBawah>
    </div>
  );
}
