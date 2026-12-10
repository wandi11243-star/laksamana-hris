import { useState } from 'react';
import { useLocation } from 'react-router';
import { BellRinging } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { useIzinPush } from '../lib/push';

/**
 * Asks for notification permission once, full screen, right after sign-in:
 * shift reminders and request decisions arrive as push. It shows only while
 * the browser has not been asked yet, and waits while the camera flow is
 * open. Should the browser close its prompt without an answer, a second
 * button lets the person go on.
 */
export function LayarIzinNotifikasi() {
  const { izin, minta } = useIzinPush(true);
  const { pathname, search } = useLocation();
  const [meminta, setMeminta] = useState(false);
  const [sudahCoba, setSudahCoba] = useState(false);
  const [lewat, setLewat] = useState(false);
  const kamera = pathname === '/daftar-wajah' || (pathname === '/absen' && new URLSearchParams(search).has('arah'));
  if (izin !== 'belum' || lewat || kamera) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="izin-notif-judul"
      aria-describedby="izin-notif-isi"
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-surface px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-center"
    >
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-canvas text-ink shadow-panel">
        <BellRinging size={32} />
      </span>
      <h1 id="izin-notif-judul" className="font-display text-2xl font-bold text-ink">Aktifkan notifikasi</h1>
      <p id="izin-notif-isi" className="max-w-sm text-base text-slate">
        Kamu akan diingatkan 15 menit sebelum shift dan saat waktunya absen pulang, juga diberi tahu saat ada shift baru atau
        pengajuanmu disetujui atau ditolak.
      </p>
      <p className="max-w-sm text-sm text-slate">Setelah menekan tombol, pilih “Izinkan”.</p>
      <Button
        autoFocus
        className="w-full max-w-sm"
        disabled={meminta}
        onClick={async () => {
          setMeminta(true);
          try {
            await minta();
          } finally {
            setMeminta(false);
            setSudahCoba(true);
          }
        }}
      >
        {meminta && <span aria-hidden className="spinner" />}
        {meminta ? 'Menunggu jawaban…' : 'Aktifkan notifikasi'}
      </Button>
      {sudahCoba && (
        <Button variant="ghost" className="w-full max-w-sm" onClick={() => setLewat(true)}>
          Lewati dulu
        </Button>
      )}
    </div>
  );
}
