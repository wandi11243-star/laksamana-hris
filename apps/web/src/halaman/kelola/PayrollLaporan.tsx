import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChartBar, Download } from '@phosphor-icons/react';
import type { Divisi, Karyawan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { klien } from '../../lib/api';
import { getPengaturan } from '../../lib/payroll-store/pengaturan';
import { muatLaporanServer } from '../../lib/payroll-api';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { barisTerkunci, bonusSlip, normalNama, type BarisTerkunci } from '../../lib/payroll-store/beku';
import { ambilRun, tambahAuditPayroll } from '../../lib/payroll-store/simpan';
import { useQueryAman } from '../../lib/query-aman';
import { susunRun } from './PayrollRun';

// Payroll cost report (Task 7): month + division filter, totals for salary +
// overtime + claims + THR + rapel + bonus + employer BPJS, xlsx export.
// Locked snapshot first, live draft preview only while the run is still open.
// Every report view is audit-logged, like the crew slip.
//
// Explicit cost decision: rapel (positive or negative correction) and bonus
// are employer cost, so both join the total and the export — even though the
// crew slip shows THP from the engine and bonus on its own card.

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

const SUDAH_LOG = new Set<string>();

export interface RingkasBiaya {
  gaji: number;
  lembur: number;
  klaim: number;
  thr: number;
  rapel: number;
  bonus: number;
  bpjsPerusahaan: number;
  semua: number;
}

// Pure cost rollup over locked (or draft-preview) rows: unit-tested, so a
// new engine component cannot silently drop out of the report.
export function ringkasBiaya(baris: Array<{ slip: BarisTerkunci['slip'] }>): RingkasBiaya {
  let gaji = 0;
  let lembur = 0;
  let klaim = 0;
  let thr = 0;
  let rapel = 0;
  let bonus = 0;
  let bpjsPerusahaan = 0;
  for (const b of baris) {
    const s = b.slip;
    gaji += s.pokok + s.tunjanganJabatan + s.transportMakan + s.tunjanganKehadiran + s.tunjanganPajak;
    lembur += s.lembur;
    klaim += s.klaim;
    thr += s.thr;
    rapel += s.rapel;
    bonus += bonusSlip(s);
    bpjsPerusahaan += s.bpjsPerusahaan.total;
  }
  return { gaji, lembur, klaim, thr, rapel, bonus, bpjsPerusahaan, semua: gaji + lembur + klaim + thr + rapel + bonus + bpjsPerusahaan };
}

// Read-only probe: never throws, so the report degrades instead of erroring
// when nothing is stored yet.
function runTerkunci(bulan: string): boolean {
  try {
    return ambilRun(bulan)?.terkunci === true;
  } catch {
    return false;
  }
}

export function PayrollLaporan() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const [divisi, setDivisi] = useState('');
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const daring = useDaring();

  const divisiQ = useQueryAman(['laporan-divisi'], async (): Promise<Divisi[]> => {
    try {
      const jawab = await klien.get<Divisi[]>('/hris/kelola/divisi');
      return Array.isArray(jawab) ? jawab : [];
    } catch {
      return [];
    }
  });
  const kruQ = useQueryAman(['laporan-karyawan'], async (): Promise<Karyawan[]> => {
    try {
      const jawab = await klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif');
      return Array.isArray(jawab) ? jawab : [];
    } catch {
      return [];
    }
  });

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());
  // Server mode reads the frozen employer-cost snapshot (total + per-person
  // totals); component breakdowns stay a local-preview feature.
  const server = pengaturanQ.data?.sumberData === 'server';
  const laporanServerQ = useQueryAman(
    ['laporan-payroll-server', bulan, divisi],
    async () => muatLaporanServer(bulan, divisi === '' ? undefined : divisi),
    { enabled: server },
  );

  // Locked rows when the month is frozen, draft preview while still open —
  // the same source-of-truth order as the run screen. Server mode skips the
  // local preview and renders the frozen snapshot below instead.
  const baris = useMemo((): BarisTerkunci[] => {
    if (server) return [];
    const beku = barisTerkunci(bulan);
    if (beku.length > 0) return beku;
    if (!runTerkunci(bulan)) {
      try {
        return susunRun(bulan).map((b) => ({ kru: b.kru, nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip }));
      } catch {
        return [];
      }
    }
    return [];
  }, [bulan, server]);

  const laporanServer = server ? (laporanServerQ.data ?? null) : null;

  // A returned server snapshot implies the month is locked (the backend
  // refuses laporan on unlocked months with 409 run_belum_terkunci).
  const terkunci = server ? (laporanServer?.baris.length ?? 0) > 0 : runTerkunci(bulan);

  // Division lookup: server user_id exact first, then the display name
  // (normalised) — but a name shared by two crew (even across divisions)
  // maps to NOBODY, so a duplicate name never lands in the wrong division.
  const petaDivisi = useMemo(() => {
    const tepat = new Map<string, string>();
    const hitungNama = new Map<string, number>();
    const daftar = kruQ.data ?? [];
    for (const k of daftar) {
      if (!k.divisi) continue;
      tepat.set(k.user_id, k.divisi.nama);
      const kunci = `nama:${normalNama(k.nama)}`;
      hitungNama.set(kunci, (hitungNama.get(kunci) ?? 0) + 1);
    }
    const namaUnik = new Map<string, string>();
    for (const k of daftar) {
      if (!k.divisi) continue;
      const kunci = `nama:${normalNama(k.nama)}`;
      if (hitungNama.get(kunci) === 1) namaUnik.set(kunci, k.divisi.nama);
    }
    return { tepat, namaUnik };
  }, [kruQ.data]);

  const divisiBaris = useCallback(
    (b: BarisTerkunci): string =>
      petaDivisi.tepat.get(b.kru) ??
      petaDivisi.namaUnik.get(`nama:${normalNama(b.nama)}`) ??
      petaDivisi.namaUnik.get(`nama:${normalNama(b.kru)}`) ??
      '-',
    [petaDivisi],
  );

  const tampil = useMemo(
    () => (divisi === '' ? baris : baris.filter((b) => divisiBaris(b) === divisi)),
    [baris, divisi, divisiBaris],
  );

  const total = useMemo(() => ringkasBiaya(tampil), [tampil]);

  useEffect(() => {
    if (server) return;
    const kunci = `${bulan}:${divisi}`;
    if (SUDAH_LOG.has(kunci) || baris.length === 0) return;
    SUDAH_LOG.add(kunci);
    try {
      // Audit tanpa nominal biaya: hanya fakta buka laporan + cakupan.
      tambahAuditPayroll(`buka laporan payroll ${bulan}`, [
        `divisi: ${divisi === '' ? 'semua' : divisi}`,
        `baris: ${baris.length}`,
      ]);
    } catch {
      // Audit must never block the report itself.
    }
  }, [bulan, divisi, baris.length, server]);

  const memuat = divisiQ.isPending || kruQ.isPending || (server && laporanServerQ.isPending);
  const gagal = divisiQ.isError || kruQ.isError || (server && laporanServerQ.isError);

  const ekspor = async () => {
    if (eksporSibuk) return;
    setEksporSibuk(true);
    setSalah('');
    try {
      if (server) {
        if (!laporanServer || laporanServer.baris.length === 0) return;
        const lembar = laporanServer.baris.map((b) => ({ kru: b.user_id, nama: b.nama, divisi: b.divisi, total: b.total }));
        await eksporXlsx(`laporan-payroll-${bulan}${divisi === '' ? '' : `-${divisi}`}${terkunci ? '' : '-draft'}.xlsx`, [[bulan, lembar]]);
        return;
      }
      if (tampil.length === 0) return;
      const lembar = tampil.map((b) => ({
        kru: b.kru,
        nama: b.nama,
        divisi: divisiBaris(b),
        gaji_pokok_tunjangan: b.slip.pokok + b.slip.tunjanganJabatan + b.slip.transportMakan + b.slip.tunjanganKehadiran + b.slip.tunjanganPajak,
        lembur: b.slip.lembur,
        klaim: b.slip.klaim,
        thr: b.slip.thr,
        rapel: b.slip.rapel,
        bonus: bonusSlip(b.slip),
        bpjs_perusahaan: b.slip.bpjsPerusahaan.total,
      }));
      await eksporXlsx(`laporan-payroll-${bulan}${divisi === '' ? '' : `-${divisi}`}${terkunci ? '' : '-draft'}.xlsx`, [[bulan, lembar]]);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengekspor laporan.');
    } finally {
      setEksporSibuk(false);
    }
  };

  if (memuat || gagal) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Laporan payroll</h1>
        <StatusAsync
          status={memuat ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat data divisi/karyawan."
          cobaLagi={() => { void divisiQ.refetch(); void kruQ.refetch(); }}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Laporan payroll" className={cardVariants({ variant: 'teal' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <ChartBar size={18} aria-hidden /> Biaya perusahaan bulan {bulan}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-[26px] font-semibold tracking-tight text-ink">Laporan payroll</h1>
          <Badge variant="netral">{bulan}</Badge>
          {terkunci ? <Badge variant="sukses">Terkunci</Badge> : <Badge variant="tunggu">Preview draf</Badge>}
        </div>
        <p className="mt-1 max-w-prose text-sm text-steel">Biaya gaji per divisi per bulan: gaji + lembur + klaim + THR + rapel + bonus + BPJS perusahaan.</p>
        <p className="mt-3 text-sm text-steel">
          Total biaya{' '}
          <span className="text-[24px] font-semibold tracking-tight text-ink">
            {server ? rp(laporanServer?.total ?? 0) : rp(total.semua)}
          </span>
          {!server && <span> · {tampil.length} kru{divisi !== '' ? ` · ${divisi}` : ''}</span>}
          {server && <span> · {laporanServer?.jumlah_orang ?? 0} orang</span>}
        </p>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      <section aria-label="Filter" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Bulan
            <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
          </Label>
          <Label>
            Divisi
            <NativeSelect value={divisi} onChange={(e) => setDivisi(e.target.value)} aria-label="Filter divisi">
              <option value="">Semua divisi</option>
              {(divisiQ.data ?? []).map((d) => (
                <option key={d.id} value={d.nama}>{d.nama}</option>
              ))}
            </NativeSelect>
          </Label>
        </CardContent>
      </section>

      <section aria-label="Total biaya" className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {server ? (
          <>
            <div className="rounded-2xl bg-coral-light p-4">
              <p className="text-[13px] font-medium text-steel">Total biaya</p>
              <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(laporanServer?.total ?? 0)}</p>
            </div>
            <div className="rounded-2xl bg-teal-light p-4">
              <p className="text-[13px] font-medium text-steel">Jumlah orang</p>
              <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{laporanServer?.jumlah_orang ?? 0}</p>
            </div>
          </>
        ) : (
          <>
        <div className="rounded-2xl bg-sky-light p-4">
          <p className="text-[13px] font-medium text-steel">Gaji + tunjangan</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.gaji)}</p>
        </div>
        <div className="rounded-2xl bg-mint-light p-4">
          <p className="text-[13px] font-medium text-steel">Lembur</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.lembur)}</p>
        </div>
        <div className="rounded-2xl bg-steel-light p-4">
          <p className="text-[13px] font-medium text-steel">Klaim</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.klaim)}</p>
        </div>
        <div className="rounded-2xl bg-surface-yellow p-4">
          <p className="text-[13px] font-medium text-steel">THR</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.thr)}</p>
        </div>
        <div className="rounded-2xl bg-steel-light p-4">
          <p className="text-[13px] font-medium text-steel">Rapel</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.rapel)}</p>
        </div>
        <div className="rounded-2xl bg-mint-light p-4">
          <p className="text-[13px] font-medium text-steel">Bonus</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.bonus)}</p>
        </div>
        <div className="rounded-2xl bg-teal-light p-4">
          <p className="text-[13px] font-medium text-steel">BPJS perusahaan</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.bpjsPerusahaan)}</p>
        </div>
        <div className="rounded-2xl bg-coral-light p-4">
          <p className="text-[13px] font-medium text-steel">Total biaya</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{rp(total.semua)}</p>
        </div>
          </>
        )}
      </section>

      <section aria-label="Rincian divisi" className={cardVariants()}>
        <CardTitle>Rincian · {divisi === '' ? 'semua divisi' : divisi}</CardTitle>
        {server ? (
          (laporanServer?.baris.length ?? 0) === 0 ? (
            <p className="mt-2 text-sm text-steel">Belum ada data - mulai dari mengunci run di layar Run payroll.</p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-steel">
                    <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                    <th scope="col" className="py-1 pr-2 font-medium">Divisi</th>
                    <th scope="col" className="py-1 pr-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(laporanServer?.baris ?? []).map((b) => (
                    <tr key={b.user_id} className="border-t border-hairline-soft text-ink">
                      <td className="py-1 pr-2">{b.nama}</td>
                      <td className="py-1 pr-2">{b.divisi}</td>
                      <td className="py-1 pr-2 text-right">{rp(b.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          tampil.length === 0 ? (
          <p className="mt-2 text-sm text-steel">Belum ada data - mulai dari mengunci run di layar Run payroll.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-steel">
                  <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                  <th scope="col" className="py-1 pr-2 font-medium">Divisi</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Gaji</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Lembur</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Klaim</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">THR</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Rapel</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Bonus</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">BPJS perusahaan</th>
                </tr>
              </thead>
              <tbody>
                {tampil.map((b) => (
                  <tr key={b.kru} className="border-t border-hairline-soft text-ink">
                    <td className="py-1 pr-2">{b.nama}</td>
                    <td className="py-1 pr-2">{divisiBaris(b)}</td>
                    <td className="py-1 pr-2 text-right">{rp(b.slip.pokok + b.slip.tunjanganJabatan + b.slip.transportMakan + b.slip.tunjanganKehadiran + b.slip.tunjanganPajak)}</td>
                    <td className="py-1 pr-2 text-right">{rp(b.slip.lembur)}</td>
                    <td className="py-1 pr-2 text-right">{rp(b.slip.klaim)}</td>
                    <td className="py-1 pr-2 text-right">{rp(b.slip.thr)}</td>
                    <td className="py-1 pr-2 text-right">{rp(b.slip.rapel)}</td>
                    <td className="py-1 pr-2 text-right">{rp(bonusSlip(b.slip))}</td>
                    <td className="py-1 pr-2 text-right">{rp(b.slip.bpjsPerusahaan.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
        )}
        <div className="mt-3">
          <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk || (server ? (laporanServer?.baris.length ?? 0) === 0 : tampil.length === 0)}>
            <Download size={18} aria-hidden /> {eksporSibuk ? 'Mengekspor…' : 'Ekspor xlsx'}
          </Button>
        </div>
      </section>
    </div>
  );
}
