import { ArrowRight } from '@phosphor-icons/react';
import { ATURAN_OPSI, labelPeran, type TahapIzin } from '../halaman/kelola/aturan-izin';

// Approval-path stepper: numbered chips left to right, wrapping on phones.
// Pure presentational; both the Kelola builder and the wizard reuse it.
// The caption names the rule so HR can scan the whole path at a glance.
export function AlurSaya({ tahapan, ringkas }: { tahapan: TahapIzin[]; ringkas?: boolean }) {
  if (tahapan.length === 0) {
    return <p className="text-sm text-steel">Tidak ada tahap persetujuan.</p>;
  }
  return (
    <ol aria-label="Jalur persetujuan" className="flex flex-wrap items-center gap-x-2 gap-y-3">
      {tahapan.map((t, i) => {
        const aturan = ATURAN_OPSI.find((o) => o.kunci === t.aturan)?.label ?? t.aturan;
        const kapan = t.min_hari != null ? ` · ≥${t.min_hari} hari` : '';
        return (
          <li key={t.urutan} className="flex min-w-0 items-center gap-2">
            {i > 0 && <ArrowRight size={16} aria-hidden className="shrink-0 text-stone" />}
            <span className="flex items-center gap-2.5 rounded-2xl border border-hairline-soft bg-surface px-3 py-2">
              <span
                aria-hidden
                className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-yellow text-xs font-bold text-ink"
              >
                {t.urutan}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-semibold text-ink">{labelPeran(t.peran)}</span>
                {!ringkas && (
                  <span className="text-xs text-steel">
                    {aturan}
                    {kapan}
                  </span>
                )}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
