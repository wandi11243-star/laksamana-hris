import { Link, useSearchParams } from 'react-router';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { useSaklarNominal } from '../../../komponen/SaklarNominal';
import { StatusAsync, useDaring } from '../../../komponen/StatusAsync';
import { bacaTahun, type BulanRingkas } from '../../../lib/payroll-api';
import { namaBulan } from '../../../lib/payroll/persetujuan';
import { useQueryAman } from '../../../lib/query-aman';

// The year at a glance: one tile per month, so a past month is one tap away
// instead of a row of arrow presses. A tile opens that month's payroll.

// Payday works on the month before, so January still opens on last year.
function tahunGajian(): number {
  const k = new Date();
  k.setDate(1);
  k.setMonth(k.getMonth() - 1);
  return k.getFullYear();
}

function status(b: BulanRingkas) {
  if (b.dariTalenta) return { teks: 'Sudah dibayar', varian: 'sukses' } as const;
  if (b.status === 'TERKUNCI') return { teks: 'Terkunci', varian: 'sukses' } as const;
  if (b.status === 'REVIEW') return { teks: 'Menunggu persetujuan', varian: 'info' } as const;
  if (b.status === 'DRAF') return { teks: 'Draf', varian: 'tunggu' } as const;
  return { teks: 'Belum ada', varian: 'netral' } as const;
}

export function RingkasanTahun() {
  const [cari, setCari] = useSearchParams();
  const diminta = cari.get('tahun') ?? '';
  const tahun = /^20\d{2}$/.test(diminta) ? Number(diminta) : tahunGajian();
  const gantiTahun = (t: number) => setCari({ tahun: String(t) }, { replace: true });
  const daring = useDaring();
  const { rp, tombol: tombolMata } = useSaklarNominal('nominal gaji');
  const q = useQueryAman(['payroll-tahun', String(tahun)], () => bacaTahun(tahun));
  const data = q.data ?? null;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="judul-halaman flex items-center gap-1 text-ink">Gaji bulanan {tombolMata}</h1>
          <p className="mt-1 max-w-prose text-sm text-slate">Pilih bulan untuk membuka rinciannya.</p>
        </div>
        <div role="group" aria-label="Tahun" className="flex items-center gap-1">
          <Button type="button" size="icon" variant="ghost" aria-label="Tahun sebelumnya" disabled={tahun <= 2000} onClick={() => gantiTahun(tahun - 1)}>
            <CaretLeft size={20} aria-hidden />
          </Button>
          <span aria-live="polite" className="min-w-20 text-center text-lg font-semibold tabular-nums text-ink">{tahun}</span>
          <Button type="button" size="icon" variant="ghost" aria-label="Tahun berikutnya" disabled={tahun >= new Date().getFullYear()} onClick={() => gantiTahun(tahun + 1)}>
            <CaretRight size={20} aria-hidden />
          </Button>
        </div>
      </header>

      <StatusAsync
        status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah="Gagal memuat ringkasan gaji."
        cobaLagi={() => void q.refetch()}
        offline={!daring}
      >
        {() =>
          data && (
            <>
              <section aria-label={`Total ${tahun}`} className={cardVariants()}>
                <p className="text-xs text-slate">Total dibayar {tahun}</p>
                <p className="text-[24px] font-semibold tracking-tight tabular-nums text-ink">{rp(data.total)}</p>
                <p className="text-xs text-slate">Hanya bulan yang sudah dikunci.</p>
              </section>
              <ul aria-label={`Bulan ${tahun}`} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {data.bulan.map((b) => {
                  const s = status(b);
                  return (
                    <li key={b.bulan}>
                      <Link
                        to={`/kelola/payroll/run?bulan=${b.bulan}`}
                        className={cn(cardVariants(), 'flex h-full flex-col gap-2 text-ink transition-shadow hover:shadow-panel-hover focus-visible:outline-2 focus-visible:outline-ring')}
                      >
                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-display text-base font-bold">{namaBulan(b.bulan).split(' ')[0]}</span>
                          <Badge variant={s.varian}>{s.teks}</Badge>
                        </span>
                        {b.total !== null ? (
                          <>
                            <span className="text-lg font-semibold tabular-nums">{rp(b.total)}</span>
                            <span className="text-xs text-slate">{b.jumlahOrang} orang</span>
                          </>
                        ) : (
                          <span className="text-sm text-slate">{b.status === 'BELUM' ? 'Belum disusun' : 'Buka untuk melihat angkanya'}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )
        }
      </StatusAsync>
    </div>
  );
}
