import { NavLink, Outlet } from 'react-router';
import { useMemo } from 'react';
import { useAuth } from '../lib/auth';
import { cekFitur, pesanFitur } from '../lib/fitur';
import { usePasang } from '../lib/pasang';
import { perambanAplikasi } from '../lib/peramban';
import { useVersiBaru } from '../lib/versi';

// Crew shell: mobile-first bottom navigation. Kelola entry appears for
// accounts with HR or approval scope (full gating stays server-side).
export function TataLetakKru() {
  const { sesi, keluar } = useAuth();
  const { standalone, bisaPasang, pasang } = usePasang();
  const { ada, muat } = useVersiBaru();
  const masalahFitur = useMemo(() => pesanFitur(cekFitur()), []);
  const dalamAplikasi = useMemo(() => perambanAplikasi(), []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-latar">
      <header className="flex items-center gap-3 border-b border-garis px-4 py-3">
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded bg-emas font-bold text-white">
          LM
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">HRIS Laksamana Muda</p>
          <p className="truncate text-xs text-bisik">{sesi?.nama ?? ''}</p>
        </div>
        <button
          type="button"
          onClick={() => void keluar()}
          className="min-h-11 rounded border border-garis px-3 text-sm font-medium text-emas"
        >
          Keluar
        </button>
      </header>

      {dalamAplikasi && (
        <div role="alert" className="border-b border-garis bg-white px-4 py-3 text-sm">
          <p className="font-medium">Anda membuka dari aplikasi chat atau media sosial.</p>
          <p className="mt-1 text-bisik">Kamera dan pemasangan bisa gagal di sini. Buka alamat ini di Chrome atau Safari.</p>
        </div>
      )}

      {masalahFitur.length > 0 && (
        <div role="alert" className="border-b border-garis bg-white px-4 py-3 text-sm">
          {masalahFitur.map((m) => (
            <p key={m} className="mt-1 first:mt-0">{m}</p>
          ))}
        </div>
      )}

      {!standalone && (
        <div role="status" className="border-b border-garis bg-white px-4 py-3 text-sm">
          <p className="font-medium">Pasang aplikasi ke Layar Utama untuk bisa absen.</p>
          <p className="mt-1 text-bisik">iPhone: Bagikan lalu Tambah ke Layar Utama. Masuk dan lihat data tetap bisa tanpa pasang.</p>
          {bisaPasang && (
            <button
              type="button"
              onClick={() => void pasang()}
              className="mt-2 min-h-11 rounded bg-emas px-4 py-2 font-medium text-white"
            >
              Pasang aplikasi
            </button>
          )}
        </div>
      )}

      {ada && (
        <div role="status" className="border-b border-garis bg-white px-4 py-3 text-sm">
          <p className="font-medium">Versi baru tersedia.</p>
          <button
            type="button"
            onClick={muat}
            className="mt-2 min-h-11 rounded bg-emas px-4 py-2 font-medium text-white"
          >
            Muat ulang
          </button>
        </div>
      )}

      <main className="flex-1 px-4 pb-24 pt-4">
        <Outlet />
      </main>

      <nav aria-label="Utama" className="fixed inset-x-0 bottom-0 border-t border-garis bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl grid-cols-4">
          {[
            { ke: '/', label: 'Beranda' },
            { ke: '/absen', label: 'Absen' },
            { ke: '/pengajuan', label: 'Pengajuan' },
            { ke: '/profil', label: 'Profil' },
          ].map((t) => (
            <NavLink
              key={t.ke}
              to={t.ke}
              end={t.ke === '/'}
              className={({ isActive }) =>
                `grid min-h-16 place-items-center text-sm font-medium ${isActive ? 'text-emas' : 'text-bisik'}`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
