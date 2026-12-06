import { ArrowDown, ArrowRight, GitBranch } from '@phosphor-icons/react';
import type { AlurPanduan, LangkahAlur } from './tipe';

const TINTA_BADGE: Record<NonNullable<LangkahAlur['tinta']>, string> = {
  kuning: 'bg-gold-soft text-gold-deep',
  teal: 'bg-teal-light text-moss-dark',
  coral: 'bg-coral-light text-coral-dark',
  info: 'bg-surface-pricing text-blue-pressed',
  netral: 'bg-surface text-slate',
};

// Visual process flow rendered as a horizontal stepped pipeline on desktop
// and a clean vertical chain on mobile (390px).
export function DiagramAlur({ alur }: { alur: AlurPanduan }) {
  const padat = alur.langkah.length >= 5;
  return (
    <div className="panduan-hindari-potong rounded-2xl border border-hairline bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-deep">
          <GitBranch size={18} weight="bold" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{alur.judul}</p>
          {alur.ringkas && <p className="mt-0.5 text-xs leading-relaxed text-steel">{alur.ringkas}</p>}
        </div>
      </div>

      <ol
        className={`mt-4 grid grid-cols-1 gap-2.5 ${
          padat ? 'lg:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'
        }`}
      >
        {alur.langkah.map((step, idx) => {
          const terakhir = idx === alur.langkah.length - 1;
          const badgeCls = TINTA_BADGE[step.tinta ?? 'netral'];
          return (
            <li key={`${idx}-${step.judul}`} className="relative flex flex-col">
              <div className="flex h-full flex-col rounded-xl border border-hairline-soft bg-canvas p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary">
                    {idx + 1}
                  </span>
                  {step.peran && (
                    <span className={`rounded-md px-2.5 py-0.5 text-[12.5px] font-semibold ${badgeCls}`}>
                      {step.peran}
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-sm font-semibold leading-snug text-ink">{step.judul}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate">{step.keterangan}</p>
                {step.hasil && (
                  <p className="mt-auto pt-2.5 text-[12.5px] font-medium text-moss-dark">
                    → {step.hasil}
                  </p>
                )}
              </div>
              {!terakhir && (
                <span
                  aria-hidden
                  className="mx-auto my-0.5 inline-flex size-5 items-center justify-center text-steel md:hidden"
                >
                  <ArrowDown size={14} weight="bold" />
                </span>
              )}
              {!terakhir && (
                <span
                  aria-hidden
                  className="pointer-events-none hidden items-center justify-center text-steel/70 md:absolute md:-right-2.5 md:top-1/2 md:z-10 md:inline-flex md:size-5 md:-translate-y-1/2 md:rounded-full md:bg-surface"
                >
                  <ArrowRight size={12} weight="bold" />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
