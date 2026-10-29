import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowsLeftRight, CaretLeft, CaretRight } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { cn } from '@/lib/utils';

interface BingkaiGeserProps {
  /** Accessible name of the scroll region. */
  label: string;
  /** Visible hint shown only while the content overflows. */
  petunjuk: string;
  className?: string;
  /** Extra classes for the scroll box itself (border, background). */
  bingkai?: string;
  /** Rendered inside the scroll box; receives whether the view is at the left edge. */
  children: ReactNode | ((diAwal: boolean) => ReactNode);
}

// Shared horizontal-scroll frame (extracted from GridRoster): the wide
// content owns an inner scroll box, the first column stays sticky, edge
// fades and arrow buttons show where to go, and a vertical mouse-wheel
// glides the box sideways. CaretLeft/Right jump a screenful;
// ArrowsLeftRight labels the hint for trackpad and touch users.
export function BingkaiGeser(props: BingkaiGeserProps) {
  const gulirRef = useRef<HTMLDivElement>(null);
  const [bisaGeser, setBisaGeser] = useState(false);
  const [diAwal, setDiAwal] = useState(true);
  const [diAkhir, setDiAkhir] = useState(false);
  const perbaruiTepi = useCallback(() => {
    const el = gulirRef.current;
    if (!el) return;
    setBisaGeser(el.scrollWidth > el.clientWidth + 4);
    setDiAwal(el.scrollLeft <= 4);
    setDiAkhir(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);
  useEffect(() => {
    perbaruiTepi();
    const el = gulirRef.current;
    // Content width changes after data loads, so observe the box itself
    // instead of trusting a single measurement.
    const amati = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(perbaruiTepi);
    if (el && amati) amati.observe(el);
    window.addEventListener('resize', perbaruiTepi);
    return () => {
      amati?.disconnect();
      window.removeEventListener('resize', perbaruiTepi);
    };
  }, [perbaruiTepi]);
  // Native wheel listener (passive: false): a vertical mouse-wheel over the
  // box glides it sideways instead of doing nothing, while touch and
  // trackpad gestures keep native behavior. At either edge the event is
  // left alone so the page itself can still scroll.
  useEffect(() => {
    const el = gulirRef.current;
    if (!el) return;
    const roda: EventListener = (e) => {
      const event = e as WheelEvent;
      if (event.shiftKey || event.ctrlKey) return;
      if (el.scrollWidth <= el.clientWidth + 4) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const mentokKiri = el.scrollLeft <= 0 && event.deltaY < 0;
      const mentokKanan = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && event.deltaY > 0;
      if (mentokKiri || mentokKanan) return;
      event.preventDefault();
      el.scrollLeft += event.deltaY;
    };
    el.addEventListener('wheel', roda, { passive: false });
    return () => el.removeEventListener('wheel', roda);
  }, []);
  const geser = (arah: 1 | -1) => {
    const el = gulirRef.current;
    if (el) el.scrollBy({ left: arah * Math.max(240, Math.floor(el.clientWidth * 0.7)), behavior: 'smooth' });
  };
  const isi = typeof props.children === 'function' ? props.children(diAwal) : props.children;
  return (
    <div className={cn('relative', props.className)}>
      {bisaGeser && (
        <p className="mb-2 flex items-center gap-1.5 text-xs text-steel">
          <ArrowsLeftRight size={14} aria-hidden />
          {props.petunjuk}
        </p>
      )}
      <div
        ref={gulirRef}
        onScroll={perbaruiTepi}
        role="region"
        aria-label={props.label}
        className={cn('overflow-auto rounded-xl border border-hairline bg-canvas', props.bingkai)}
      >
        {isi}
      </div>
      {bisaGeser && !diAwal && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-8 rounded-l-xl bg-gradient-to-r from-surface to-transparent" />
      )}
      {bisaGeser && !diAkhir && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-xl bg-gradient-to-l from-surface to-transparent" />
      )}
      {bisaGeser && !diAwal && (
        <Button
          variant="outline"
          size="icon"
          aria-label="Geser ke konten sebelumnya"
          onClick={() => geser(-1)}
          className="absolute top-1/2 left-2 z-20 hidden rounded-full bg-canvas shadow-md md:inline-flex"
        >
          <CaretLeft size={18} aria-hidden />
        </Button>
      )}
      {bisaGeser && !diAkhir && (
        <Button
          variant="outline"
          size="icon"
          aria-label="Geser ke konten berikutnya"
          onClick={() => geser(1)}
          className="absolute top-1/2 right-2 z-20 hidden rounded-full bg-canvas shadow-md md:inline-flex"
        >
          <CaretRight size={18} aria-hidden />
        </Button>
      )}
    </div>
  );
}
