import { useEffect, useRef, useState } from 'react';
import { Button } from '@/komponen/ui/button';

// Small inline discard guard for Kelola center modals. Rendered inside the
// open dialog (not a nested dialog), so the outer focus trap keeps working.
// The sheet title owns the visible heading, so this renders only the
// explanation plus the action pair outside any tint. Lanjut keeps every
// value; Buang performs no write.
export function KonfirmasiBuang({
  lanjut,
  buang,
  judul = 'Buang perubahan?',
  deskripsi = 'Perubahan belum tersimpan akan hilang. Lanjut mengedit mempertahankan semua nilai.',
  teksLanjut = 'Lanjut mengedit',
  teksBuang = 'Buang perubahan',
  sibuk = false,
}: {
  lanjut: () => void;
  buang: () => void;
  judul?: string;
  deskripsi?: string;
  teksLanjut?: string;
  teksBuang?: string;
  sibuk?: boolean;
}) {
  const lanjutRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    lanjutRef.current?.focus();
  }, []);

  return (
    <div
      role="alertdialog"
      aria-label={judul}
      aria-describedby="buang-perubahan-deskripsi"
      className="flex flex-col gap-4 pt-1"
    >
      <p id="buang-perubahan-deskripsi" className="text-sm leading-relaxed text-steel">
        {deskripsi}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button ref={lanjutRef} variant="outline" onClick={lanjut} disabled={sibuk} className="flex-1">
          {teksLanjut}
        </Button>
        <Button variant="bahaya" onClick={buang} disabled={sibuk} className="flex-1">
          {teksBuang}
        </Button>
      </div>
    </div>
  );
}

// Dirty-close helper shared by Kelola modals. `tutupAsli` is the real close
// (clears state); `mintaTutup` shows the guard when the draft differs from
// its snapshot, and `buang` closes without writing. `sibuk` blocks every
// close path and double submit until the request finishes.
export function useTanyaBuang(
  terbuka: boolean,
  kotor: boolean,
  sibuk: boolean,
  tutupAsli: () => void,
) {
  const [tanya, setTanya] = useState(false);

  useEffect(() => {
    if (!terbuka || !kotor) setTanya(false);
  }, [terbuka, kotor]);

  const mintaTutup = () => {
    if (sibuk) return;
    if (kotor) {
      setTanya(true);
      return;
    }
    tutupAsli();
  };

  const lanjut = () => setTanya(false);

  const buang = () => {
    if (sibuk) return;
    setTanya(false);
    tutupAsli();
  };

  return { tanya: tanya && !sibuk, mintaTutup, lanjut, buang };
}
