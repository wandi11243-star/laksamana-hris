import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Bell, CalendarBlank, Clock, FileText, House, ListBullets, User, Wallet } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { HalamanDitutup } from './HalamanDitutup';
import { tertutup } from '../lib/halaman-akses';
import { adalahDw, ruteBolehDw } from '../lib/akun-dw';
import { useAuth } from '../lib/auth';
import { cekFitur, pesanFitur } from '../lib/fitur';
import { arahAntarTab, navigasiPandangan } from '../lib/gerak';
import { usePasang } from '../lib/pasang';
import { perambanAplikasi } from '../lib/peramban';
import { useJumlahInbox } from '../lib/inbox';
import { useToday } from '../lib/today';
import { useVersiBaru } from '../lib/versi';

// Time-based greeting mirrors the crew's previous attendance app, so the
// home screen feels familiar on day one.
function sapaan(): string {
  const jam = new Date().getHours();
  if (jam < 11) return 'Selamat pagi';
  if (jam < 15) return 'Selamat siang';
  if (jam < 19) return 'Selamat sore';
  return 'Selamat malam';
}

function inisial(nama: string): string {
  return nama.trim().charAt(0).toUpperCase() || 'K';
}

// Five tabs, each a real crew route (R-24). Riwayat lives in the schedule
// panel on Beranda; Inbox carries request updates and pending approvals.
const TAB = [
  { ke: '/', label: 'Beranda', ikon: House },
  { ke: '/absen', label: 'Absen', ikon: Clock },
  { ke: '/pengajuan', label: 'Pengajuan', ikon: FileText },
  { ke: '/inbox', label: 'Inbox', ikon: Bell },
  { ke: '/profil', label: 'Akun', ikon: User },
];

// A Pekerja Harian login (#427) gets five short tabs, the same count as staff
// so each still fits 390px: no leave, payroll, roster or directory.
const TAB_DW = [
  { ke: '/absen', label: 'Absen', ikon: Clock },
  { ke: '/jadwal-saya', label: 'Jadwal', ikon: CalendarBlank },
  { ke: '/riwayat', label: 'Riwayat', ikon: ListBullets },
  { ke: '/upah-saya', label: 'Upah', ikon: Wallet },
  { ke: '/profil', label: 'Profil', ikon: User },
];

// The local demo signs its admin straight into Kelola Akses.
const aksesDemoAktif = import.meta.env.DEV && import.meta.env.VITE_AKSES_DEMO === '1';

// `children` lets a page (the guide) sit inside this shell, bottom nav included,
// without being a nested route.
export function TataLetakKru({ children }: { children?: ReactNode } = {}) {
  const { sesi } = useAuth();
  const adminDemo = aksesDemoAktif && sesi?.noHp === '080000000002';
  const today = useToday();
  const dw = adalahDw(today.data);
  const ditutup = today.data?.halamanDitutup;
  const jumlahInbox = useJumlahInbox(today.data != null && !dw);
  const TAB_AKTIF = (dw ? TAB_DW : TAB).filter(({ ke }) => !tertutup(ke, ditutup));
  const { standalone, bisaPasang, pasang } = usePasang();
  const { ada, muat } = useVersiBaru();
  const masalahFitur = useMemo(() => pesanFitur(cekFitur()), []);
  const dalamAplikasi = useMemo(() => perambanAplikasi(), []);
  const navigasi = useNavigate();
  const lokasi = useLocation();
  const beranda = lokasi.pathname === '/';
  // A DW's /absen is a plain summary that keeps the nav; only the punch flow (?arah=) is full-bleed.
  const ringkasanDw = dw && lokasi.pathname === '/absen' && !new URLSearchParams(lokasi.search).has('arah');
  const fokusAbsen = (lokasi.pathname === '/absen' && !ringkasanDw) || lokasi.pathname === '/daftar-wajah';
  const formulirPengajuan = /^\/pengajuan\/(izin|cuti|ph|ubah-shift|koreksi)$/.test(lokasi.pathname);
  // Active tab by path: the sliding pill follows this index, and the
  // transition direction comes from index order (right = from the right).
  const indeksAktif = TAB_AKTIF.findIndex((t) =>
    t.ke === '/' ? lokasi.pathname === '/' : lokasi.pathname === t.ke || lokasi.pathname.startsWith(`${t.ke}/`),
  );
  // Docked sheets (Clock In card) sit on top of the bottom nav, never over
  // it: publish the nav's live height, safe area included, as a CSS var.
  const navRef = useRef<HTMLElement | null>(null);
  const dilarang = dw && !ruteBolehDw(lokasi.pathname);
  useEffect(() => {
    const nav = navRef.current;
    const akar = document.documentElement;
    if (!nav) {
      akar.style.setProperty('--tinggi-nav', '0px');
      return () => akar.style.removeProperty('--tinggi-nav');
    }
    const pasangTinggi = () => akar.style.setProperty('--tinggi-nav', `${nav.getBoundingClientRect().height}px`);
    pasangTinggi();
    const amati = typeof ResizeObserver === 'function' ? new ResizeObserver(pasangTinggi) : null;
    amati?.observe(nav);
    return () => {
      amati?.disconnect();
      akar.style.removeProperty('--tinggi-nav');
    };
  }, [fokusAbsen]);

  // Any other crew URL sends a DW home (the server refuses those calls too).
  if (adminDemo && beranda) return <Navigate to="/kelola/akses" replace />;
  if (dilarang) return <Navigate to="/" replace />;

  return (
    <div className={`mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-surface${fokusAbsen ? ' h-dvh' : ''}`}>
      {beranda && (
        // Same paper as the page: the header melts into it, cards float below.
        <header className="kop-statis flex items-center gap-3 bg-surface px-4 pb-1 pt-[max(1rem,env(safe-area-inset-top))]">
          <Link
            to="/profil"
            aria-label="Buka akun"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-lg font-bold text-on-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {inisial(sesi?.nama ?? 'Kru')}
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-steel">{sapaan()},</p>
            <p className="truncate font-display text-xl font-bold leading-tight tracking-tight text-ink">{sesi?.nama ?? 'Kru'}</p>
          </div>
        </header>
      )}

      {dalamAplikasi && (
        <div role="alert" className="banner-masuk border-b border-hairline bg-canvas px-4 py-3 text-sm">
          <p className="font-medium text-ink">Anda membuka dari aplikasi chat atau media sosial.</p>
          <p className="mt-1 text-steel">Kamera dan pemasangan bisa gagal di sini. Buka alamat ini di Chrome atau Safari.</p>
        </div>
      )}

      {masalahFitur.length > 0 && (
        <div role="alert" className="banner-masuk border-b border-hairline bg-canvas px-4 py-3 text-sm text-ink">
          {masalahFitur.map((m) => (
            <p key={m} className="mt-1 first:mt-0">{m}</p>
          ))}
        </div>
      )}

      {!standalone && (
        <div role="status" className="banner-masuk border-b border-hairline bg-canvas px-4 py-3 text-sm">
          <p className="font-medium text-ink">Pasang aplikasi ke Layar Utama untuk bisa absen.</p>
          <p className="mt-1 text-steel">iPhone: Bagikan lalu Tambah ke Layar Utama. Masuk dan lihat data tetap bisa tanpa pasang.</p>
          {bisaPasang && (
            <Button onClick={() => void pasang()} className="mt-2">
              Pasang aplikasi
            </Button>
          )}
        </div>
      )}

      {ada && (
        <div role="status" className="banner-masuk border-b border-hairline bg-canvas px-4 py-3 text-sm">
          <p className="font-medium text-ink">Versi baru tersedia.</p>
          <Button onClick={muat} className="mt-2">
            Muat ulang
          </Button>
        </div>
      )}

      <main className={fokusAbsen ? 'flex min-h-0 flex-1 flex-col overflow-y-auto bg-canvas' : 'flex-1 bg-surface px-4 pb-24 pt-4'}>
        {tertutup(lokasi.pathname, ditutup)
          ? <HalamanDitutup ke="/profil" />
          : <Suspense fallback={null}>{children ?? <Outlet />}</Suspense>}
      </main>

      {!fokusAbsen && !formulirPengajuan && <nav ref={navRef} aria-label="Utama" className="nav-statis fixed inset-x-0 bottom-0 border-t border-hairline bg-canvas pb-[env(safe-area-inset-bottom)]">
        <div className="tab-bar mx-auto grid max-w-xl px-2 py-2" style={{ gridTemplateColumns: `repeat(${TAB_AKTIF.length}, minmax(0, 1fr))` }}>
          <span
            aria-hidden
            className="pil-tab"
            style={{
              width: `calc((100% - 16px) / ${TAB_AKTIF.length})`,
              transform: `translateX(${Math.max(indeksAktif, 0) * 100}%)`,
              opacity: indeksAktif < 0 ? 0 : 1,
            }}
          />
          {TAB_AKTIF.map((t, i) => (
            <NavLink
              key={t.ke}
              to={t.ke}
              end={t.ke === '/'}
              viewTransition
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                navigasiPandangan(navigasi, t.ke, arahAntarTab(indeksAktif, i));
              }}
              className={({ isActive }) =>
                `tab-tombol relative z-10 flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-field px-1 py-1.5 text-[12.5px] font-medium ${
                  isActive ? 'text-gold-deep' : 'text-steel'
                }`
              }
            >
              <span className="relative">
                <t.ikon size={22} weight="duotone" aria-hidden />
                {t.ke === '/inbox' && jumlahInbox > 0 && (
                  <span className="absolute -right-2 -top-1 grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-4 text-white">
                    {jumlahInbox > 99 ? '99+' : jumlahInbox}
                    <span className="sr-only"> baru</span>
                  </span>
                )}
              </span>
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>}
    </div>
  );
}
