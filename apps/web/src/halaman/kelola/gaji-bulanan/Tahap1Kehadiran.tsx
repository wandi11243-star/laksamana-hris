import { InputUang } from '@/komponen/ui/isian-uang';
import { useState } from 'react';
import { ArrowRight, PencilSimple } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cn } from '@/lib/utils';
import { kelasKepalaBeku, kelasKolomBeku } from '@/komponen/ui/table';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';
import type { BarisRun, RunBaca } from '../../../lib/payroll-api';
import type { AturHalaman } from '../../../lib/halaman';
import { Paginasi } from '../../../komponen/Paginasi';

export interface KehadiranBaris {
  hariKerja: number;
  hadir: number;
  hariDibayar: number;
  alpa: number;
  telat: number;
  masaKerja: number;
  thrManual: string;
}

export interface Tahap1KehadiranProps {
  run: RunBaca | null;
  baris: BarisRun[];
  /** Server paging of `baris`; `total` counts the whole run. */
  paginasi: AturHalaman & { total: number; sibuk: boolean };
  nilai: (b: BarisRun) => KehadiranBaris;
  ubahan: Record<string, Partial<KehadiranBaris>>;
  kembali: ReadonlySet<string>;
  ubahHadir: (kru: string, patch: Partial<KehadiranBaris>) => void;
  pakaiAbsensi: (kru: string) => void;
  ringkasRincian: (b: BarisRun) => string;
  terkunci: boolean;
  financeSaja: boolean;
  onLanjut: () => void;
}

export function Tahap1Kehadiran({
  run,
  baris,
  paginasi,
  nilai,
  ubahan,
  kembali,
  ubahHadir,
  pakaiAbsensi,
  ringkasRincian,
  terkunci,
  financeSaja,
  onLanjut,
}: Tahap1KehadiranProps) {
  const [diedit, setDiedit] = useState<BarisRun | null>(null);

  const tanpaStrukturSet = new Set((run?.peringatan.tanpaStruktur ?? []).map((o) => o.user_id));

  return (
    <section aria-label="1. Periksa kehadiran kru" className={`${cardVariants()} flex flex-col gap-4`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-yellow-dark">TAHAP 1</span>
            <CardTitle className="text-xl">Ringkasan Kehadiran Kru</CardTitle>
          </div>
          <p className="mt-1 text-sm text-steel">
            Angka diambil otomatis dari absensi resmi, jadwal roster, dan cuti yang disetujui.
            {terkunci
              ? ' Gaji bulan ini terkunci hanya baca.'
              : financeSaja
                ? ' Finance memeriksa angka draf.'
                : ' Klik "Sesuaikan" per orang hanya jika ada penyesuaian khusus.'}
          </p>
        </div>
        <Button onClick={onLanjut} variant="outline" size="sm" className="self-start sm:self-auto shrink-0">
          Lanjut ke Bonus &amp; Potongan
          <ArrowRight size={16} weight="bold" aria-hidden />
        </Button>
      </div>

      {baris.length === 0 ? (
        <p className="py-6 text-center text-sm text-steel">
          Belum ada data kru untuk periode ini. Pastikan struktur gaji sudah diisi di menu Struktur Gaji.
        </p>
      ) : (
        <div className="max-h-[70vh] w-full overflow-auto rounded-xl border border-hairline">
          <table className="w-full min-w-[860px] border-collapse text-left text-[13px] tabular-nums">
            <thead>
              <tr className="bg-surface text-steel">
                <th scope="col" className={cn(kelasKepalaBeku, 'left-0 z-30 px-4 py-3 font-semibold')}>Kru &amp; Status</th>
                <th scope="col" className={cn(kelasKepalaBeku, 'px-3 py-3 text-right font-semibold whitespace-nowrap')}>Hari Kerja</th>
                <th scope="col" className={cn(kelasKepalaBeku, 'px-3 py-3 text-right font-semibold whitespace-nowrap')}>Hadir</th>
                <th scope="col" className={cn(kelasKepalaBeku, 'px-3 py-3 text-right font-semibold whitespace-nowrap')}>Dibayar</th>
                <th scope="col" className={cn(kelasKepalaBeku, 'px-3 py-3 text-right font-semibold whitespace-nowrap')}>Alpa / Telat</th>
                <th scope="col" className={cn(kelasKepalaBeku, 'px-3 py-3 font-semibold')}>Rincian &amp; Uang Makan</th>
                <th scope="col" className={cn(kelasKepalaBeku, 'px-3 py-3 text-right font-semibold')}>Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {baris.map((b) => {
                const n = nilai(b);
                const adaAlpa = n.alpa > 0;
                const belumAdaStruktur = tanpaStrukturSet.has(b.kru);
                const tanpaJadwal = b.sumberHadir === 'bawaan';
                const pergantianTertahan = Boolean(b.pergantianTertahan);
                const manual = (b.sumberHadir === 'manual' || Boolean(ubahan[b.kru])) && !kembali.has(b.kru);
                const perluPerhatian = adaAlpa || belumAdaStruktur || tanpaJadwal || pergantianTertahan;

                return (
                  <tr
                    key={b.kru}
                    className={`transition-colors ${
                      perluPerhatian
                        ? 'bg-[color-mix(in_srgb,var(--color-rose-light)_20%,var(--color-canvas))]'
                        : manual
                          ? 'bg-[color-mix(in_srgb,var(--color-yellow-light)_20%,var(--color-canvas))]'
                          : 'bg-canvas hover:bg-surface'
                    }`}
                  >
                    {/* Kru & Status */}
                    <td className={cn(kelasKolomBeku, 'max-w-44 px-4 py-3 sm:max-w-none')}>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-ink sm:whitespace-nowrap">{b.nama}</span>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {manual && <Badge variant="info">Diubah manual</Badge>}
                          {b.sumberHadir === 'absensi' && !manual && (
                            <span className="text-[12.5px] text-steel">Absensi</span>
                          )}
                          {tanpaJadwal && <Badge variant="tolak">Tanpa jadwal</Badge>}
                          {belumAdaStruktur && <Badge variant="tolak">Tanpa struktur</Badge>}
                          {b.pergantianGaji && (
                            <Badge variant="info">Gaji berubah mulai {labelTanggalPanjang(b.pergantianGaji.tanggal)}</Badge>
                          )}
                          {pergantianTertahan && <Badge variant="tolak">Gaji lama sebulan penuh</Badge>}
                        </div>
                      </div>
                    </td>

                    {/* Hari Kerja */}
                    <td className="px-3 py-3 text-right whitespace-nowrap text-ink">
                      {Math.round(n.hariKerja * 10) / 10} hr
                    </td>

                    {/* Hadir */}
                    <td className="px-3 py-3 text-right font-medium whitespace-nowrap text-ink">
                      {n.hadir} hr
                    </td>

                    {/* Dibayar */}
                    <td className="px-3 py-3 text-right font-medium whitespace-nowrap text-ink">
                      {n.hariDibayar} hr
                    </td>

                    {/* Alpa / Telat */}
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {adaAlpa ? (
                        <span className="font-semibold text-coral-dark">{n.alpa} alpa</span>
                      ) : (
                        <span className="text-steel">0 alpa</span>
                      )}
                      <span className="text-steel"> · {n.telat}x</span>
                    </td>

                    {/* Rincian & Uang Makan */}
                    <td className="py-2.5 px-3">
                      <span className="text-xs text-slate block max-w-sm">
                        {ringkasRincian(b) || '—'}
                      </span>
                    </td>

                    {/* Aksi */}
                    <td className="py-2.5 px-3 text-right">
                      {!terkunci && !financeSaja ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDiedit(b)}
                          aria-label={`Sesuaikan ${b.nama}`}
                          className="h-8 px-2 text-xs text-primary"
                        >
                          <PencilSimple size={14} aria-hidden />
                          Sesuaikan
                        </Button>
                      ) : (
                        <span className="text-xs text-steel">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {baris.length > 0 && <Paginasi {...paginasi} satuan="kru" />}

      {/* Lembar Sesuaikan Kehadiran per Orang */}
      <LembarBawah
        pusat
        terbuka={diedit !== null}
        tutup={() => setDiedit(null)}
        judul={diedit ? `Sesuaikan Kehadiran: ${diedit.nama}` : 'Sesuaikan Kehadiran'}
      >
        {diedit && (
          <div className="flex flex-col gap-4 py-2">
            <p className="text-xs text-steel">
              Ubah angka kehadiran jika ada selisih yang perlu disesuaikan. Perubahan akan disimpan saat menekan <strong>Susun draf</strong> di Tahap 3.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <Label>
                Hari Kerja Jadwal
                <Input
                  type="number"
                  min={0}
                  value={nilai(diedit).hariKerja}
                  onChange={(e) => ubahHadir(diedit.kru, { hariKerja: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Label>
              <Label>
                Hari Hadir
                <Input
                  type="number"
                  min={0}
                  aria-label={`Hadir ${diedit.nama}`}
                  value={nilai(diedit).hadir}
                  onChange={(e) => ubahHadir(diedit.kru, { hadir: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Label>
              <Label>
                Hari Dibayar (Prorata)
                <Input
                  type="number"
                  min={0}
                  aria-label={`Dibayar ${diedit.nama}`}
                  title="Isi 0 untuk unpaid training saat mundur di minggu pertama"
                  value={nilai(diedit).hariDibayar}
                  onChange={(e) => ubahHadir(diedit.kru, { hariDibayar: Math.max(0, Number(e.target.value) || 0) })}
                />
                <span className="text-[12.5px] text-steel">Isi 0 untuk unpaid training saat mundur di minggu pertama.</span>
              </Label>
              <Label>
                Hari Alpa
                <Input
                  type="number"
                  min={0}
                  aria-label={`Alpa ${diedit.nama}`}
                  value={nilai(diedit).alpa}
                  onChange={(e) => ubahHadir(diedit.kru, { alpa: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Label>
              <Label>
                Kali Terlambat
                <Input
                  type="number"
                  min={0}
                  value={nilai(diedit).telat}
                  onChange={(e) => ubahHadir(diedit.kru, { telat: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Label>
              <Label>
                Masa Kerja (Bulan)
                <Input
                  type="number"
                  min={0}
                  value={nilai(diedit).masaKerja}
                  onChange={(e) => ubahHadir(diedit.kru, { masaKerja: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Label>
            </div>

            <Label>
              THR Manual (Rp)
              <InputUang
                value={nilai(diedit).thrManual}
                onValueChange={(n) => ubahHadir(diedit.kru, { thrManual: n === null ? '' : String(n) })}
                placeholder="Kosongkan untuk mengikuti THR otomatis"
              />
              <span className="text-[12.5px] text-steel">Isi angka bila nominal THR ingin ditentukan manual untuk kru ini.</span>
            </Label>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
              {(diedit.sumberHadir === 'manual' || ubahan[diedit.kru]) && !kembali.has(diedit.kru) ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    pakaiAbsensi(diedit.kru);
                    setDiedit(null);
                  }}
                >
                  Kembalikan ke Absensi
                </Button>
              ) : (
                <span />
              )}
              <Button size="sm" onClick={() => setDiedit(null)}>
                Selesai
              </Button>
            </div>
          </div>
        )}
      </LembarBawah>
    </section>
  );
}
