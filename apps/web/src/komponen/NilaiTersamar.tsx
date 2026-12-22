import { useState } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';

// A masked value with an eye button. `buka` returns the full value and is only
// called when asked, so contacts are not fetched before anyone wants them.
export function NilaiTersamar({
  label,
  samar,
  buka,
}: {
  label: string;
  samar: string;
  buka: () => string | Promise<string>;
}) {
  const [asli, setAsli] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [gagal, setGagal] = useState(false);

  const tekan = async () => {
    if (asli !== null) {
      setAsli(null);
      return;
    }
    setMemuat(true);
    setGagal(false);
    try {
      setAsli(await buka());
    } catch {
      setGagal(true);
    } finally {
      setMemuat(false);
    }
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="tabular-nums">{asli ?? samar}</span>
      <button
        type="button"
        onClick={() => void tekan()}
        disabled={memuat}
        aria-label={`${asli === null ? 'Lihat' : 'Sembunyikan'} ${label}`}
        aria-pressed={asli !== null}
        className="inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-steel hover:bg-surface hover:text-ink disabled:opacity-50"
      >
        {asli === null ? <Eye size={18} aria-hidden /> : <EyeSlash size={18} aria-hidden />}
      </button>
      {gagal && (
        <span role="alert" className="text-xs text-coral-dark">
          Belum bisa dibuka.
        </span>
      )}
    </span>
  );
}
