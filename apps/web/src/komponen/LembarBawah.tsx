import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as PointerReaksi,
  type ReactNode,
} from 'react';
import { Dialog, DialogTrigger, Heading, Modal } from 'react-aria-components';
import './LembarBawah.css';

type ModeTinggi = 'ringkas' | 'penuh';

// Bottom sheet on react-aria Modal/Dialog (S1): focus trap, Escape and
// screen-reader roles come from the library. Drag-to-close uses pointer
// events on the header only, so a scrollable body never fights the swipe.
// On 768px and up the same component renders as a centered dialog (CSS).
// A locked card (bisaDitutup=false, the S2 Clock In card) docks without a
// modal overlay instead, so the map and header behind it stay interactive.
export function LembarBawah({
  terbuka,
  tutup,
  judul,
  bisaDitutup = true,
  tinggi = 'isi',
  kontenPenuh,
  children,
}: {
  terbuka: boolean;
  tutup: () => void;
  judul: string;
  bisaDitutup?: boolean;
  tinggi?: 'isi' | 'ringkas-penuh';
  kontenPenuh?: ReactNode;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<ModeTinggi>('ringkas');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const seret = useRef<{
    id: number;
    y0: number;
    dy: number;
    tinggiPanel: number;
    yAkhir: number;
    tAkhir: number;
    v: number;
    tangkap: boolean;
  } | null>(null);
  const tutupRef = useRef(tutup);
  tutupRef.current = tutup;
  const bisaRef = useRef(bisaDitutup);
  bisaRef.current = bisaDitutup;

  useEffect(() => {
    if (terbuka) setMode('ringkas');
  }, [terbuka]);

  const ganda = tinggi === 'ringkas-penuh' && kontenPenuh !== undefined;

  const mulai = (e: PointerReaksi<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const panel = panelRef.current;
    if (!panel) return;
    if (!bisaRef.current && !ganda) return;
    // Capture starts after a small move, never on press: grabbing the
    // pointer at once would retarget the grabber button's own click.
    seret.current = {
      id: e.pointerId,
      y0: e.clientY,
      dy: 0,
      tinggiPanel: panel.getBoundingClientRect().height,
      yAkhir: e.clientY,
      tAkhir: e.timeStamp,
      v: 0,
      tangkap: false,
    };
    panel.style.transition = 'none';
  };

  const gerak = (e: PointerReaksi<HTMLDivElement>) => {
    const s = seret.current;
    const panel = panelRef.current;
    if (!s || !panel || e.pointerId !== s.id) return;
    const dy = e.clientY - s.y0;
    if (!s.tangkap && Math.abs(dy) > 4) {
      s.tangkap = true;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Older browsers keep tracking without capture.
      }
    }
    const dt = e.timeStamp - s.tAkhir;
    if (dt > 0) s.v = (e.clientY - s.yAkhir) / dt;
    s.yAkhir = e.clientY;
    s.tAkhir = e.timeStamp;
    s.dy = dy;
    panel.style.transform = dy === 0 ? '' : `translateY(${dy}px)`;
  };

  const lepas = (e: PointerReaksi<HTMLDivElement>) => {
    const s = seret.current;
    const panel = panelRef.current;
    if (!s || !panel || e.pointerId !== s.id) return;
    seret.current = null;
    panel.style.transition = '';
    panel.style.transform = '';
    const dy = s.dy;
    const ambang = Math.max(48, s.tinggiPanel * 0.25);
    if (ganda) {
      if (dy <= -ambang || s.v <= -0.5) {
        setMode('penuh');
        return;
      }
      if (dy >= ambang || s.v >= 0.5) {
        if (mode === 'penuh') {
          setMode('ringkas');
          return;
        }
        if (bisaRef.current) tutupRef.current();
        return;
      }
      return;
    }
    if (bisaRef.current && (dy >= ambang || (s.v >= 0.5 && dy > 24))) tutupRef.current();
  };

  const ketukGagang = () => {
    if (ganda) setMode((m) => (m === 'ringkas' ? 'penuh' : 'ringkas'));
  };

  const kelasPanel = `lembar${ganda ? (mode === 'penuh' ? ' lembar-penuh' : ' lembar-ringkas') : ''}`;

  const kepala = (
    <div
      className="lembar-kepala"
      data-testid="lembar-kepala"
      onPointerDown={mulai}
      onPointerMove={gerak}
      onPointerUp={lepas}
      onPointerCancel={lepas}
    >
      {ganda ? (
        <button
          type="button"
          onClick={ketukGagang}
          aria-label={mode === 'ringkas' ? 'Bentangkan' : 'Ringkas'}
          className="lembar-gagang"
        >
          <span aria-hidden className="lembar-gagang-bilah" />
        </button>
      ) : (
        <span aria-hidden className="lembar-gagang lembar-gagang-statis">
          <span className="lembar-gagang-bilah" />
        </span>
      )}
      {bisaDitutup ? (
        <Heading className="lembar-judul">{judul}</Heading>
      ) : (
        <h2 className="lembar-judul">{judul}</h2>
      )}
    </div>
  );

  const isi = <div className="lembar-isi">{ganda && mode === 'penuh' ? kontenPenuh : children}</div>;

  if (!bisaDitutup) {
    if (!terbuka) return null;
    return (
      <div ref={panelRef} role="region" aria-label={judul} className={`${kelasPanel} lembar-dock`}>
        {kepala}
        {isi}
      </div>
    );
  }

  return (
    <DialogTrigger
      isOpen={terbuka}
      onOpenChange={(buka) => {
        if (!buka && bisaRef.current) tutupRef.current();
      }}
    >
      <div aria-hidden className="hidden" />
      <Modal className="lembar-luar">
        <Dialog ref={panelRef} aria-label={judul} className={kelasPanel}>
          {kepala}
          {isi}
        </Dialog>
      </Modal>
    </DialogTrigger>
  );
}
