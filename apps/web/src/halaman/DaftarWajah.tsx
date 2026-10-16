import { useRef, useState } from 'react';
import { pesanError } from '@laksamana/api';
import { ApiError } from '../lib/api';
import { daftarWajah } from '../lib/daftar';
import { Kamera } from '../lib/wajah/Kamera';

export function DaftarWajah() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [setuju, setSetuju] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [selesai, setSelesai] = useState(false);
  const [kameraSiap, setKameraSiap] = useState(false);

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    try {
      await daftarWajah(videoRef.current, setuju);
      setSelesai(true);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mendaftar wajah.');
    } finally {
      setSibuk(false);
    }
  };

  if (selesai) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-bold">Daftar wajah</h1>
        <div role="status" className="rounded border border-garis bg-white p-4 text-sm">
          <p className="font-medium">Wajah terdaftar dan langsung aktif.</p>
          <p className="mt-1 text-bisik">Daftar ulang hanya bisa lewat HR.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Daftar wajah</h1>
      <Kamera videoRef={videoRef} aktif={!sibuk} onSiap={setKameraSiap} />
      {!kameraSiap && <p role="status" className="text-sm text-bisik">Menyiapkan kamera…</p>}
      <label className="flex cursor-pointer gap-2 rounded border border-garis bg-white p-3 text-sm">
        <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} className="mt-1 h-5 w-5 accent-[#8B6914]" />
        <span>
          Saya setuju wajah saya disimpan untuk absen. Data hanya dibuka HR bila ada
          kecocokan ganda. Persetujuan ini tampil sekali.
        </span>
      </label>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      <button
        type="button"
        onClick={() => void kirim()}
        disabled={sibuk || !setuju || !kameraSiap}
        className="min-h-11 rounded bg-emas px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {sibuk ? 'Memproses…' : 'Daftarkan wajah saya'}
      </button>
    </div>
  );
}
