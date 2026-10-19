import { useAuth } from '../lib/auth';

// Profil: sesi + keluar. Baris data aplikasi (D9) dicabut bersama gate
// unduhan (S8): pengenal wajah kini dihitung layanan, bukan di HP.
export function Profil() {
  const { sesi, keluar } = useAuth();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Profil</h1>
      <div className="kartu">
        <p className="font-semibold text-ink">{sesi?.nama ?? 'Kru Laksamana Muda'}</p>
        <p className="mt-1 text-sm text-steel">Sesi tersimpan di perangkat ini. Jangan bagikan PIN ke siapa pun.</p>
      </div>
      <button
        type="button"
        onClick={() => void keluar()}
        className="btn btn-sekunder text-coral-dark"
      >
        Keluar
      </button>
    </div>
  );
}
