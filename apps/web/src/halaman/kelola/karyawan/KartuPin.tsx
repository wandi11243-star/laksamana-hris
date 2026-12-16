import { useState } from 'react';
import { Button } from '@/komponen/ui/button';
import { klien } from '../../../lib/api';
import { useSuperadmin } from '../../../lib/akses';

// Superadmin only (the server enforces it and logs every look). The PIN is
// fetched on demand and never cached.
export function KartuPin({ userId, nama }: { userId: string; nama: string }) {
  const { superadmin } = useSuperadmin(true);
  const [pin, setPin] = useState<string | null>(null);
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState('');
  if (!superadmin) return null;

  const lihat = async () => {
    setMemproses(true);
    setGalat('');
    try {
      setPin((await klien.get<{ pin: string }>(`/account/users/${encodeURIComponent(userId)}/pin`)).pin);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'PIN gagal dimuat.');
    } finally {
      setMemproses(false);
    }
  };

  return (
    <section aria-label="PIN masuk" className="rounded-xl border border-hairline bg-white p-4 shadow-sm">
      <h2 className="text-lg font-bold text-ink">PIN masuk</h2>
      <p className="mt-1 text-sm text-slate">Hanya superadmin yang bisa melihat. Setiap kali dilihat, tercatat di server.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {pin === null ? (
          <Button variant="outline" size="sm" memproses={memproses} onClick={() => void lihat()}>Lihat PIN</Button>
        ) : (
          <>
            <output aria-label={`PIN ${nama}`} className="text-xl font-semibold tracking-widest text-ink tabular-nums">{pin}</output>
            <Button variant="ghost" size="sm" onClick={() => setPin(null)}>Sembunyikan</Button>
          </>
        )}
      </div>
      {galat !== '' && <p role="alert" className="mt-2 text-sm text-coral-dark">{galat}</p>}
    </section>
  );
}
