import { useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { Download, Lock, Wallet } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { useSaklarNominal } from '../komponen/SaklarNominal';
import { StatusAsync, useDaring } from '../komponen/StatusAsync';
import { useAuth } from '../lib/auth';
import { muatSlip } from '../lib/payroll-api';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import { labelTanggalPanjang } from '../lib/tanggal-wib';
import { unduhTerlindungi } from '../lib/unduh';

// Crew ESS slip (Task 7): read-only own slip from the locked snapshot:
// breakdown cards, separate THR/rapel, month + locked badges, PDF download,
// no edit button anywhere. Opening someone else's slip answers 403; the
// server audits every view.

// Payday is the 5th of the next month, so the slip to read is last month's.
function bulanLalu(): string {
  const k = new Date();
  k.setDate(1);
  k.setMonth(k.getMonth() - 1);
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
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

export function SlipGaji({ bulanAwal, kelola = false }: { bulanAwal?: string; kelola?: boolean }) {
  const { kruId, userId } = useParams();
  const lokasi = useLocation();
  const { sesi } = useAuth();
  const today = useToday();
  const bulanAwalKelola = new URLSearchParams(lokasi.search).get('bulan');
  const [bulan, setBulan] = useState(bulanAwal ?? (kelola ? bulanAwalKelola ?? bulanLalu() : bulanLalu()));
  const [unduhSibuk, setUnduhSibuk] = useState(false);
  const [pesanGagal, setPesanGagal] = useState<string | null>(null);
  const daring = useDaring();
  const { tampil, rp, tombol: tombolMata } = useSaklarNominal('nominal slip gaji');

  // HR/Finance open one person's slip from the run screen. The crew route
  // keeps its own :kruId gate below.
  const orangLain = kelola ? (userId ?? '') : '';

  // The :kruId gate is deliberately EXACT: a differently-cased id is someone
  // else's address, not ours. The server refuses other users on its side too.
  const saya = today.data?.siapa?.id ?? today.data?.siapa?.nama ?? sesi?.id ?? sesi?.nama ?? '';
  const kandidat = [today.data?.siapa?.id, today.data?.siapa?.nama, sesi?.id, sesi?.nama].filter(
    (v): v is string => typeof v === 'string' && v !== '',
  );
  const milikOrang = !kelola && typeof kruId === 'string' && kruId !== '' && !kandidat.includes(kruId);

  const slipQ = useQueryAman(['slip-gaji', bulan, kelola ? orangLain : 'saya'], () => muatSlip(bulan, kelola ? orangLain : undefined), { enabled: !milikOrang });
  const baris = slipQ.data ?? null;
  const statusSlip = slipQ.isPending ? 'memuat' as const : slipQ.isError ? 'gagal' as const : 'siap' as const;
  // A present frozen row implies the month is locked (slips only exist frozen).
  const terkunci = baris !== null;
  const judul = kelola ? `Slip gaji · ${baris?.nama ?? orangLain}` : 'Slip gaji';

  if (milikOrang) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="judul-halaman text-ink">{judul}</h1>
        <div role="alert" className={cardVariants({ variant: 'coral' })}>
          <CardTitle>Akses ditolak (403)</CardTitle>
          <p className="mt-1 text-sm text-steel">Slip gaji hanya bisa dibuka oleh pemiliknya. Anda masuk sebagai {saya === '' ? 'tanpa nama' : saya}.</p>
        </div>
      </div>
    );
  }

  const slip = baris?.slip ?? null;
  const potonganLain = baris?.potonganLain ?? [];
  const potongan = slip === null ? 0 : slip.pphTer + slip.bpjsKaryawan.total + slip.dendaTelat + slip.dendaAlpa + potonganLain.reduce((n, p) => n + p.nominal, 0);

  const aksiUnduh = async () => {
    if (unduhSibuk) return;
    setUnduhSibuk(true);
    setPesanGagal(null);
    try {
      const q = `/hris/slip/pdf?bulan=${encodeURIComponent(bulan)}${kelola && orangLain ? `&user_id=${encodeURIComponent(orangLain)}` : ''}`;
      await unduhTerlindungi(q, `slip-gaji-${bulan}.pdf`);
    } catch (e) {
      setPesanGagal(e instanceof Error ? e.message : 'Gagal mengunduh slip gaji.');
    } finally {
      setUnduhSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="judul-halaman text-ink">{judul}</h1>
        <Badge variant="netral">{bulan}</Badge>
        {tombolMata}
        {terkunci ? (
          <Badge variant="sukses"><Lock size={14} aria-hidden /> Terkunci</Badge>
        ) : (
          <Badge variant="tunggu">Belum terkunci</Badge>
        )}
      </div>

      {pesanGagal !== null && (
        <div role="alert" className={cardVariants({ variant: 'coral' })}>
          <CardTitle>Gagal mengunduh</CardTitle>
          <p className="mt-1 text-sm text-steel">{pesanGagal}</p>
        </div>
      )}

      <section aria-label="Periode" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Periode
            <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
          </Label>
          {baris !== null && slip !== null && (
            <div className="flex items-end">
              <Button variant="outline" disabled={unduhSibuk} onClick={() => void aksiUnduh()}>
                <Download size={18} aria-hidden /> {unduhSibuk ? 'Mengunduh…' : 'Unduh PDF'}
              </Button>
            </div>
          )}
        </CardContent>
      </section>

      <StatusAsync
        status={statusSlip}
        kosong={false}
        salah="Gagal memuat slip gaji."
        cobaLagi={() => slipQ.refetch()}
        offline={!daring}
      >
        {() => (
          slip === null || baris === null ? (
            <div role="status" className={cardVariants()}>
              <CardTitle>Belum ada slip</CardTitle>
              <p className="mt-1 text-sm text-steel">
                Slip {bulan} muncul setelah pemilik mengunci run bulan ini. Kalau run sudah dikunci dan slip tetap kosong, minta HR memeriksa struktur gaji Anda.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <section aria-label="Total diterima" className={cardVariants({ variant: 'teal' })}>
                <p className="flex items-center gap-2 text-sm font-medium text-steel">
                  <Wallet size={18} aria-hidden /> Total diterima (THP) · {baris.nama}
                </p>
                <p className="mt-1 text-[40px] font-semibold leading-tight tracking-tight text-ink">{rp(slip.thp)}</p>
                {potongan > 0 && (
                  <p className="mt-1 text-sm text-steel">
                    Kotor {rp(slip.thp + potongan)} - potongan {rp(potongan)}
                  </p>
                )}
                <p className="mt-1 text-xs text-steel">{bulan} · {baris.bank !== '' ? `${baris.bank} ${tampil ? baris.rekening : '••••••'}` : 'rekening belum diisi'}</p>
                {baris.pergantianGaji !== undefined && (
                  <p className="mt-1 text-xs text-steel">Gaji berubah mulai {labelTanggalPanjang(baris.pergantianGaji.tanggal)}</p>
                )}
                <div className="mt-3">
                  <Button variant="putih" disabled={unduhSibuk} onClick={() => void aksiUnduh()}>
                    <Download size={18} aria-hidden /> {unduhSibuk ? 'Mengunduh…' : 'Unduh PDF'}
                  </Button>
                </div>
              </section>

              <section aria-label="Rincian gaji" className="grid grid-cols-2 gap-2 md:grid-cols-3">
                <Kartu tint="bg-sky-light" label="Gaji pokok" nilai={rp(slip.pokok)} />
                {Array.isArray(baris.komponen) && baris.komponen.length > 0 ? (
                  <>
                    {baris.komponen
                      .filter((k) => k.kode !== 'makan' && k.kode !== 'pokok')
                      .map((k) => (
                        <Kartu key={k.kode} tint="bg-mint-light" label={k.nama} nilai={rp(k.nilai)} />
                      ))}
                    {(() => {
                      const kMakan = baris.komponen.find((k) => k.kode === 'makan');
                      const uangMakanMentah = (baris as unknown as { uang_makan?: unknown; uangMakan?: unknown }).uang_makan ?? (baris as unknown as { uangMakan?: unknown }).uangMakan;
                      const nilaiUangMakan = kMakan ? kMakan.nilai : (typeof uangMakanMentah === 'number' ? uangMakanMentah : 0);
                      return (nilaiUangMakan > 0 || kMakan || baris.hariMakanSlip > 0) ? (
                        <Kartu
                          tint="bg-steel-light"
                          label={kMakan?.nama || 'Uang makan'}
                          nilai={rp(nilaiUangMakan)}
                          sub={baris.hariMakanSlip > 0 ? `Uang makan ${baris.hariMakanSlip} hari hadir` : undefined}
                        />
                      ) : null;
                    })()}
                  </>
                ) : (
                  <>
                    <Kartu tint="bg-mint-light" label="Tunj. jabatan" nilai={rp(slip.tunjanganJabatan)} />
                    <Kartu tint="bg-steel-light" label="Transport + makan" nilai={rp(slip.transportMakan)} sub={baris.hariMakanSlip > 0 ? `Uang makan ${baris.hariMakanSlip} hari hadir` : undefined} />
                    <Kartu tint="bg-surface-yellow" label="Tunj. kehadiran" nilai={rp(slip.tunjanganKehadiran)} />
                  </>
                )}
                <Kartu tint="bg-sky-light" label="Lembur" nilai={rp(slip.lembur)} />
                {slip.tunjanganPajak > 0 && <Kartu tint="bg-mint-light" label="Tunj. pajak (net)" nilai={rp(slip.tunjanganPajak)} sub="Agar THP bulat setelah PPh TER" />}
                {slip.thr > 0 && <Kartu tint="bg-surface-yellow" label="THR proporsional" nilai={rp(slip.thr)} />}
                {slip.klaim > 0 && <Kartu tint="bg-teal-light" label="Klaim disetujui" nilai={rp(slip.klaim)} />}
                {baris.tambahan.map((t, i) => <Kartu key={i} tint="bg-surface-yellow" label={t.nama} nilai={rp(t.nominal)} />)}
                {slip.rapel !== 0 && <Kartu tint="bg-steel-light" label="Rapel koreksi" nilai={rp(slip.rapel)} sub="Selisih run terkunci lalu" />}
              </section>

              {potongan > 0 && <section aria-label="Potongan" className={cardVariants({ variant: 'coral' })}>
                <CardTitle>Potongan</CardTitle>
                <dl className="mt-2 flex flex-col gap-1 text-sm text-ink">
                  {slip.pphTer > 0 && <div className="flex justify-between gap-2"><dt>PPh TER</dt><dd className="font-medium">{rp(slip.pphTer)}</dd></div>}
                  {slip.bpjsKaryawan.total > 0 && <div className="flex justify-between gap-2"><dt>BPJS karyawan (kes + JHT + JP)</dt><dd className="font-medium">{rp(slip.bpjsKaryawan.total)}</dd></div>}
                  {potonganLain.map((p, i) => (
                    <div key={i} className="flex justify-between gap-2"><dt>{p.nama}</dt><dd className="font-medium">{rp(p.nominal)}</dd></div>
                  ))}
                  {(slip.dendaTelat + slip.dendaAlpa) > 0 && (
                    <div className="flex justify-between gap-2"><dt>Denda probation</dt><dd className="font-medium">{rp(slip.dendaTelat + slip.dendaAlpa)}</dd></div>
                  )}
                  <div className="flex justify-between gap-2 border-t border-hairline-soft pt-1 font-semibold"><dt>Total potongan</dt><dd>{rp(potongan)}</dd></div>
                </dl>
              </section>}
            </div>
          )
        )}
      </StatusAsync>
    </div>
  );
}
