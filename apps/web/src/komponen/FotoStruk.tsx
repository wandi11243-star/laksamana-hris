import { useEffect, useState } from 'react';
import { Button } from '@/komponen/ui/button';
import { ambilBlobTerlindungi } from '../lib/unduh';
import { LABEL_KATEGORI, type PengajuanKlaim } from '../lib/klaim/aturan';

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

// Receipt photo viewer inside LembarBawah: fetches the protected binary only
// when mounted/opened, guards against stale responses when switching claims,
// and revokes its object URL on claim switch or unmount. Only the photo box
// scrolls (bounded in dvh) so the sheet never gets nested scrollbars.
export function FotoStruk({
  klaim,
  ringkas = false,
  kelasFoto,
}: {
  klaim: PengajuanKlaim;
  ringkas?: boolean;
  kelasFoto?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<'memuat' | 'siap' | 'gagal'>('memuat');
  const [perbesar, setPerbesar] = useState(false);
  const [ulang, setUlang] = useState(0);

  useEffect(() => {
    let aktif = true;
    let urlAktif: string | null = null;
    setStatus('memuat');
    setUrl(null);
    setPerbesar(false);

    void ambilBlobTerlindungi(`/hris/klaim/${encodeURIComponent(klaim.id)}/struk`)
      .then((blob) => {
        if (!aktif) return;
        urlAktif = URL.createObjectURL(blob);
        setUrl(urlAktif);
        setStatus('siap');
      })
      .catch(() => {
        if (!aktif) return;
        setStatus('gagal');
      });

    return () => {
      aktif = false;
      if (urlAktif) URL.revokeObjectURL(urlAktif);
    };
  }, [klaim.id, ulang]);

  const alt = `Foto struk ${LABEL_KATEGORI[klaim.kategori]} tanggal ${klaim.tanggal} senilai ${rp(klaim.nominal)}`;

  if (status === 'memuat') {
    return (
      <p role="status" className="text-sm text-steel">
        Memuat foto struk…
      </p>
    );
  }

  if (status === 'gagal' || !url) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-sm font-medium text-coral-dark">
          Gagal memuat foto struk.
        </p>
        <Button variant="outline" size="sm" onClick={() => setUlang((n) => n + 1)}>
          Coba lagi
        </Button>
      </div>
    );
  }

  const tinggiFoto = ringkas ? 'max-h-[24dvh]' : 'max-h-[50dvh]';

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={perbesar}
          onClick={() => setPerbesar((v) => !v)}
        >
          {perbesar ? 'Ukuran pas' : 'Perbesar 2×'}
        </Button>
      </div>
      <div className={`${tinggiFoto}${kelasFoto ? ` ${kelasFoto}` : ''} overflow-auto rounded-2xl border border-hairline-soft bg-surface`}>
        <img
          src={url}
          alt={alt}
          className={perbesar ? 'w-[200%] max-w-none h-auto' : 'w-full h-auto'}
        />
      </div>
    </div>
  );
}
