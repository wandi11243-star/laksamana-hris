import { useEffect, useState } from 'react';
import { DeviceMobile, Laptop, MagnifyingGlassPlus, X } from '@phosphor-icons/react';
import type { GambarPanduan as TipeGambar } from './tipe';

// Framed real screenshot with mobile/desktop chrome and click-to-zoom lightbox.
export function GaleriGambar({ gambar }: { gambar: TipeGambar[] }) {
  const [aktif, setAktif] = useState<TipeGambar | null>(null);

  useEffect(() => {
    if (!aktif) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAktif(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aktif]);

  const semuaHp = gambar.every((g) => g.perangkat === 'hp');
  const gridCls =
    gambar.length === 1
      ? 'grid-cols-1'
      : semuaHp
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 lg:grid-cols-2';

  return (
    <>
      <div className={`grid gap-4 ${gridCls}`}>
        {gambar.map((item) => (
          <figure
            key={item.src}
            className="panduan-hindari-potong flex flex-col overflow-hidden rounded-panel border border-hairline-soft bg-canvas shadow-panel"
          >
            <div className="flex items-center justify-between gap-2 border-b border-hairline-soft bg-surface px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-slate">
                {item.perangkat === 'hp' ? (
                  <DeviceMobile size={15} weight="duotone" className="shrink-0 text-ink" aria-hidden />
                ) : (
                  <Laptop size={15} weight="duotone" className="shrink-0 text-ink" aria-hidden />
                )}
                <span className="truncate">{item.judul}</span>
              </div>
              {item.rute && (
                <code className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-[12.5px] text-steel border border-hairline-soft">
                  {item.rute}
                </code>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAktif(item)}
              aria-label={`Perbesar gambar ${item.judul}`}
              className="group relative flex w-full cursor-zoom-in items-center justify-center bg-surface-soft p-3 text-left transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink"
            >
              <div
                className={
                  item.perangkat === 'hp'
                    ? 'w-full max-w-[240px] overflow-hidden rounded-[22px] border-[4px] border-ink bg-canvas shadow-sm'
                    : 'w-full overflow-hidden rounded-xl border border-hairline bg-canvas shadow-sm'
                }
              >
                <img
                  src={item.src}
                  alt={item.alt}
                  loading="lazy"
                  className="block h-auto w-full object-cover object-top"
                />
              </div>
              <span className="panduan-no-print absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-md bg-primary/90 px-2.5 py-1 text-[12.5px] font-medium text-on-primary opacity-90 shadow-sm transition-opacity group-hover:opacity-100">
                <MagnifyingGlassPlus size={14} weight="bold" aria-hidden />
                Perbesar
              </span>
            </button>

            <figcaption className="flex flex-1 flex-col gap-2 border-t border-hairline-soft bg-canvas p-3.5">
              <p className="text-xs leading-relaxed text-slate">{item.keterangan}</p>
              {item.sorotan && item.sorotan.length > 0 && (
                <ul className="mt-0.5 flex flex-wrap gap-1.5">
                  {item.sorotan.map((s) => (
                    <li
                      key={s}
                      className="rounded-md bg-surface px-2.5 py-0.5 text-[12.5px] font-medium text-ink border border-hairline-soft"
                    >
                      {s}
                    </li>
                  ))}
                </ul>
              )}
            </figcaption>
          </figure>
        ))}
      </div>

      {aktif && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${aktif.judul}`}
          onClick={() => setAktif(null)}
          className="panduan-no-print fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-canvas shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{aktif.judul}</p>
                {aktif.rute && <p className="text-xs text-steel">Rute: {aktif.rute}</p>}
              </div>
              <button
                type="button"
                onClick={() => setAktif(null)}
                aria-label="Tutup pratinjau gambar"
                className="grid size-10 shrink-0 place-items-center rounded-full border border-hairline text-ink hover:bg-surface"
              >
                <X size={20} weight="bold" aria-hidden />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-surface-soft p-4">
              <img
                src={aktif.src}
                alt={aktif.alt}
                className={`mx-auto block h-auto rounded-xl border border-hairline bg-canvas shadow-sm ${
                  aktif.perangkat === 'hp' ? 'max-h-[72dvh] w-auto' : 'w-full max-w-4xl'
                }`}
              />
            </div>
            <div className="border-t border-hairline bg-canvas px-4 py-3">
              <p className="text-sm text-slate">{aktif.keterangan}</p>
              {aktif.sorotan && aktif.sorotan.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {aktif.sorotan.map((s) => (
                    <li
                      key={s}
                      className="rounded-md bg-surface-yellow px-2.5 py-0.5 text-xs font-medium text-yellow-dark"
                    >
                      {s}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
