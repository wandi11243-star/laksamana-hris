import { ArrowRight, Check, Clock, X } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import type { RunBaca } from '../../../lib/payroll-api';

export interface Tahap4FinanceProps {
  run: RunBaca | null;
  setujui: () => void;
  bukaKembalikan: () => void;
  sibuk: boolean;
  perluSusun: boolean;
  financeSaja: boolean;
  bolehFinance: boolean;
  terkunci: boolean;
  rp: (n: number) => string;
  onLanjut: () => void;
}

export function Tahap4Finance({
  run,
  setujui,
  bukaKembalikan,
  sibuk,
  perluSusun,
  financeSaja: _financeSaja,
  bolehFinance,
  terkunci,
  rp,
  onLanjut,
}: Tahap4FinanceProps) {
  const sudahDisetujui = run?.disetujui_finance === true;
  const adaCatatan = (run?.catatan_finance ?? '').trim() !== '';

  return (
    <section aria-label="4. Pemeriksaan Finance" className={`${cardVariants()} flex flex-col gap-4`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-yellow-dark">TAHAP 4</span>
            <CardTitle className="text-xl">Pemeriksaan Finance</CardTitle>
          </div>
          <p className="mt-1 text-sm text-steel">
            Finance memeriksa keabsahan draf, lembur, dan bonus/potongan sebelum diteruskan ke Pemilik untuk dikunci.
          </p>
        </div>

        {sudahDisetujui && (
          <Button onClick={onLanjut} variant="outline" size="sm" className="self-start sm:self-auto shrink-0">
            Lanjut ke Pemilik mengunci
            <ArrowRight size={16} weight="bold" aria-hidden />
          </Button>
        )}
      </div>

      {/* Status Persetujuan */}
      <div className="rounded-xl border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-steel">
            Status Pemeriksaan
          </span>
          {sudahDisetujui ? (
            <Badge variant="sukses">Disetujui Finance</Badge>
          ) : (
            <Badge variant="tunggu">Menunggu Finance</Badge>
          )}
        </div>

        <div className="mt-2 text-sm text-ink">
          {sudahDisetujui ? (
            <p className="flex items-center gap-2 font-medium text-moss-dark">
              <Check size={18} weight="bold" aria-hidden />
              Draf telah disetujui Finance{run?.disetujui_finance_oleh ? ` oleh ${run.disetujui_finance_oleh}` : ''}. Sekarang siap dikunci oleh Pemilik.
            </p>
          ) : (
            <p className="flex items-center gap-2 text-steel">
              <Clock size={18} aria-hidden />
              Menunggu Finance memeriksa draf.
            </p>
          )}
        </div>

        {adaCatatan && (
          <div className="mt-3 rounded-lg border border-rose-light bg-rose-light/40 p-3 text-xs text-coral-dark">
            <p className="font-semibold">Catatan Finance:</p>
            <p className="mt-0.5">{run?.catatan_finance}</p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline-soft pt-3 text-xs text-steel">
          <span>
            Total draf THP yang diperiksa: <strong className="text-sm font-bold text-ink">{rp(run?.total_thp ?? 0)}</strong> ({run?.baris.length ?? 0} kru)
          </span>
          {run?.sidik_draf && (
            <span className="font-mono text-[11px] text-stone">
              Sidik: {run.sidik_draf.slice(0, 12)}…
            </span>
          )}
        </div>
      </div>

      {/* Tindakan Utama: Setujui / Kembalikan */}
      {!terkunci && (
        <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-canvas p-4">
          <h3 className="text-sm font-semibold text-ink">Tindakan Finance</h3>

          {bolehFinance ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-steel">
                {perluSusun
                  ? 'Draf belum disusun atau data berubah. Susun draf di Tahap 3 terlebih dahulu.'
                  : sudahDisetujui
                    ? 'Draf sudah disetujui. Anda tetap dapat mengembalikan draf ke HR bila ada koreksi baru sebelum dikunci.'
                    : 'Sebagai staf Finance, setujui draf ini bila semua komponen sudah benar, atau kembalikan ke HR dengan catatan.'}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!sudahDisetujui && (
                  <Button
                    onClick={() => void setujui()}
                    disabled={sibuk || perluSusun}
                  >
                    <Check size={18} weight="bold" aria-hidden />
                    {sibuk ? 'Menyetujui…' : 'Setujui draf'}
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={bukaKembalikan}
                  disabled={sibuk || !run || run.status === 'BELUM'}
                >
                  <X size={18} aria-hidden />
                  Kembalikan ke HR
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-steel">
              Anda masuk dengan akun HR/Kru. Persetujuan draf hanya dapat dilakukan oleh pengguna dengan hak Finance (penyusun draf tidak dapat menyetujui draf sendiri).
            </p>
          )}
        </div>
      )}
    </section>
  );
}
