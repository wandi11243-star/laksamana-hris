import { useAuth } from '../lib/auth';

// Profil: sesi + keluar. Baris data aplikasi (D9) dicabut bersama gate
// unduhan (S8): pengenal wajah kini dihitung layanan, bukan di HP.
// Email + No. HP read-only dari sesi login; backend lama yang tidak mengirim
// field kontak tampil sebagai '—'. Tidak ada endpoint edit di sini.
export function Profil() {
  const { sesi, keluar } = useAuth();
  const email = String(sesi?.email ?? '').trim();
  const noHp = String(sesi?.noHp ?? sesi?.no_hp ?? '').trim();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Profil</h1>
      <div className="kartu">
        <p className="font-semibold text-ink">{sesi?.nama ?? 'Kru Laksamana Muda'}</p>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex gap-2">
            <dt className="w-16 shrink-0 text-steel">Email</dt>
            <dd className="text-ink">{email || '—'}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-16 shrink-0 text-steel">No. HP</dt>
            <dd className="text-ink">{noHp || '—'}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-steel">Sesi tersimpan di perangkat ini. Jangan bagikan PIN ke siapa pun.</p>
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
