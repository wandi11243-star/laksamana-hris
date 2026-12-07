import { useEffect, useRef, useState, type RefObject } from 'react';
import { Button } from '@/komponen/ui/button';
import { cn } from '@/lib/utils';
import { pikselDariKanvas, type RgbImage } from './wajah';

export interface HasilFoto {
  /** JPEG 480px quality 0.7 with EXIF stripped by the canvas re-encode. */
  blob: Blob;
  /** Full-resolution RGB pixels for the face embedding. */
  piksel: RgbImage;
}

// Small on purpose: the face service only needs the face, and a ~35 KB upload
// survives lossy mobile paths that choke on 100+ KB (it was 720 px).
const FOTO_LEBAR = 480;

// Warm-up after the stream starts: phone auto-exposure/white-balance needs
// ~2s to settle, and play() can resolve before the first frame flows.
// Capturing earlier yields a black frame that no detector can read.
const PEMANASAN_MS = 2000;

// Live-camera capture only (never <input type=file>): preview may mirror,
// the captured frame never does. All tracks stop when the screen is left.
export function Kamera({
  aktif = true,
  cermin = true,
  videoRef,
  onSiap,
  onGagal,
  className,
  kelasVideo,
}: {
  aktif?: boolean;
  cermin?: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onSiap?: (siap: boolean) => void;
  onGagal?: (pesan: string) => void;
  className?: string;
  kelasVideo?: string;
}) {
  const dalamRef = useRef<HTMLVideoElement | null>(null);
  const video = (el: HTMLVideoElement | null) => {
    dalamRef.current = el;
    if (videoRef) videoRef.current = el;
  };
  const trekRef = useRef<MediaStreamTrack[]>([]);
  const [salah, setSalah] = useState('');
  const [siap, setSiap] = useState(false);
  const [ulang, setUlang] = useState(0);

  useEffect(() => {
    let mati = false;
    if (!aktif) return () => {};
    setSalah('');
    setSiap(false);
    (async () => {
      try {
        const aliran = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        if (mati) {
          aliran.getTracks().forEach((t) => t.stop());
          return;
        }
        trekRef.current = aliran.getTracks();
        const el = dalamRef.current;
        if (el) {
          el.srcObject = aliran;
          await el.play().catch(() => {});
          // Wait for flowing frames (readyState >= HAVE_CURRENT_DATA) plus
          // the exposure warm-up before declaring readiness. Callers gate
          // their capture buttons on onSiap.
          const mulai = Date.now();
          while (!mati && dalamRef.current) {
            const v = dalamRef.current;
            if (v.readyState >= 2 && Date.now() - mulai >= PEMANASAN_MS) break;
            await new Promise((tunggu) => window.setTimeout(tunggu, 200));
          }
          if (!mati && dalamRef.current) {
            setSiap(true);
            onSiap?.(true);
          }
        }
      } catch {
        if (!mati) {
          const pesan = 'Kamera tidak bisa dibuka. Beri izin kamera lalu coba lagi.';
          setSalah(pesan);
          onSiap?.(false);
          onGagal?.(pesan);
        }
      }
    })();
    return () => {
      mati = true;
      trekRef.current.forEach((t) => t.stop());
      trekRef.current = [];
      const el = dalamRef.current;
      if (el) el.srcObject = null;
    };
  }, [aktif, onSiap, onGagal, ulang]);

  return (
    <div className={cn('overflow-hidden rounded bg-black', className)}>
      {salah !== '' ? (
        <div className="flex flex-col gap-2 p-4">
          <p role="alert" className="text-sm text-white">{salah}</p>
          <p className="text-sm text-white/70">Ketuk gembok di address bar untuk membuka izin kamera.</p>
          <Button
            variant="putih"
            onClick={() => {
              setSalah('');
              setUlang((n) => n + 1);
            }}
            className="w-full"
          >
            Coba lagi
          </Button>
        </div>
      ) : (
        <video
          ref={video}
          playsInline
          muted
          autoPlay
          aria-label="Pratinjau kamera depan"
          className={cn('aspect-[3/4] w-full object-cover', cermin && siap && '[transform:scaleX(-1)]', kelasVideo)}
        />
      )}
    </div>
  );
}

/** Grab the live frame into an offscreen canvas (unmirrored). */
export function ambilBingkai(video: HTMLVideoElement): HTMLCanvasElement {
  const kanvas = document.createElement('canvas');
  const w = video.videoWidth || 720;
  const h = video.videoHeight || 960;
  kanvas.width = w;
  kanvas.height = h;
  const ctx = kanvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak bisa dibaca di peramban ini.');
  ctx.drawImage(video, 0, 0, w, h);
  return kanvas;
}

/** Frame to JPEG quality 0.7 (canvas re-encode strips EXIF) + pixels. */
export async function jepret(video: HTMLVideoElement, lebarMaks = FOTO_LEBAR): Promise<HasilFoto> {
  if (video.readyState < 2 || video.videoWidth === 0) {
    throw new Error('Kamera belum siap. Tunggu pratinjau tampil lalu coba lagi.');
  }
  const bingkai = ambilBingkai(video);
  const piksel = pikselDariKanvas(bingkai);
  const skala = Math.min(1, lebarMaks / bingkai.width);
  const kecil = document.createElement('canvas');
  kecil.width = Math.max(1, Math.round(bingkai.width * skala));
  kecil.height = Math.max(1, Math.round(bingkai.height * skala));
  kecil.getContext('2d')?.drawImage(bingkai, 0, 0, kecil.width, kecil.height);
  const blob = await new Promise<Blob | null>((selesai) => kecil.toBlob(selesai, 'image/jpeg', 0.7));
  if (!blob) throw new Error('Foto gagal dibuat. Coba lagi.');
  if (blob.size > 5 * 1024 * 1024) throw new Error('Foto melebihi 5 MB. Coba lagi.');
  return { blob, piksel };
}
