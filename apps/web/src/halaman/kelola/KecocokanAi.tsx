import type { CocokLowongan } from '@laksamana/api';
import { AlasanKelompok, DaftarKriteria, LencanaAnalisa } from './AnalisaCv';

/** The AI verdict for the vacancy applied for, criterion by criterion. */
export function KecocokanAi({ c }: { c: CocokLowongan }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-base font-bold text-ink">Kecocokan</h4>
        <LencanaAnalisa analisa={c} />
      </div>
      <AlasanKelompok c={c} />
      {c.usang && <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">Kriteria lowongan ini berubah setelah dianalisa.</p>}
      <DaftarKriteria c={c} />
      <p className="text-xs text-steel">
        Nilai dihitung dari kriteria yang terpenuhi, sebagian dihitung setengah, dibagi semua kriteria. AI bisa salah, keputusan tetap di HR.
      </p>
    </div>
  );
}
