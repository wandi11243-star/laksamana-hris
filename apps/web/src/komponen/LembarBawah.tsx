import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as PointerReaksi,
  type ReactNode,
} from 'react';
import { Dialog, DialogTrigger, Heading, Modal, Pressable } from 'react-aria-components';
import { bacaToken, kurangiGerak, MS_KELUAR_LEMBAR, MS_PENGAMAN_LEMBAR } from '../lib/gerak';
import './LembarBawah.css';

type ModeTinggi = 'ringkas' | 'penuh';

// Bottom sheet on react-aria Modal/Dialog (S1): focus trap, Escape and
// screen-reader roles come from the library. The trigger is a hidden
// Pressable-wrapped node (DialogTrigger wraps its trigger in a
// PressResponder, so a bare div warns in dev). Drag-to-close uses pointer
// events on the header only, so a scrollable body never fights the swipe.
// With sisi="kanan" the same component renders as a right slideover on
// 768px and up, still a bottom sheet on phones, so one component covers
// the Kelola menu drawer without a second overlay language.
// A locked card (bisaDitutup=false, the S2 Clock In card) docks without a
// modal overlay instead, so the map and header behind it stay interactive.
export function LembarBawah({
  terbuka,
  tutup,
  judul,
  bisaDitutup = true,
  tutupLuar = false,
  tinggi = 'isi',
  sisi = 'bawah',
  kontenPenuh,
  children,
}: {
  terbuka: boolean;
  tutup: () => void;
  judul: string;
  bisaDitutup?: boolean;
  /** Klik di luar sheet ikut menutup (default terkunci, mis. alur absensi). */
  tutupLuar?: boolean;
  tinggi?: 'isi' | 'ringkas-penuh';
  /** bawah = dialog tengah di desktop; kanan = panel kanan di desktop. */
  sisi?: 'bawah' | 'kanan';
  kontenPenuh?: ReactNode;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<ModeTinggi>('ringkas');
  const [menutup, setMenutup] = useState(false);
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
  const keluarRef = useRef<number | null>(null);
  const terbukaLalu = useRef(terbuka);

  useEffect(() => {
    if (terbuka) setMode('ringkas');
  }, [terbuka]);

  // Exit keeps the docked card mounted with the closing animation, then
  // unmounts on animationend. The timeout is the backstop when no frame
  // ever runs (jsdom, hidden tab, reduced motion without animation events).
  // Modal sheets skip all of this: RAC holds the overlay mounted while
  // exiting (data-exiting drives the slide-down in CSS) and unmounts once.
  // Keeping our own exit classes there too replayed the entrance on close:
  // removing them at unmount restarted gerak-lembar-naik while RAC still
  // held the node, so the sheet slid down, up again, then vanished.
  useEffect(() => {
    if (bisaDitutup) return;
    const lalu = terbukaLalu.current;
    terbukaLalu.current = terbuka;
    if (terbuka) {
      setMenutup(false);
      return;
    }
    if (!lalu) return;
    setMenutup(true);
    keluarRef.current = window.setTimeout(() => {
      keluarRef.current = null;
      setMenutup(false);
    }, MS_PENGAMAN_LEMBAR);
    return () => {
      if (keluarRef.current !== null) {
        window.clearTimeout(keluarRef.current);
        keluarRef.current = null;
      }
    };
  }, [terbuka, bisaDitutup]);

  useEffect(() => {
    if (bisaDitutup) return;
    const panel = panelRef.current;
    if (!menutup || !panel) return;
    const selesai = (e: AnimationEvent) => {
      if (e.target !== panel) return;
      if (keluarRef.current !== null) {
        window.clearTimeout(keluarRef.current);
        keluarRef.current = null;
      }
      setMenutup(false);
    };
    panel.addEventListener('animationend', selesai);
    return () => panel.removeEventListener('animationend', selesai);
  }, [menutup]);

  useEffect(
    () => () => {
      if (keluarRef.current !== null) window.clearTimeout(keluarRef.current);
    },
    [],
  );

  const ganda = tinggi === 'ringkas-penuh' && kontenPenuh !== undefined;

  // Two heights (S2) move with FLIP: measure, switch content, play the
  // height delta on the panel. Transform-only rules don't apply to this one
  // measured one-shot; reduced motion skips it and the height just lands.
  const animasiTinggi = (panel: HTMLDivElement | null, dari: number) => {
    if (!panel || dari <= 0 || kurangiGerak() || typeof panel.animate !== 'function') return;
    window.requestAnimationFrame(() => {
      const ke = panel.getBoundingClientRect().height;
      if (ke <= 0 || ke === dari) return;
      try {
        panel.animate([{ height: `${dari}px` }, { height: `${ke}px` }], {
          duration: MS_KELUAR_LEMBAR,
          easing: bacaToken('--kurva-standar', 'ease-out'),
        });
      } catch {
        // WAAPI rejected: the new height is already in place.
      }
    });
  };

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
    panel.style.willChange = 'transform';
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
    panel.style.willChange = '';
    const dy = s.dy;
    const ambang = Math.max(48, s.tinggiPanel * 0.25);
    if (ganda) {
      if (dy <= -ambang || s.v <= -0.5) {
        animasiTinggi(panel, s.tinggiPanel);
        setMode('penuh');
        return;
      }
      if (dy >= ambang || s.v >= 0.5) {
        if (mode === 'penuh') {
          animasiTinggi(panel, s.tinggiPanel);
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
    if (ganda) {
      animasiTinggi(panelRef.current, panelRef.current?.getBoundingClientRect().height ?? 0);
      setMode((m) => (m === 'ringkas' ? 'penuh' : 'ringkas'));
    }
  };

  const kelasPanel = `lembar${ganda ? (mode === 'penuh' ? ' lembar-penuh' : ' lembar-ringkas') : ''}${menutup && !bisaDitutup ? ' lembar-keluar' : ''}${sisi === 'kanan' ? ' lembar-kanan' : ''}`;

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
    if (!terbuka && !menutup) return null;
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
      <Pressable>
        <button type="button" aria-hidden tabIndex={-1} className="hidden" />
      </Pressable>
      <Modal isDismissable={tutupLuar} className={`lembar-luar${sisi === 'kanan' ? ' lembar-luar-kanan' : ''}`}>
        <Dialog ref={panelRef} aria-label={judul} className={kelasPanel}>
          {kepala}
          {isi}
        </Dialog>
      </Modal>
    </DialogTrigger>
  );
}
