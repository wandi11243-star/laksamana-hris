import { useEffect, useRef, useState } from 'react';
import { Button } from '@/komponen/ui/button';

// Small inline discard guard for Kelola center modals. Rendered inside the
// open dialog (not a nested dialog), so the outer focus trap keeps working.
// Lanjut mengedit keeps every value; Buang perubahan performs no write.
export function KonfirmasiBuang({
  lanjut,
  buang,
}: {
  lanjut: () => void;
  buang: () => void;
}) {
  const lanjutRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    lanjutRef.current?.focus();
  }, []);

  return (
    <div
      role="alertdialog"
      aria-label="Buang perubahan?"
      aria-describedby="buang-perubahan-deskripsi"
      className="rounded-xl border border-hairline-strong bg-surface-yellow px-3 py-2.5"
    >
      <p className="text-sm font-medium text-ink">Buang perubahan?</p>
      <p id="buang-perubahan-deskripsi" className="mt-0.5 text-sm text-steel">
        Perubahan belum tersimpan akan hilang. Lanjut mengedit mempertahankan semua nilai.
      </p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <Button ref={lanjutRef} variant="outline" onClick={lanjut} className="flex-1">
          Lanjut mengedit
        </Button>
        <Button variant="bahaya" onClick={buang} className="flex-1">
          Buang perubahan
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
    if (!terbuka) setTanya(false);
  }, [terbuka]);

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
