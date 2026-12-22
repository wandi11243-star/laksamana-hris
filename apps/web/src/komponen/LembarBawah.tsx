import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as PointerReaksi,
  type ReactNode,
} from 'react';
import { X } from '@phosphor-icons/react';
import { Dialog, DialogTrigger, Heading, Modal, ModalOverlay, Pressable } from 'react-aria-components';
import { bacaToken, kurangiGerak, MS_KELUAR_LEMBAR, MS_PENGAMAN_LEMBAR } from '../lib/gerak';
import './LembarBawah.css';

type ModeTinggi = 'ringkas' | 'penuh';

// Bottom sheet on react-aria Modal/Dialog (S1): focus trap, Escape and
// screen-reader roles come from the library. DialogTrigger suppresses the
// hidden collection render inside RAC Tabs. Its programmatic focus target
// forwards restoration to the actual opener after exit. Drag-to-close uses pointer
// events on the header only, so a scrollable body never fights the swipe.
// With sisi="kanan" the same sheet renders as a right slideover on 768px
// and up, still a bottom sheet on phones, so one component covers the
// Kelola menu drawer without a second overlay language.
// With pusat=true the same single portal renders as a centered modal on
// 768px and up (opt-in for Kelola forms): 36rem for short forms, 48rem for
// long ones, max 85dvh, header with X inside the panel, backdrop click never
// closes a form. Phones keep the familiar bottom sheet, so resize never
// mounts a second portal or resets local form state.
// On 768px and up no variant shows the swipe handle or drags (except the
// two-height crew sheet, whose handle switches heights): desktop users get
// an X button and Escape instead. `kaki` holds the form actions; in the
// centered modal it stays visible below the scrolling body.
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
  pusat = false,
  ukuran = 'ringkas',
  sibuk = false,
  pulihkanFokus = true,
  kontenPenuh,
  ikonJudul,
  subjudul,
  kaki,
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
  /** true = modal tengah opt-in untuk form Kelola (desktop >=768px). */
  pusat?: boolean;
  /** ringkas = 36rem, lebar = 48rem; selalu dibatasi viewport minus gutter. */
  ukuran?: 'ringkas' | 'lebar';
  /** true = request berjalan; X dan Escape diblokir sampai selesai. */
  sibuk?: boolean;
  /** false = pemanggil mengatur fokus sendiri setelah tutup; jangan kembalikan ke pemicu. */
  pulihkanFokus?: boolean;
  kontenPenuh?: ReactNode;
  /** Panel kanan lebar: gambar di kiri judul, mis. inisial orang. */
  ikonJudul?: ReactNode;
  /** Panel kanan lebar: baris lencana di bawah judul. */
  subjudul?: ReactNode;
  /** Tombol aksi form (Batal/Simpan); di modal tengah tetap terlihat saat isi digulir. */
  kaki?: ReactNode;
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
  const tekanLatar = useRef(false);
  const tutupRef = useRef(tutup);
  tutupRef.current = tutup;
  const bisaRef = useRef(bisaDitutup);
  bisaRef.current = bisaDitutup;
  const keluarRef = useRef<number | null>(null);
  const terbukaLalu = useRef(terbuka);

  useEffect(() => {
    if (terbuka) setMode('ringkas');
  }, [terbuka]);

  const pemicuRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (terbuka && document.activeElement instanceof HTMLElement) {
      pemicuRef.current = document.activeElement;
    }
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
    // Desktop never drags (no handle there, and a swipe must not dismiss a
    // form); only the two-height sheet keeps its gesture. Phones keep it all.
    if ((pusat || !ganda) && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        if (window.matchMedia('(min-width: 768px)').matches) return;
      } catch {
        // matchMedia failed: fall through to the sheet gesture.
      }
    }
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

  const kelasPanel = `lembar${ganda ? (mode === 'penuh' ? ' lembar-penuh' : ' lembar-ringkas') : ''}${menutup && !bisaDitutup ? ' lembar-keluar' : ''}${!pusat && sisi === 'kanan' ? ` lembar-kanan${ukuran === 'lebar' ? ' lembar-kanan-lebar' : ''}` : ''}${pusat ? ` lembar-pusat lembar-pusat-${ukuran}` : ''}`;

  const kepala = (
    <div
      className={`lembar-kepala${pusat ? ' lembar-kepala-pusat' : ''}`}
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
      {bisaDitutup && pusat ? (
        <div className="lembar-judul-baris">
          <Heading className="lembar-judul">{judul}</Heading>
          {pusat && (
            <button
              type="button"
              onClick={tutup}
              disabled={sibuk}
              aria-label="Tutup"
              className="lembar-tutup"
            >
              <X size={20} aria-hidden weight="bold" />
            </button>
          )}
        </div>
      ) : bisaDitutup ? (
        <>
          {ikonJudul || subjudul ? (
            <div className="flex items-start gap-3">
              {ikonJudul}
              <div className="min-w-0">
                <Heading className="lembar-judul">{judul}</Heading>
                {subjudul && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{subjudul}</div>}
              </div>
            </div>
          ) : (
            <Heading className="lembar-judul">{judul}</Heading>
          )}
          {!ganda && (
            <button
              type="button"
              onClick={tutup}
              disabled={sibuk}
              aria-label="Tutup"
              className="lembar-tutup lembar-tutup-desktop"
            >
              <X size={20} aria-hidden weight="bold" />
            </button>
          )}
        </>
      ) : (
        <h2 className="lembar-judul">{judul}</h2>
      )}
    </div>
  );

  const isi = (
    <>
      <div className="lembar-isi">{ganda && mode === 'penuh' ? kontenPenuh : children}</div>
      {kaki && <div className="lembar-kaki">{kaki}</div>}
    </>
  );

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
        <button
          type="button"
          aria-hidden
          tabIndex={-1}
          className="sr-only fixed top-0 left-0"
          onFocus={() => {
            if (!pulihkanFokus) return;
            const pemicu = pemicuRef.current;
            if (!terbuka && pemicu && document.contains(pemicu)) pemicu.focus();
          }}
        />
      </Pressable>
      {/* The overlay is written out because a bare Modal inside another sheet
          renders its body inline, even while closed. */}
      <ModalOverlay isDismissable={tutupLuar} isKeyboardDismissDisabled={sibuk}>
        <Modal
          className={`lembar-luar${pusat ? ' lembar-luar-pusat' : sisi === 'kanan' ? ' lembar-luar-kanan' : ''}`}
          onPointerDown={(e) => {
            tekanLatar.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            // The modal box spans the screen, so the library never sees an
            // outside press. Both ends must land on the backdrop: dragging a
            // text selection out of the panel must not close it.
            if (tutupLuar && !sibuk && tekanLatar.current && e.target === e.currentTarget) tutup();
            tekanLatar.current = false;
          }}
        >
          <Dialog ref={panelRef} aria-label={judul} className={kelasPanel}>
            {kepala}
            {isi}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
