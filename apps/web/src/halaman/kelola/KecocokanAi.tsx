import type { CocokLowongan, StatusKriteriaCv } from '@laksamana/api';
import { DaftarKriteria, LencanaAnalisa } from './AnalisaCv';

const HITUNG: [StatusKriteriaCv, string][] = [
  ['TERPENUHI', 'terpenuhi'],
  ['SEBAGIAN', 'sebagian'],
  ['TIDAK_TERLIHAT', 'tidak disebut'],
  ['BERTENTANGAN', 'tidak sesuai'],
];

/** The AI verdict for the vacancy applied for, criterion by criterion. */
export function KecocokanAi({ c }: { c: CocokLowongan }) {
  const jumlah = HITUNG.map(([status, label]) => [c.kriteria.filter((k) => k.status === status).length, label] as const)
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}`);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-base font-bold text-ink">Kecocokan</h4>
        <LencanaAnalisa analisa={c} />
      </div>
      <p className="text-sm text-ink">
        Dari {c.kriteria.length} kriteria: {jumlah.join(', ')}.
      </p>
      {c.usang && <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">Kriteria lowongan ini berubah setelah dianalisa.</p>}
      <DaftarKriteria c={c} />
      <p className="text-xs text-steel">
        Nilai dihitung dari kriteria yang terpenuhi, sebagian dihitung setengah, dibagi semua kriteria. AI bisa salah, keputusan tetap di HR.
      </p>
    </div>
  );
}
