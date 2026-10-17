import { Link } from 'react-router';
import { useAuth } from '../lib/auth';
import { formatMB, useDataAplikasi } from '../lib/data';

function barisStatus(data: ReturnType<typeof useDataAplikasi>): string {
  if (data.status === 'memeriksa') return 'Memeriksa…';
  if (data.status === 'mengunduh') return `Mengunduh… ${formatMB(data.selesaiByte)} dari ${formatMB(data.totalByte)}`;
  if (data.status === 'gagal') return data.galat === '' ? 'Gagal memeriksa.' : data.galat;
  if (data.status === 'perlu-unduh') return 'Belum lengkap.';
  return data.totalByte > 0 ? `Siap · ${formatMB(data.totalByte)}` : 'Siap.';
}

// D9: one honest row about the on-device data plus a recheck button.
// No delete button: wiping the cache would only force a 24 MB re-download.
export function Profil() {
  const { sesi, keluar } = useAuth();
  const data = useDataAplikasi();
  const sibuk = data.status === 'memeriksa' || data.status === 'mengunduh';

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Profil</h1>
      <div className="kartu">
        <p className="font-semibold text-ink">{sesi?.nama ?? 'Kru Laksamana Muda'}</p>
        <p className="mt-1 text-sm text-steel">Sesi tersimpan di perangkat ini. Jangan bagikan PIN ke siapa pun.</p>
      </div>
      <section aria-label="Data aplikasi" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">Data aplikasi</h2>
        <p role="status" className="mt-1 text-sm text-steel">
          Data aplikasi: {barisStatus(data)}
        </p>
        {data.status === 'mengunduh' && (
          <div
            role="progressbar"
            aria-label="Kemajuan unduh ulang"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={data.totalByte > 0 ? Math.round((data.selesaiByte / data.totalByte) * 100) : 0}
            className="mt-3 h-3 overflow-hidden rounded-full bg-surface"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${data.totalByte > 0 ? Math.round((data.selesaiByte / data.totalByte) * 100) : 0}%` }}
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => void data.periksaUlang()}
          disabled={sibuk}
          className="btn btn-sekunder mt-3 w-full"
        >
          {sibuk ? 'Memeriksa…' : 'Periksa & unduh ulang'}
        </button>
        {(data.status === 'perlu-unduh' || data.status === 'gagal') && (
          <Link to="/siapkan" className="btn btn-primer mt-2 w-full">
            Buka Siapkan aplikasi
          </Link>
        )}
      </section>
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
