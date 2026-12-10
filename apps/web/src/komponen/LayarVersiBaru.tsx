import { useState } from 'react';
import { useLocation } from 'react-router';
import { ArrowClockwise } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { useVersiBaru } from '../lib/versi';

/**
 * A new version must be loaded before the app can be used again: a full-screen
 * cover with one button. It waits while the camera flow is open (punch, face
 * enrolment) so a clock-in is never cut off halfway.
 */
export function LayarVersiBaru() {
  const { ada, muat } = useVersiBaru();
  const { pathname, search } = useLocation();
  const [memuat, setMemuat] = useState(false);
  const kamera = pathname === '/daftar-wajah' || (pathname === '/absen' && new URLSearchParams(search).has('arah'));
  if (!ada || kamera) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="versi-baru-judul"
      aria-describedby="versi-baru-isi"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-surface px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-center"
    >
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-canvas text-ink shadow-panel">
        <ArrowClockwise size={32} />
      </span>
      <h1 id="versi-baru-judul" className="font-display text-2xl font-bold text-ink">Versi baru tersedia</h1>
      <p id="versi-baru-isi" className="max-w-sm text-base text-slate">
        Muat ulang dulu untuk memakai versi terbaru. Data yang sudah tersimpan tidak hilang.
      </p>
      <Button
        autoFocus
        className="w-full max-w-sm"
        disabled={memuat}
        onClick={() => {
          setMemuat(true);
          muat();
        }}
      >
        {memuat && <span aria-hidden className="spinner" />}
        {memuat ? 'Memuat…' : 'Muat ulang'}
      </Button>
    </div>
  );
}
