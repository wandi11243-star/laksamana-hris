import { useEffect, useState } from 'react';

// 'Versi baru tersedia' prompt for the service worker update, using the raw
// Service Worker API (no virtual module: it does not resolve on Vite 8).
// The app stays open for days on a phone, so it also asks the server for a
// new version every 30 minutes and whenever it comes back to the foreground.
const CEK_MS = 30 * 60 * 1000;

export function useVersiBaru(): { ada: boolean; muat: () => void } {
  const [ada, setAda] = useState(false);
  const [tunggu, setTunggu] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let mati = false;
    let reg: ServiceWorkerRegistration | undefined;
    const cek = () => {
      if (reg && navigator.onLine) void reg.update().catch(() => undefined);
    };
    const tampak = () => {
      if (document.visibilityState === 'visible') cek();
    };
    void navigator.serviceWorker.getRegistration().then((r) => {
      if (mati || !r) return;
      reg = r;
      const catat = (w: ServiceWorker | null) => {
        if (w) {
          setTunggu(w);
          setAda(true);
        }
      };
      if (r.waiting) catat(r.waiting);
      r.addEventListener('updatefound', () => {
        const w = r.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) catat(w);
        });
      });
    });
    const jam = window.setInterval(cek, CEK_MS);
    document.addEventListener('visibilitychange', tampak);
    return () => {
      mati = true;
      window.clearInterval(jam);
      document.removeEventListener('visibilitychange', tampak);
    };
  }, []);

  const muat = () => {
    // Reload once the new worker has taken over, so the page is not served by
    // the old one again; fall back to a plain reload if that never comes.
    let sudah = false;
    const ulang = () => {
      if (sudah) return;
      sudah = true;
      window.location.reload();
    };
    navigator.serviceWorker?.addEventListener('controllerchange', ulang);
    tunggu?.postMessage({ type: 'SKIP_WAITING' });
    window.setTimeout(ulang, 3000);
  };

  return { ada, muat };
}
