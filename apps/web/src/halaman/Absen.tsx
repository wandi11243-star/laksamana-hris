import { useRef, useState } from 'react';
import { humanAlasan, pesanError, type ArahKetukan, type PunchResult } from '@laksamana/api';
import { ApiError } from '../lib/api';
import { kirimAbsen } from '../lib/absen';
import { terkunciAbsen } from '../lib/lokasi';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { Kamera } from '../lib/wajah/Kamera';

export function Absen() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [arah, setArah] = useState<ArahKetukan>('MASUK');
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tahap, setTahap] = useState('');
  const [salah, setSalah] = useState('');
  const [hasil, setHasil] = useState<PunchResult | null>(null);
  const [kameraSiap, setKameraSiap] = useState(false);
  const terkunci = terkunciAbsen();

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
        <h1 className="text-xl font-bold">Absen</h1>
        <div role="status" className="rounded border border-garis bg-white p-4 text-sm">
          <p className="font-medium">Absen dikunci sampai aplikasi dipasang.</p>
          <p className="mt-1 text-bisik">iPhone wajib jalan dari Layar Utama: Bagikan lalu Tambah ke Layar Utama, lalu buka lagi dari ikonnya.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Absen</h1>
      <fieldset className="flex gap-2" aria-label="Arah absen">
        {(['MASUK', 'PULANG'] as const).map((a) => (
          <label
            key={a}
            className={`grid min-h-11 flex-1 cursor-pointer place-items-center rounded border text-sm font-semibold ${
              arah === a ? 'border-emas bg-emas text-white' : 'border-garis bg-white text-bisik'
            }`}
          >
            <input type="radio" name="arah" value={a} checked={arah === a} onChange={() => setArah(a)} className="sr-only" />
            {a === 'MASUK' ? 'Masuk' : 'Pulang'}
          </label>
        ))}
      </fieldset>

      {/* The stream must stay alive for the whole submit: capture happens
          after the (slow) GPS fix, so stopping on sibuk would kill the
          stream before jepret runs. Tracks stop on unmount (leaving). */}
      <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} />

      {!kameraSiap && <p role="status" className="text-sm text-bisik">Menyiapkan kamera…</p>}

      <label className="flex flex-col gap-1 text-sm font-medium">
        Catatan (bila di luar ketentuan)
        <textarea
          value={alasan}
          onChange={(e) => setAlasan(e.target.value)}
          rows={2}
          placeholder="Contoh: dinas luar"
          className="rounded border border-garis bg-white px-3 py-2 font-normal"
        />
      </label>

      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      {tahap !== '' && <p role="status" className="text-sm text-bisik">{tahap}</p>}

      <button
        type="button"
        onClick={() => void kirim()}
        disabled={sibuk || !kameraSiap}
        className="min-h-11 rounded bg-emas px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {sibuk ? 'Mengirim…' : `Kirim absen ${arah === 'MASUK' ? 'masuk' : 'pulang'}`}
      </button>

      {hasil && (
        <div role="status" className="rounded border border-garis bg-white p-4">
          <div className="flex items-center gap-2">
            <LencanaStatus status={hasil.punch.status} />
            <span className="font-bold">{hasil.punch.jam} WIB</span>
          </div>
          {hasil.duplikat && <p className="mt-1 text-sm text-bisik">Sudah tercatat sebelumnya.</p>}
          {hasil.punch.alasan_antrean.length > 0 && (
            <p className="mt-1 text-sm text-bisik">Menunggu keputusan HR: {humanAlasan(hasil.punch.alasan_antrean)}.</p>
          )}
          {hasil.punch.status === 'VALID' && <p className="mt-1 text-sm">Absen tercatat.</p>}
        </div>
      )}
    </div>
  );
}
