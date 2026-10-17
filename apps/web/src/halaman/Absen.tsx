import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  humanAlasan,
  pesanError,
  type ArahKetukan,
  type LokasiAbsen,
  type PunchResult,
  type TodayResponse,
} from '@laksamana/api';
import { ApiError, klien } from '../lib/api';
import { kirimAbsen } from '../lib/absen';
import { ambilPosisi, terkunciAbsen, type Posisi } from '../lib/lokasi';
import { useQueryAman } from '../lib/query-aman';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { Kamera } from '../lib/wajah/Kamera';

function arahAwal(cari: URLSearchParams): ArahKetukan {
  return cari.get('arah') === 'pulang' ? 'PULANG' : 'MASUK';
}

// Meters between two coordinates; step 1 shows the nearest work site and
// whether the crew member is inside its radius before any photo is taken.
function jarakMeter(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const keRad = (d: number) => (d * Math.PI) / 180;
  const a = 6371000;
  const dLat = keRad(bLat - aLat);
  const dLng = keRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(keRad(aLat)) * Math.cos(keRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * a * Math.asin(Math.sqrt(h));
}

function lokasiTerdekat(pos: Posisi, daftar: LokasiAbsen[]): { lokasi: LokasiAbsen; jarak: number } | null {
  let hasil: { lokasi: LokasiAbsen; jarak: number } | null = null;
  for (const lokasi of daftar) {
    const jarak = jarakMeter(pos.lat, pos.lng, lokasi.lat, lokasi.lng);
    if (!hasil || jarak < hasil.jarak) hasil = { lokasi, jarak };
  }
  return hasil;
}

function labelShift(shift: TodayResponse['shift']): string {
  if (shift === false) return 'Jadwal tidak terbaca.';
  if (shift === null) return 'Tidak ada jadwal hari ini.';
  return `${shift.kode} · ${shift.mulai}–${shift.selesai}`;
}

export function Absen() {
  const [cari] = useSearchParams();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [arah, setArah] = useState<ArahKetukan>(() => arahAwal(cari));
  const [langkah, setLangkah] = useState<1 | 2>(1);
  const [posisi, setPosisi] = useState<Posisi | null>(null);
  const [gpsSalah, setGpsSalah] = useState('');
  const [mencariGps, setMencariGps] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tahap, setTahap] = useState('');
  const [salah, setSalah] = useState('');
  const [hasil, setHasil] = useState<PunchResult | null>(null);
  const [kameraSiap, setKameraSiap] = useState(false);
  const terkunci = terkunciAbsen();
  const judul = arah === 'MASUK' ? 'Clock In' : 'Clock Out';

  const q = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));

  const ambilGps = async () => {
    setMencariGps(true);
    setGpsSalah('');
    try {
      setPosisi(await ambilPosisi());
    } catch (e) {
      setPosisi(null);
      setGpsSalah(e instanceof Error ? e.message : 'Lokasi tidak didapat.');
    } finally {
      setMencariGps(false);
    }
  };

  // Step 1 fixes the location first, like the map screen in the crew's
  // previous app: no face capture is spent when GPS fails. The guards make
  // the re-run safe: fetching sets mencariGps, landing sets posisi, failing
  // sets gpsSalah, so at most one request is ever in flight.
  useEffect(() => {
    if (langkah === 1 && !posisi && !mencariGps && gpsSalah === '') void ambilGps();
  });

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setHasil(null);
    try {
      setTahap('Mengambil lokasi…');
      const r = await kirimAbsen(videoRef.current, arah, alasan);
      setHasil(r);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mengirim absen.');
    } finally {
      setSibuk(false);
      setTahap('');
    }
  };

  if (terkunci) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Absen</h1>
        <div role="status" className="kartu text-sm">
          <p className="font-medium text-ink">Absen dikunci sampai aplikasi dipasang.</p>
          <p className="mt-1 text-steel">iPhone wajib jalan dari Layar Utama: Bagikan lalu Tambah ke Layar Utama, lalu buka lagi dari ikonnya.</p>
        </div>
      </div>
    );
  }

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Absen</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat jadwal hari ini.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const t = q.data;
  const dekat = posisi ? lokasiTerdekat(posisi, t.lokasi) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[32px] bg-primary px-6 pb-6 pt-4 text-on-primary">
        <div className="flex items-center gap-2">
          {langkah === 2 ? (
            <button type="button" onClick={() => setLangkah(1)} aria-label="Kembali ke langkah lokasi" className="grid min-h-11 min-w-11 place-items-center rounded-full text-xl">
              ‹
            </button>
          ) : (
            <Link to="/" aria-label="Kembali ke beranda" className="grid min-h-11 min-w-11 place-items-center rounded-full text-xl text-on-primary">
              ‹
            </Link>
          )}
          <div className="flex-1 text-center">
            <h1 className="text-lg font-medium tracking-tight">{judul}</h1>
            <p className="text-xs text-on-dark-muted">Langkah {langkah} dari 2</p>
          </div>
          <span aria-hidden className="min-w-11" />
        </div>
        <p className="mt-3 rounded-full bg-on-primary px-4 py-2 text-center text-sm font-medium text-primary">{labelShift(t.shift)}</p>
      </div>

      {langkah === 1 && (
        <>
          <fieldset className="grid grid-cols-2 gap-2" aria-label="Arah absen">
            {(['MASUK', 'PULANG'] as const).map((a) => (
              <label key={a} className={`tab-pil cursor-pointer ${arah === a ? 'tab-pil-aktif' : ''}`}>
                <input type="radio" name="arah" value={a} checked={arah === a} onChange={() => setArah(a)} className="sr-only" />
                {a === 'MASUK' ? 'Clock In' : 'Clock Out'}
              </label>
            ))}
          </fieldset>

          <div role="status" aria-live="polite" className="kartu text-sm">
            {mencariGps && <p className="text-steel">Mencari lokasi… pastikan GPS menyala.</p>}
            {gpsSalah !== '' && (
              <div className="flex flex-col gap-2">
                <p className="font-medium text-coral-dark">{gpsSalah}</p>
                <button type="button" onClick={() => void ambilGps()} disabled={mencariGps} className="btn btn-sekunder">
                  Coba lagi
                </button>
              </div>
            )}
            {posisi && (
              <div className="flex flex-col gap-1">
                <p className="font-medium text-ink">Lokasi ditemukan.</p>
                <p className="text-steel">
                  {posisi.lat.toFixed(6)}, {posisi.lng.toFixed(6)} · akurasi ±{posisi.akurasi} m
                </p>
                {dekat ? (
                  <p className={Math.round(dekat.jarak) <= dekat.lokasi.radius ? 'font-medium text-moss-dark' : 'font-medium text-coral-dark'}>
                    {dekat.lokasi.nama} · {Math.round(dekat.jarak)} m dari radius {dekat.lokasi.radius} m
                    {Math.round(dekat.jarak) <= dekat.lokasi.radius ? ' (di dalam area)' : ' (di luar area, tetap bisa dikirim)'}
                  </p>
                ) : (
                  <p className="text-steel">Belum ada lokasi absen terdaftar.</p>
                )}
              </div>
            )}
          </div>

          <button type="button" onClick={() => setLangkah(2)} disabled={!posisi || mencariGps} className="btn btn-primer w-full">
            Lanjutkan
          </button>
        </>
      )}

      {langkah === 2 && (
        <>
          {/* The stream stays mounted for the whole step: capture runs after
              submit, so unmounting on sibuk would kill it before jepret. */}
          <div className="relative">
            <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} />
            <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="aspect-[3/4] h-[72%] rounded-[50%] border-2 border-dashed border-white/90" />
            </div>
          </div>
          <p className="text-center text-sm text-steel">Posisikan wajah di dalam bingkai.</p>

          {!kameraSiap && <p role="status" className="text-sm text-steel">Menyiapkan kamera…</p>}

          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Catatan (opsional)
            <textarea
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              rows={2}
              placeholder="Contoh: dinas luar"
              className="input-teks"
            />
          </label>

          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {tahap !== '' && <p role="status" className="text-sm text-steel">{tahap}</p>}

          <button type="button" onClick={() => void kirim()} disabled={sibuk || !kameraSiap} className="btn btn-primer w-full">
            {sibuk ? 'Mengirim…' : 'Kirim'}
          </button>

          {hasil && (
            <div role="status" className="kartu">
              <div className="flex items-center gap-2">
                <LencanaStatus status={hasil.punch.status} />
                <span className="font-medium text-ink">{hasil.punch.jam} WIB</span>
              </div>
              {hasil.duplikat && <p className="mt-1 text-sm text-steel">Sudah tercatat sebelumnya.</p>}
              {hasil.punch.alasan_antrean.length > 0 && (
                <p className="mt-1 text-sm text-steel">Menunggu keputusan HR: {humanAlasan(hasil.punch.alasan_antrean)}.</p>
              )}
              {hasil.punch.status === 'VALID' && <p className="mt-1 text-sm text-ink">Absen tercatat.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
