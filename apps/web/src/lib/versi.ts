import { useEffect, useState } from 'react';

// 'Versi baru tersedia' prompt for the service worker update, using the raw
// Service Worker API (no virtual module: it does not resolve on Vite 8).
export function useVersiBaru(): { ada: boolean; muat: () => void } {
  const [ada, setAda] = useState(false);
  const [tunggu, setTunggu] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let mati = false;
    void navigator.serviceWorker.getRegistration().then((r) => {
      if (mati || !r) return;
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
    return () => {
      mati = true;
    };
  }, []);

  const muat = () => {
    tunggu?.postMessage({ type: 'SKIP_WAITING' });
    window.location.reload();
  };

  return { ada, muat };
}
