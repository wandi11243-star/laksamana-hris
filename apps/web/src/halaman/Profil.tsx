import { useAuth } from '../lib/auth';

export function Profil() {
  const { sesi, keluar } = useAuth();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Profil</h1>
      <div className="rounded border border-garis bg-white p-4">
        <p className="font-semibold">{sesi?.nama ?? 'Kru Laksamana Muda'}</p>
        <p className="mt-1 text-sm text-bisik">Sesi tersimpan di perangkat ini. Jangan bagikan PIN ke siapa pun.</p>
      </div>
      <button
        type="button"
        onClick={() => void keluar()}
        className="min-h-11 rounded border border-garis bg-white px-4 py-2 text-sm font-medium text-ditolak"
      >
        Keluar
      </button>
    </div>
  );
}
