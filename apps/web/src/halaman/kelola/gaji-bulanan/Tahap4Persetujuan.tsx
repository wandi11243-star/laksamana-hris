import { Link } from 'react-router';
import { ArrowRight, Check, Clock, Lock, X } from '@phosphor-icons/react';
import type { PeranPersetujuan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import type { RunBaca } from '../../../lib/payroll-api';
import {
  jumlahSetuju,
  LABEL_PERAN,
  persetujuanTerakhir,
  URUTAN_PERAN,
  waktuWib,
} from '../../../lib/payroll/persetujuan';

export interface Tahap4PersetujuanProps {
  run: RunBaca | null;
  setujui: (peran: PeranPersetujuan) => void;
  bukaKembalikan: () => void;
  bolehKembalikan: boolean;
  sibuk: boolean;
  perluSusun: boolean;
  terkunci: boolean;
  prasyarat: { kode: string; jumlah: number; pesan: string }[];
  tautanPrasyarat: Record<string, string>;
  rp: (n: number) => string;
  onLanjut: () => void;
}

// Three approvals in any order (HR, Finance, Owner). The third one locks the
// run on the server, so the button of the last missing role is held back
// while the lock queue is not empty.
export function Tahap4Persetujuan({
  run,
  setujui,
  bukaKembalikan,
  bolehKembalikan,
  sibuk,
  perluSusun,
  terkunci,
  prasyarat,
  tautanPrasyarat,
  rp,
  onLanjut,
}: Tahap4PersetujuanProps) {
  const persetujuan = run?.persetujuan ?? { hr: null, finance: null, owner: null };
  const peranSaya = run?.peran_saya ?? [];
  const jumlah = jumlahSetuju(persetujuan);
  const adaCatatan = (run?.catatan_finance ?? '').trim() !== '';
  const drafAda = run !== null && run.status !== 'BELUM';

  return (
    <section aria-label="4. Persetujuan" className={`${cardVariants()} flex flex-col gap-4`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-yellow-dark">TAHAP 4</span>
            <CardTitle className="text-xl">Persetujuan</CardTitle>
          </div>
          <p className="mt-1 text-sm text-steel">
            HR, Finance, dan Owner masing-masing menyetujui draf yang sama, urutannya bebas. Persetujuan ketiga
            langsung mengunci gaji bulan ini.
          </p>
        </div>
        {terkunci && (
          <Button onClick={onLanjut} variant="outline" size="sm" className="self-start sm:self-auto shrink-0">
            Lanjut ke Pembayaran &amp; Slip
            <ArrowRight size={16} weight="bold" aria-hidden />
          </Button>
        )}
      </div>

      {terkunci && (
        <p className="flex items-center gap-2 rounded-xl border border-teal-light bg-teal-light/30 p-3.5 text-sm font-medium text-moss-dark">
          <Lock size={18} weight="bold" aria-hidden />
          Gaji bulan ini sudah terkunci
          {run?.kunci_oleh ? ` oleh ${run.kunci_oleh}` : ''}. Slip dan file bank tidak bisa diubah lagi.
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-steel">Status persetujuan</span>
        <span className="text-xs font-semibold text-ink">{jumlah} dari 3 disetujui</span>
      </div>

      <ul aria-label="Persetujuan per peran" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {URUTAN_PERAN.map((peran) => {
          const catat = persetujuan[peran];
          const bolehSetuju = !terkunci && catat === null && peranSaya.includes(peran);
          const terakhir = persetujuanTerakhir(persetujuan, peran);
          const tertahanAntrean = terakhir && prasyarat.length > 0;
          return (
            <li
              key={peran}
              aria-label={`Persetujuan ${LABEL_PERAN[peran]}`}
              className="flex min-w-0 flex-col gap-2 rounded-xl border border-hairline bg-surface p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{LABEL_PERAN[peran]}</span>
                {catat ? <Badge variant="sukses">Disetujui</Badge> : <Badge variant="tunggu">Menunggu</Badge>}
              </div>
              {catat ? (
                <p className="flex items-start gap-1.5 text-xs font-medium text-moss-dark">
                  <Check size={16} weight="bold" className="mt-px shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    Disetujui {catat.oleh}
                    {waktuWib(catat.at) !== '' ? ` · ${waktuWib(catat.at)}` : ''}
                  </span>
                </p>
              ) : (
                <p className="flex items-center gap-1.5 text-xs text-steel">
                  <Clock size={16} aria-hidden />
                  Menunggu {LABEL_PERAN[peran]}
                </p>
              )}
              {bolehSetuju && (
                <Button
                  size="sm"
                  className="mt-1 w-full"
                  onClick={() => setujui(peran)}
                  disabled={sibuk || perluSusun || tertahanAntrean}
                >
                  <Check size={16} weight="bold" aria-hidden />
                  Setuju sebagai {LABEL_PERAN[peran]}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      {!terkunci && drafAda && perluSusun && (
        <p className="text-xs font-medium text-coral-dark">
          Draf belum disusun atau datanya berubah. Susun draf di Tahap 3 dulu, baru bisa disetujui.
        </p>
      )}

      {!terkunci && prasyarat.length > 0 && (
        <div className="rounded-xl border border-hairline bg-canvas p-4">
          <p className="text-xs font-semibold text-coral-dark">
            Persetujuan terakhir mengunci gaji, dan itu belum bisa selama ini belum selesai:
          </p>
          <ul className="mt-1.5 flex flex-col gap-1.5 text-xs text-coral-dark">
            {prasyarat.map((b) => {
              const tautan = tautanPrasyarat[b.kode];
              return (
                <li key={b.kode} className="flex items-center gap-1.5">
                  <span className="size-1.5 shrink-0 rounded-full bg-coral-dark" aria-hidden />
                  {tautan ? (
                    <Link className="font-medium underline hover:text-ink" to={tautan}>
                      {b.pesan}
                    </Link>
                  ) : (
                    <span>{b.pesan}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {adaCatatan && (
        <div className="rounded-lg border border-rose-light bg-rose-light/40 p-3 text-xs text-coral-dark">
          <p className="font-semibold">Catatan Finance:</p>
          <p className="mt-0.5">{run?.catatan_finance}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline-soft pt-3 text-xs text-steel">
        <span>
          Total THP yang disetujui: <strong className="text-sm font-bold text-ink">{rp(run?.total_thp ?? 0)}</strong>{' '}
          ({run?.baris.length ?? 0} kru)
        </span>
        {run?.sidik_draf && <span className="text-[12.5px] tabular-nums text-stone">Sidik: {run.sidik_draf.slice(0, 12)}…</span>}
      </div>

      {!terkunci && bolehKembalikan && (
        <div className="flex flex-col gap-2 rounded-xl border border-hairline bg-canvas p-4">
          <h3 className="text-sm font-semibold text-ink">Ada yang perlu dikoreksi?</h3>
          <p className="text-xs text-steel">
            Mengembalikan draf ke HR menghapus semua persetujuan di atas. Catatan wajib diisi supaya HR tahu apa yang
            diperbaiki.
          </p>
          <div>
            <Button variant="outline" onClick={bukaKembalikan} disabled={sibuk || !drafAda}>
              <X size={18} aria-hidden />
              Kembalikan ke HR
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
