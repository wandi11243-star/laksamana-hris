import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Lock, Printer, Wallet } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { StatusAsync, useDaring } from '../komponen/StatusAsync';
import { useAuth } from '../lib/auth';
import { bonusSlip, cariBaris, type BarisTerkunci } from '../lib/payroll-store/beku';
import { getPengaturan } from '../lib/payroll-store/pengaturan';
import { muatSlipServer } from '../lib/payroll-api';
import { ambilRun, tambahAuditPayroll } from '../lib/payroll-store/simpan';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';

// Crew ESS slip (Task 7): read-only own slip from the locked snapshot —
// breakdown cards, separate THR/rapel (and bonus when present), month +
// locked badges, print button, no edit button anywhere. Opening someone
// else's slip answers 403; every salary view is audit-logged.

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// Idempotent salary-view log: one entry per month+crew even under StrictMode
// double effects.
const SUDAH_LOG = new Set<string>();

function catatBuka(bulan: string, baris: BarisTerkunci): void {
  const kunci = `${bulan}:${baris.kru}`;
  if (SUDAH_LOG.has(kunci)) return;
  SUDAH_LOG.add(kunci);
  try {
    // Audit tanpa nominal gaji: hanya fakta buka slip, bukan THP.
    tambahAuditPayroll(`buka slip ${bulan} (${baris.nama})`, []);
  } catch {
    // Audit must never block the slip itself.
  }
}

function Kartu({ tint, label, nilai, sub }: { tint: string; label: string; nilai: string; sub?: string }) {
  return (
    <div className={`rounded-2xl p-4 ${tint}`}>
      <p className="text-[13px] font-medium text-steel">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{nilai}</p>
      {sub !== undefined && sub !== '' && <p className="mt-0.5 text-xs text-steel">{sub}</p>}
    </div>
  );
}

export function SlipGaji({ bulanAwal }: { bulanAwal?: string }) {
  const { kruId } = useParams();
  const { sesi } = useAuth();
  const today = useToday();
  const [bulan, setBulan] = useState(bulanAwal ?? bulanBerjalan());
  const cetakRef = useRef<HTMLDivElement | null>(null);
  const daring = useDaring();
  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());

  // Own identity: server id first, then the local session name. Row matching
  // is match-by-nama (exact key, then exact raw name, then normalised name
  // only when unique — a collision resolves to nobody, never to someone
  // else's slip). The :kruId gate below is deliberately EXACT: a
  // differently-cased id is someone else's address, not ours.
  const saya = today.data?.siapa?.id ?? today.data?.siapa?.nama ?? sesi?.id ?? sesi?.nama ?? '';
  const kandidat = [today.data?.siapa?.id, today.data?.siapa?.nama, sesi?.id, sesi?.nama].filter(
    (v): v is string => typeof v === 'string' && v !== '',
  );
  const milikOrang = typeof kruId === 'string' && kruId !== '' && !kandidat.includes(kruId);
  const cari = milikOrang ? [] : kruId !== undefined && kruId !== '' ? [kruId, ...kandidat] : kandidat;

  const slipQ = useQueryAman(
    ['slip-gaji', bulan, kruId ?? saya],
    async () => (cari.length === 0 ? null : cariBaris(bulan, cari)),
    { enabled: !milikOrang && cari.length > 0 && pengaturanQ.data?.sumberData !== 'server' },
  );
  // Server mode reads the frozen snapshot scoped to the caller (asking for
  // another user is a client-side 403 above and a server 403 below); the
  // server audits the opening itself, so the local audit log stays local-only.
  const server = pengaturanQ.data?.sumberData === 'server';
  const slipServerQ = useQueryAman(
    ['slip-gaji-server', bulan],
    async () => muatSlipServer(bulan),
    { enabled: server && !milikOrang },
  );
  const baris = server ? (slipServerQ.data ?? null) : (slipQ.data ?? null);
  const statusSlip = server
    ? (slipServerQ.isPending ? 'memuat' as const : slipServerQ.isError ? 'gagal' as const : 'siap' as const)
    : (slipQ.isPending ? 'memuat' as const : slipQ.isError ? 'gagal' as const : 'siap' as const);
  const cobaLagi = () => { void slipQ.refetch(); void slipServerQ.refetch(); };
  // A present frozen row implies the month is locked (slips only exist frozen).
  const terkunci = server ? baris !== null : ambilRunSafe(bulan);

  useEffect(() => {
    if (!server && baris) catatBuka(bulan, baris);
  }, [bulan, baris, server]);

  if (milikOrang) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Slip gaji</h1>
        <div role="alert" className={cardVariants({ variant: 'coral' })}>
          <CardTitle>Akses ditolak (403)</CardTitle>
          <p className="mt-1 text-sm text-steel">Slip gaji hanya bisa dibuka oleh pemiliknya. Anda masuk sebagai {saya === '' ? 'tanpa nama' : saya}.</p>
        </div>
      </div>
    );
  }

  const slip = baris?.slip ?? null;
  // Bonus rides outside the engine (kasbon/bonus phase): rendered on its own
  // card only when a snapshot actually carries one.
  const bonus = slip === null ? 0 : bonusSlip(slip);
  const potongan = slip === null ? 0 : slip.pphTer + slip.bpjsKaryawan.total + slip.dendaTelat + slip.dendaAlpa;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Slip gaji</h1>
        <Badge variant="netral">{bulan}</Badge>
        {terkunci ? (
          <Badge variant="sukses"><Lock size={14} aria-hidden /> Terkunci</Badge>
        ) : (
          <Badge variant="tunggu">Belum terkunci</Badge>
        )}
      </div>

      <section aria-label="Periode" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Periode
            <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
          </Label>
          <div className="flex items-end">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer size={18} aria-hidden /> Unduh / cetak
            </Button>
          </div>
        </CardContent>
      </section>

      <StatusAsync
        status={statusSlip}
        kosong={false}
        salah="Gagal memuat slip gaji."
        cobaLagi={cobaLagi}
        offline={!daring}
      >
        {() => (
          slip === null || baris === null ? (
            <div role="status" className={cardVariants()}>
              <CardTitle>Belum ada slip</CardTitle>
              <p className="mt-1 text-sm text-steel">
                Belum ada data - {terkunci ? 'run terkunci tidak memuat baris untuk Anda; minta HR memeriksa struktur gaji Anda.' : `mulai dari penguncian run: slip ${bulan} muncul setelah pemilik mengunci run bulan ini.`}
              </p>
            </div>
          ) : (
            <div ref={cetakRef} className="flex flex-col gap-4">
              <section aria-label="Total diterima" className={cardVariants({ variant: 'teal' })}>
                <p className="flex items-center gap-2 text-sm font-medium text-steel">
                  <Wallet size={18} aria-hidden /> Total diterima (THP) · {baris.nama}
                </p>
                <p className="mt-1 text-[40px] font-semibold leading-tight tracking-tight text-ink">{rp(slip.thp)}</p>
                <p className="mt-1 text-sm text-steel">
                  Kotor {rp(slip.thp + potongan)} - potongan {rp(potongan)}
                </p>
                <p className="mt-1 text-xs text-steel">{bulan} · {baris.bank !== '' ? `${baris.bank} ${baris.rekening}` : 'rekening belum diisi'} · dibulatkan ke rupiah</p>
                <div className="mt-3">
                  <Button variant="putih" onClick={() => window.print()}>
                    <Printer size={18} aria-hidden /> Unduh / cetak
                  </Button>
                </div>
              </section>

              <section aria-label="Rincian gaji" className="grid grid-cols-2 gap-2 md:grid-cols-3">
                <Kartu tint="bg-sky-light" label="Gaji pokok" nilai={rp(slip.pokok)} />
                <Kartu tint="bg-mint-light" label="Tunj. jabatan" nilai={rp(slip.tunjanganJabatan)} />
                <Kartu tint="bg-steel-light" label="Transport + makan" nilai={rp(slip.transportMakan)} />
                <Kartu tint="bg-surface-yellow" label="Tunj. kehadiran" nilai={rp(slip.tunjanganKehadiran)} />
                <Kartu tint="bg-sky-light" label="Lembur" nilai={rp(slip.lembur)} />
                <Kartu tint="bg-mint-light" label="Tunj. pajak (net)" nilai={rp(slip.tunjanganPajak)} sub="Agar THP bulat setelah PPh TER" />
                {slip.thr > 0 && <Kartu tint="bg-surface-yellow" label="THR proporsional" nilai={rp(slip.thr)} />}
                {slip.klaim > 0 && <Kartu tint="bg-teal-light" label="Klaim disetujui" nilai={rp(slip.klaim)} />}
                {slip.rapel !== 0 && <Kartu tint="bg-steel-light" label="Rapel koreksi" nilai={rp(slip.rapel)} sub="Selisih run terkunci lalu" />}
                {bonus > 0 && <Kartu tint="bg-mint-light" label="Bonus" nilai={rp(bonus)} />}
              </section>

              <section aria-label="Potongan" className={cardVariants({ variant: 'coral' })}>
                <CardTitle>Potongan</CardTitle>
                <dl className="mt-2 flex flex-col gap-1 text-sm text-ink">
                  <div className="flex justify-between gap-2"><dt>PPh TER</dt><dd className="font-medium">{rp(slip.pphTer)}</dd></div>
                  <div className="flex justify-between gap-2"><dt>BPJS karyawan (kes + JHT + JP)</dt><dd className="font-medium">{rp(slip.bpjsKaryawan.total)}</dd></div>
                  {(slip.dendaTelat + slip.dendaAlpa) > 0 && (
                    <div className="flex justify-between gap-2"><dt>Denda probation</dt><dd className="font-medium">{rp(slip.dendaTelat + slip.dendaAlpa)}</dd></div>
                  )}
                  <div className="flex justify-between gap-2 border-t border-hairline-soft pt-1 font-semibold"><dt>Total potongan</dt><dd>{rp(potongan)}</dd></div>
                </dl>
              </section>
            </div>
          )
        )}
      </StatusAsync>
    </div>
  );
}

// Read-only probe: never throws, so the slip screen degrades to "belum
// terkunci" instead of an error card when nothing is stored yet.
function ambilRunSafe(bulan: string): boolean {
  try {
    return ambilRun(bulan)?.terkunci === true;
  } catch {
    return false;
  }
}
