import { useEffect, useState } from 'react';

// iPhone must run from the Home Screen before punching. Android only
// suggests installing when the browser offers it.
export function sedangStandalone(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

interface HasilPasang {
  standalone: boolean;
  bisaPasang: boolean;
  pasang: () => Promise<void>;
}

export function usePasang(): HasilPasang {
  const [standalone] = useState(sedangStandalone);
  const [acara, setAcara] = useState<Event | null>(null);

  useEffect(() => {
    const simpan = (e: Event) => {
      e.preventDefault();
      setAcara(e);
    };
    window.addEventListener('beforeinstallprompt', simpan);
    return () => window.removeEventListener('beforeinstallprompt', simpan);
  }, []);

  const pasang = async () => {
    const p = acara as (Event & { prompt: () => Promise<void> }) | null;
    if (p) {
      await p.prompt();
      setAcara(null);
    }
  };

  return { standalone, bisaPasang: acara !== null, pasang };
}
