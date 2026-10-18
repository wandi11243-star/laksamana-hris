import { CheckCircle, HourglassMedium, XCircle } from '@phosphor-icons/react';
import { humanAlasan, type ArahKetukan, type PunchResult } from '@laksamana/api';
import { hasilTenang, MS_TUNDA_LENCANA } from '../lib/gerak';
import { LembarBawah } from './LembarBawah';
import { LencanaStatus } from './LencanaStatus';

// "1 j 20 mnt" for 80, "8 j" for 480, "20 mnt" for 20.
function formatKurang(menit: number): string {
  const m = Math.max(0, Math.round(menit));
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} j` : `${h} j ${r} mnt`;
}

// 2026-10-17 → "Sabtu, 17 Okt 2026", read as a calendar date (no TZ shift).
function formatTanggal(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(y, m - 1, d),
  );
}

type Nada = 'sukses' | 'tunggu' | 'gagal';

const IKON: Record<Nada, { Ikon: typeof CheckCircle; kelas: string }> = {
  sukses: { Ikon: CheckCircle, kelas: 'bg-teal-light text-moss-dark' },
  tunggu: { Ikon: HourglassMedium, kelas: 'bg-surface-yellow text-yellow-dark' },
  gagal: { Ikon: XCircle, kelas: 'bg-coral-light text-coral-dark' },
};

function IkonHasil({ nada }: { nada: Nada }) {
  const { Ikon, kelas } = IKON[nada];
  return (
    <span aria-hidden className={`hasil-ikon mx-auto grid h-20 w-20 place-items-center rounded-full ${kelas}`}>
      <Ikon size={48} weight="fill" />
    </span>
  );
}

/**
 * The end of an Absen Masuk/Pulang, as one drawer instead of Talenta's full page:
 * a success or failure icon, the stamped time, and where to go next. A
 * sent punch closes to Beranda; a failed send closes back to the camera.
 */
export function LembarHasilAbsen({
  arah,
  hasil,
  gagal,
  shift,
  lokasi,
  selesai,
  cobaLagi,
  bisaKirimUlang = false,
  kirimUlangSibuk = false,
  onKirimUlang,
}: {
  arah: ArahKetukan;
  hasil: PunchResult | null;
  gagal: string;
  shift: string;
  lokasi: string;
  selesai: () => void;
  cobaLagi: () => void;
  bisaKirimUlang?: boolean;
  kirimUlangSibuk?: boolean;
  onKirimUlang?: () => void;
}) {
  const judulArah = arah === 'MASUK' ? 'Absen Masuk' : 'Absen Pulang';
  const terbuka = hasil !== null || gagal !== '';

  if (!hasil) {
    return (
      <LembarBawah terbuka={terbuka} tutup={cobaLagi} judul={`${judulArah} gagal`}>
        <div role="alert" className="flex flex-col gap-4 text-center">
          <IkonHasil nada="gagal" />
          <p className="text-sm text-steel">{gagal}</p>
          <div className="flex flex-col gap-2">
            {bisaKirimUlang && onKirimUlang ? (
              <button type="button" autoFocus onClick={onKirimUlang} disabled={kirimUlangSibuk} className="btn btn-primer w-full">
                {kirimUlangSibuk ? 'Mengirim…' : 'Kirim ulang'}
              </button>
            ) : null}
            <button type="button" autoFocus={!(bisaKirimUlang && onKirimUlang)} onClick={cobaLagi} className="btn btn-sekunder w-full">
              Kembali
            </button>
            <button type="button" onClick={selesai} className="btn btn-sekunder w-full">
              Kembali ke beranda
            </button>
          </div>
        </div>
      </LembarBawah>
    );
  }

  const p = hasil.punch;
  const tenang = hasilTenang(p.status);
  const nada: Nada = p.status === 'VALID' ? 'sukses' : p.status === 'DITOLAK' ? 'gagal' : 'tunggu';
  const judul = hasil.duplikat
    ? `${judulArah} sudah tercatat`
    : p.status === 'VALID'
      ? `${judulArah} berhasil`
      : p.status === 'DITOLAK'
        ? `${judulArah} ditolak`
        : `${judulArah} terkirim`;
  const telat = Math.round(p.telat_menit ?? 0);

  return (
    <LembarBawah terbuka={terbuka} tutup={selesai} judul={judul}>
      <div role="status" data-testid="hasil-absen" className={`hasil-kartu flex flex-col gap-4${tenang ? ' hasil-tenang' : ''}`}>
        <IkonHasil nada={nada} />
        <div className="text-center">
          <p className="hasil-jam text-[40px] font-medium leading-none tracking-tight text-ink">{p.jam} WIB</p>
          {p.tanggal_kerja && <p className="mt-2 text-sm text-steel">{formatTanggal(p.tanggal_kerja)}</p>}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <span className="hasil-lencana" style={{ animationDelay: `${MS_TUNDA_LENCANA}ms` }}>
              <LencanaStatus status={p.status} />
            </span>
            {telat > 0 && <span className="lencana lencana-tunggu">Telat {telat} mnt</span>}
            {p.pulang_awal === true && (
              <span className="lencana lencana-info">Pulang awal (kurang {formatKurang(p.kurang_menit ?? 0)})</span>
            )}
          </div>
        </div>

        <dl className="flex flex-col divide-y divide-hairline-soft rounded-2xl bg-surface px-4 text-sm">
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-steel">Shift</dt>
            <dd className="text-right font-medium text-ink">{shift}</dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-steel">Lokasi</dt>
            <dd className="text-right font-medium text-ink">{lokasi}</dd>
          </div>
        </dl>

        {hasil.duplikat && <p className="text-center text-sm text-steel">Sudah tercatat sebelumnya.</p>}
        {p.alasan_antrean.length > 0 && (
          <p className="text-center text-sm text-steel">Menunggu keputusan HR: {humanAlasan(p.alasan_antrean)}.</p>
        )}
        {p.status === 'VALID' && <p className="text-center text-sm text-ink">Absen tercatat.</p>}

        <button type="button" autoFocus onClick={selesai} className="btn btn-primer w-full">
          Selesai
        </button>
      </div>
    </LembarBawah>
  );
}
