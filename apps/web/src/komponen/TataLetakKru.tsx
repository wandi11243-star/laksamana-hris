import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useEffect, useMemo, useRef } from 'react';
import { Clock, FileText, House, ListBullets, User } from '@phosphor-icons/react';
import { useAuth } from '../lib/auth';
import { cekFitur, pesanFitur } from '../lib/fitur';
import { arahAntarTab, navigasiPandangan } from '../lib/gerak';
import { usePasang } from '../lib/pasang';
import { perambanAplikasi } from '../lib/peramban';
import { useVersiBaru } from '../lib/versi';

// Crew shell: white top bar with the yellow wordmark (Top Navigation) and a
// five-tab bottom nav. Kelola entry appears for accounts with HR or approval
// scope (full gating stays server-side).

// Time-based greeting mirrors the crew's previous attendance app, so the
// home screen feels familiar on day one.
function sapaan(): string {
  const jam = new Date().getHours();
  if (jam < 11) return 'Selamat pagi';
  if (jam < 15) return 'Selamat siang';
  if (jam < 19) return 'Selamat sore';
  return 'Selamat malam';
}

// Initial-based avatar: an honest placeholder per R-23, never a fake photo.
function inisial(nama: string): string {
  const huruf = nama
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((kata) => kata[0] ?? '')
    .join('');
  return huruf === '' ? '?' : huruf.toUpperCase();
}

// Five tabs, each pointing at a real crew route (R-24): Beranda, Absen,
// Pengajuan, Riwayat, Akun.
const TAB = [
  { ke: '/', label: 'Beranda', ikon: House },
  { ke: '/absen', label: 'Absen', ikon: Clock },
  { ke: '/pengajuan', label: 'Pengajuan', ikon: FileText },
  { ke: '/riwayat', label: 'Riwayat', ikon: ListBullets },
  { ke: '/profil', label: 'Akun', ikon: User },
];

export function TataLetakKru() {
  const { sesi, keluar } = useAuth();
  const { standalone, bisaPasang, pasang } = usePasang();
  const { ada, muat } = useVersiBaru();
  const masalahFitur = useMemo(() => pesanFitur(cekFitur()), []);
  const dalamAplikasi = useMemo(() => perambanAplikasi(), []);
  const navigasi = useNavigate();
  const lokasi = useLocation();
  // Active tab by path: the sliding pill follows this index, and the
  // transition direction comes from index order (right = from the right).
  const indeksAktif = TAB.findIndex((t) =>
    t.ke === '/' ? lokasi.pathname === '/' : lokasi.pathname === t.ke || lokasi.pathname.startsWith(`${t.ke}/`),
  );
  // Docked sheets (Clock In card) sit on top of the bottom nav, never over
  // it: publish the nav's live height, safe area included, as a CSS var.
  const navRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const akar = document.documentElement;
    const pasangTinggi = () => akar.style.setProperty('--tinggi-nav', `${nav.getBoundingClientRect().height}px`);
    pasangTinggi();
    const amati = typeof ResizeObserver === 'function' ? new ResizeObserver(pasangTinggi) : null;
    amati?.observe(nav);
    return () => {
      amati?.disconnect();
      akar.style.removeProperty('--tinggi-nav');
    };
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-canvas">
      <header className="kop-statis flex items-center gap-3 border-b border-hairline bg-canvas px-4 py-3">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-yellow text-sm font-semibold text-primary">
          {inisial(sesi?.nama ?? '')}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-steel">{sapaan()},</p>
          <p className="truncate text-sm font-medium text-ink">{sesi?.nama ?? 'Kru'}</p>
        </div>
        <button type="button" onClick={() => void keluar()} className="btn btn-sekunder min-h-11 px-4 py-2">
          Keluar
        </button>
      </header>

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
            <button type="button" onClick={() => void pasang()} className="btn btn-primer mt-2">
              Pasang aplikasi
            </button>
          )}
        </div>
      )}

      {ada && (
        <div role="status" className="banner-masuk border-b border-hairline bg-canvas px-4 py-3 text-sm">
          <p className="font-medium text-ink">Versi baru tersedia.</p>
          <button type="button" onClick={muat} className="btn btn-primer mt-2">
            Muat ulang
          </button>
        </div>
      )}

      <main className="flex-1 bg-surface px-4 pb-24 pt-4">
        <Outlet />
      </main>

      <nav ref={navRef} aria-label="Utama" className="nav-statis fixed inset-x-0 bottom-0 border-t border-hairline bg-canvas pb-[env(safe-area-inset-bottom)]">
        <div className="tab-bar mx-auto grid max-w-xl grid-cols-5 px-2 py-2">
          <span
            aria-hidden
            className="pil-tab"
            style={{
              transform: `translateX(${Math.max(indeksAktif, 0) * 100}%)`,
              opacity: indeksAktif < 0 ? 0 : 1,
            }}
          />
          {TAB.map((t, i) => (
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
                `tab-tombol relative z-10 flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-[11px] font-medium ${
                  isActive ? 'text-on-primary' : 'text-steel'
                }`
              }
            >
              <t.ikon size={22} weight="duotone" aria-hidden />
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
