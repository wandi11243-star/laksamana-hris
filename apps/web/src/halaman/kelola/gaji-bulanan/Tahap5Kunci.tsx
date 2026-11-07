import { Link } from 'react-router';
import { ArrowRight, CheckCircle, Lock, ShieldCheck } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import type { RunBaca } from '../../../lib/payroll-api';

export interface Tahap5KunciProps {
  run: RunBaca | null;
  bukaKunci: () => void;
  alasanKunci: string;
  prasyarat: { kode: string; jumlah: number; pesan: string }[];
  tautanPrasyarat: Record<string, string>;
  sibuk: boolean;
  terkunci: boolean;
  financeSaja: boolean;
  rp?: (n: number) => string;
  onLanjut: () => void;
}

export function Tahap5Kunci({
  run,
  bukaKunci,
  alasanKunci,
  prasyarat,
  tautanPrasyarat,
  sibuk,
  terkunci,
  financeSaja,
  onLanjut,
}: Tahap5KunciProps) {
  const siapKunci = !terkunci && !financeSaja && alasanKunci === '' && prasyarat.length === 0;

  return (
    <section aria-label="5. Penguncian Pemilik" className={`${cardVariants()} flex flex-col gap-4`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-yellow-dark">TAHAP 5</span>
            <CardTitle className="text-xl">Penguncian oleh Pemilik</CardTitle>
          </div>
          <p className="mt-1 text-sm text-steel">
            Mengunci gaji bulanan membekukan slip gaji dan absensi bulan ini. Saldo cuti kompensasi terpotong otomatis, dan data tidak dapat diubah lagi.
          </p>
        </div>

        {terkunci && (
          <Button onClick={onLanjut} variant="outline" size="sm" className="self-start sm:self-auto shrink-0">
            Lanjut ke Pembayaran &amp; Slip
            <ArrowRight size={16} weight="bold" aria-hidden />
          </Button>
        )}
      </div>

      {terkunci ? (
        <div className="flex items-center gap-3 rounded-xl border border-teal-light bg-teal-light/30 p-4 text-sm text-moss-dark">
          <ShieldCheck size={28} weight="bold" className="shrink-0 text-moss-dark" aria-hidden />
          <div>
            <p className="font-semibold text-ink">Gaji bulan ini sudah terkunci</p>
            <p className="text-xs text-steel mt-0.5">
              Dikunci oleh {run?.kunci_oleh || 'Pemilik'}. Slip gaji sudah dapat diakses oleh kru di aplikasi mereka masing-masing.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Status Prasyarat Kunci */}
          <div className="rounded-xl border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-steel">
                Prasyarat Penguncian
              </span>
              {prasyarat.length === 0 && !alasanKunci ? (
                <Badge variant="sukses">Semua Prasyarat Terpenuhi</Badge>
              ) : (
                <Badge variant="tolak">Ada Yang Perlu Diselesaikan</Badge>
              )}
            </div>

            {prasyarat.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-coral-dark">Sebelum gaji bulanan bisa dikunci oleh pemilik:</p>
                <ul className="mt-1 flex flex-col gap-1.5 text-xs text-coral-dark">
                  {prasyarat.map((b) => {
                    const tautan = tautanPrasyarat[b.kode];
                    return (
                      <li key={b.kode} className="flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-coral-dark shrink-0" aria-hidden />
                        {tautan ? (
                          <Link className="underline font-medium hover:text-ink" to={tautan}>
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

            {alasanKunci !== '' && (
              <p className="mt-2 text-xs font-medium text-coral-dark">
                {alasanKunci}
              </p>
            )}

            {prasyarat.length === 0 && !alasanKunci && (
              <p className="mt-2 text-xs text-moss-dark font-medium flex items-center gap-1.5">
                <CheckCircle size={16} weight="fill" aria-hidden />
                Tidak ada antrean terbuka · Draf telah disetujui Finance · Siap dikunci.
              </p>
            )}
          </div>

          {/* Tindakan Kunci */}
          <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-canvas p-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Konsekuensi Penguncian:</h3>
              <ul className="mt-1.5 list-inside list-disc text-xs text-steel space-y-1">
                <li>Slip gaji resmi membeku dan langsung tampil di akun kru masing-masing.</li>
                <li>Absensi bulan ini ditutup permanen dan tidak bisa diedit kembali.</li>
                <li>Kompensasi sisa cuti otomatis memotong buku saldo karyawan.</li>
                <li>Koreksi setelah ini hanya bisa dicatat lewat rapel pada bulan berikutnya.</li>
              </ul>
            </div>

            {!financeSaja && (
              <div className="pt-2">
                <Button
                  onClick={bukaKunci}
                  disabled={!siapKunci || sibuk}
                  className="bg-primary hover:bg-charcoal"
                >
                  <Lock size={18} weight="bold" aria-hidden />
                  {sibuk ? 'Mengunci…' : 'Kunci Gaji Bulan Ini'}
                </Button>
                {!siapKunci && (
                  <p className="mt-1.5 text-xs text-steel">
                    {alasanKunci || (prasyarat.length > 0 ? 'Selesaikan prasyarat di atas terlebih dahulu.' : '')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
