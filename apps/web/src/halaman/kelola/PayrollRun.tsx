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
}

export interface OpsiSusun {
  sertakanThr?: boolean;
  masaKerjaBulan?: number;
}

const KUNCI_SETUJU = 'hris_payroll_setuju_v1';
const KUNCI_SIDIK = 'hris_payroll_setuju_sidik_v1';
const KUNCI_SNAPSHOT = 'hris_payroll_snapshot_v1';

interface Persetujuan {
  nama: string;
  kapan: string;
}

// One frozen row: identity + money together, keyed by kru so the locked
// view never depends on row order.
interface BarisBeku {
  nama: string;
  bank: string;
  rekening: string;
  slip: SlipHitung;
}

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
  const semua = JSON.parse(localStorage.getItem(KUNCI_SETUJU) ?? '{}') as Record<string, Persetujuan>;
  semua[bulan] = { nama: nama.trim(), kapan: new Date().toISOString() };
  localStorage.setItem(KUNCI_SETUJU, JSON.stringify(semua));
}

function hapusSetuju(bulan: string): void {
  const semua = JSON.parse(localStorage.getItem(KUNCI_SETUJU) ?? '{}') as Record<string, Persetujuan>;
  delete semua[bulan];
  localStorage.setItem(KUNCI_SETUJU, JSON.stringify(semua));
}

function bacaSnapshot(bulan: string): Record<string, BarisBeku> {
  try {
    const semua = JSON.parse(localStorage.getItem(KUNCI_SNAPSHOT) ?? '{}') as Record<string, Record<string, BarisBeku>>;
    const isi = semua[bulan];
    if (typeof isi !== 'object' || isi === null) return {};
    return Object.fromEntries(
      Object.entries(isi).filter(([, b]) => typeof b === 'object' && b !== null && typeof (b as BarisBeku).slip === 'object'),
    ) as Record<string, BarisBeku>;
  } catch {
    return {};
  }
}

function simpanSnapshot(bulan: string, baris: Record<string, BarisBeku>): void {
  const semua = JSON.parse(localStorage.getItem(KUNCI_SNAPSHOT) ?? '{}') as Record<string, Record<string, BarisBeku>>;
  semua[bulan] = baris;
  localStorage.setItem(KUNCI_SNAPSHOT, JSON.stringify(semua));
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
  const semua = JSON.parse(localStorage.getItem(KUNCI_SIDIK) ?? '{}') as Record<string, string>;
  semua[bulan] = sidik;
  localStorage.setItem(KUNCI_SIDIK, JSON.stringify(semua));
}

function hapusSidik(bulan: string): void {
  const semua = JSON.parse(localStorage.getItem(KUNCI_SIDIK) ?? '{}') as Record<string, string>;
  delete semua[bulan];
  localStorage.setItem(KUNCI_SIDIK, JSON.stringify(semua));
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
// Attendance defaults to a full month; probation fines come from Task 1 via
// the stored meta. THR only when HR ticks it (paid H-thrHMinus), prorated by
// months of service and capped at one salary by hitungTHR.
export function susunRun(bulan: string, opsi?: OpsiSusun): BarisSlip[] {
  const pengaturan = getPengaturan();
  const tahun = Number(bulan.slice(0, 4));
  const sertakanThr = opsi?.sertakanThr ?? false;
  const masaKerja = Math.min(12, Math.max(0, Math.round(opsi?.masaKerjaBulan ?? 12)));
  const lemburOk = daftarLembur().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  const klaimOk = daftarKlaim().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  const kru = [...new Set([...daftarStrukturId(), ...lemburOk.map((i) => i.oleh), ...klaimOk.map((i) => i.oleh)])].sort();
  const rapelBagi = bagiRapel(totalRapel(bulan), kru.length);
  return kru.map((id, i) => {
    const ada = daftarStrukturId().includes(id);
    const struktur = ada ? ambilStruktur(id) : strukturDummy();
    const meta = bacaMeta(id);
    const lemburJam = lemburOk.filter((l) => l.oleh === id).reduce((a, l) => a + l.jam, 0);
    const klaim = klaimOk.filter((k) => k.oleh === id).reduce((a, k) => a + k.nominal, 0);
    const rapel = rapelBagi[i] ?? 0;
    const slip = hitungGaji(
      {
        ...struktur,
        hadir: 26,
        hariKerja: 26,
        lemburJam,
        klaimDisetujui: klaim,
        alpaHari: 0,
        sakitHari: 0,
        telatKali: 0,
        statusKaryawan: meta.status,
        rapel,
        bulan,
        tahun,
        ...(sertakanThr ? { thrBulanKerja: masaKerja } : {}),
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
    };
  });
}

// Fingerprint of every amount-affecting draft input. Stored at Finance
// approval time; the lock re-checks it so a silent edit (THR toggle, masa
// kerja, struktur, lembur/klaim verdicts, rapel, pengaturan) invalidates the
// approval instead of riding on it.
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
  const [financeNama, setFinanceNama] = useState('');
  const [pemilikNama, setPemilikNama] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [tanyaKunci, setTanyaKunci] = useState(false);
  const [rapelSibuk, setRapelSibuk] = useState(false);
  const [segar, setSegar] = useState(0);
  const daring = useDaring();

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());

  const hitung = useMemo(() => {
    void segar;
    const run = ambilRun(bulan);
    const antrean = daftarAntrean(bulan);
    const setuju = bacaSetuju(bulan);
    const audit = ambilAuditPayroll().filter((a) => a.aksi.includes(bulan)).slice(-10).reverse();
    const beku = bacaSnapshot(bulan);
    return { run, antrean, setuju, audit, beku };
  }, [bulan, segar]);

  const baris = useMemo(
    () => susunRun(bulan, { sertakanThr, masaKerjaBulan: Number(masaKerja) || 0 }),
    [bulan, sertakanThr, masaKerja, segar],
  );

  const terkunci = hitung.run?.terkunci === true;

  // Final rows: frozen snapshot (matched by kru) once locked, live preview
  // only while drafting. Both exports below read from here.
  const tampil = useMemo(
    () =>
      terkunci
        ? Object.entries(hitung.beku).map(([kru, b]) => ({ kru, nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip }))
        : baris.map((b) => ({ kru: b.kru, nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip })),
    [terkunci, hitung.beku, baris],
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
      hapusSetuju(bulan);
      hapusSidik(bulan);
      tambahAuditPayroll(`persetujuan Finance batal otomatis ${bulan}`, [`sebab: ${sebab}`]);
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

  const ubahSetuju = (centang: boolean) => {
    setSalah('');
    setOk('');
    if (terkunci) return;
    if (centang) {
      if (financeNama.trim() === '') {
        setSalah('Isi nama Finance dulu sebelum mencentang persetujuan.');
        return;
      }
      const nama = financeNama.trim();
      simpanSetuju(bulan, nama);
      simpanSidik(bulan, sidikDraf(bulan, { sertakanThr, masaKerjaBulan: Number(masaKerja) || 0 }));
      tambahAuditPayroll(`finance setuju run ${bulan} oleh ${nama}`, [`baris: ${baris.length}`, `total THP: ${rp(baris.reduce((a, b) => a + b.slip.thp, 0))}`]);
      setOk(`Persetujuan Finance (${nama}) tercatat.`);
    } else {
      hapusSetuju(bulan);
      hapusSidik(bulan);
      tambahAuditPayroll(`finance batal setuju run ${bulan}`, []);
      setOk('Persetujuan Finance dibatalkan; run kembali ke draf.');
    }
    segarkan();
  };

  // Double-submit guard for the lock: the store refuses a second lock,
  // but two fast taps must never surface a confusing "sudah terkunci".
  const jalankanKunci = () => {
    setSalah('');
    setOk('');
    if (sibuk) return;
    if (!bacaSetuju(bulan)) {
      setSalah('Minta Finance mencentang persetujuan dulu sebelum dikunci.');
      return;
    }
    if (bacaSidik(bulan) !== sidikDraf(bulan, { sertakanThr, masaKerjaBulan: Number(masaKerja) || 0 })) {
      hapusSetuju(bulan);
      hapusSidik(bulan);
      tambahAuditPayroll(`persetujuan Finance kedaluwarsa ${bulan}`, ['draf berubah setelah disetujui']);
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
      const draf = susunRun(bulan, { sertakanThr, masaKerjaBulan: Number(masaKerja) || 0 });
      simpanSlip(bulan, draf.map((b) => b.slip));
      const hasil = kunciRun(bulan, pemilikNama.trim(), { idempotencyKey: kunciIdempotenBaru() });
      simpanSnapshot(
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

  const unduhBank = () => {
    const csv = eksporBank(
      tampil
        .filter((b) => (b.slip?.thp ?? 0) > 0)
        .map((b) => ({ nama: b.nama, rekening: b.rekening, nominal: b.slip.thp, bank: b.bank }) satisfies BarisBank),
    );
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = namaFileBank(bulan, terkunci);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const lencana = terkunci
    ? { varian: 'sukses' as const, teks: 'Terkunci' }
    : hitung.setuju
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
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Run payroll</h1>
        <Badge variant={lencana.varian}>{lencana.teks}</Badge>
        {!terkunci && <Badge variant="netral">Preview draf</Badge>}
        {terkunci && <Badge variant="netral">Snapshot terkunci</Badge>}
      </div>
      <p className="text-sm text-steel">
        HR menyusun draf, Finance menyetujui, pemilik mengunci. THR proporsional ikut bila dicentang (dibayar H-
        {pengaturanQ.data.thrHMinus}).
      </p>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Periode" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Periode
            <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
          </Label>
          <Label>
            Masa kerja THR (bulan)
            <NativeSelect
              value={masaKerja}
              onChange={(e) => ubahMasaKerja(e.target.value)}
              disabled={!sertakanThr}
              aria-label="Masa kerja THR dalam bulan"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={String(i + 1)}>{i + 1} bulan</option>
              ))}
            </NativeSelect>
          </Label>
          <div className="flex items-end pb-1">
            <Checkbox isSelected={sertakanThr} onChange={ubahThr} isDisabled={terkunci}>
              Sertakan THR proporsional
            </Checkbox>
          </div>
        </CardContent>
        {hitung.antrean.length > 0 && (
          <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            {hitung.antrean.length} item antrean ({hitung.antrean.map((a) => a.jenis).join(', ')}) masih menunggu — run
            tidak bisa dikunci sampai antrean kosong.
          </p>
        )}
      </section>

      <section aria-label="Slip gaji" className={cardVariants()}>
        <CardTitle>Slip gaji · {terkunci ? 'snapshot' : 'preview'}</CardTitle>
        {tampil.length === 0 ? (
          <p className="mt-2 text-sm text-steel">
            Belum ada data — mulai dari mengisi struktur gaji di layar Struktur gaji, atau menyetujui lembur/klaim bulan ini.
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
                  {terkunci && <th scope="col" className="py-1 pr-2 text-right font-medium">Selisih</th>}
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
                      {terkunci && (
                        <td className="py-1 pr-2 text-right">
                          {beda !== 0 ? (
                            <span className="inline-flex flex-col items-end gap-1">
                              <span className="font-medium text-coral-dark">{rp(beda)}</span>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => jadikanRapel(kru)}
                                disabled={rapelSibuk}
                                aria-label={`Jadikan selisih ${nama} rapel bulan depan`}
                              >
                                Jadikan rapel bulan depan
                              </Button>
                            </span>
                          ) : (
                            <span className="text-steel">—</span>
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
          <Button variant="outline" onClick={unduhBank} disabled={tampil.length === 0}>
            <Bank size={18} aria-hidden /> Unduh file bank (csv)
          </Button>
          {!terkunci && (
            <Button onClick={() => setTanyaKunci(true)} disabled={!hitung.setuju || tampil.length === 0 || sibuk}>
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
                value={hitung.setuju?.nama ?? financeNama}
                onChange={(e) => setFinanceNama(e.target.value)}
                disabled={hitung.setuju !== null}
                placeholder="Nama Finance"
              />
            </Label>
            <Label>
              Nama pemilik pengunci
              <Input value={pemilikNama} onChange={(e) => setPemilikNama(e.target.value)} placeholder="Nama pemilik" />
            </Label>
          </CardContent>
          <div className="mt-3">
            <Checkbox isSelected={hitung.setuju !== null} onChange={ubahSetuju}>
              Finance setuju run {bulan}
              {hitung.setuju ? ` oleh ${hitung.setuju.nama}` : ''}
            </Checkbox>
          </div>
        </section>
      )}

      {hitung.audit.length > 0 && (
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
          buang={() => { setTanyaKunci(false); jalankanKunci(); }}
          sibuk={sibuk}
        />
      </LembarBawah>
    </div>
  );
}
