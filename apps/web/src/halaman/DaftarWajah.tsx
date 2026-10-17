import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { pesanError } from '@laksamana/api';
import { ApiError } from '../lib/api';
import { daftarWajah } from '../lib/daftar';
import { pemeriksaanCepat } from '../lib/data';
import { Kamera } from '../lib/wajah/Kamera';
import { GalatMuatModel } from '../lib/wajah/wajah';

export function DaftarWajah() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [setuju, setSetuju] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [selesai, setSelesai] = useState(false);
  const [kameraSiap, setKameraSiap] = useState(false);
  const [perluSiapkan, setPerluSiapkan] = useState(false);
  const navigate = useNavigate();

  // Face data must be on device before the camera opens (D11).
  useEffect(() => {
    let hidup = true;
    void pemeriksaanCepat().then((k) => {
      if (hidup && !k.siap) navigate('/siapkan', { replace: true });
    });
    return () => {
      hidup = false;
    };
  }, [navigate]);

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setPerluSiapkan(false);
    try {
      await daftarWajah(videoRef.current, setuju);
      setSelesai(true);
    } catch (e) {
      if (e instanceof GalatMuatModel) setPerluSiapkan(true);
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mendaftar wajah.');
    } finally {
      setSibuk(false);
    }
  };

  if (selesai) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Daftar wajah</h1>
        <div role="status" className="kartu text-sm">
          <p className="font-medium">Wajah terdaftar dan langsung aktif.</p>
          <p className="mt-1 text-steel">Daftar ulang hanya bisa lewat HR.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Daftar wajah</h1>
      <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} />
      {!kameraSiap && <p role="status" className="text-sm text-steel">Menyiapkan kamera…</p>}
      <label className="flex cursor-pointer gap-2 rounded-2xl border border-hairline-soft bg-canvas p-3 text-sm">
        <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} className="mt-1 h-5 w-5 accent-brand-yellow" />
        <span>
          Saya setuju wajah saya disimpan untuk absen. Data hanya dibuka HR bila ada
          kecocokan ganda. Persetujuan ini tampil sekali.
        </span>
      </label>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {perluSiapkan && (
        <Link to="/siapkan" className="btn btn-sekunder w-full">
          Buka Siapkan aplikasi
        </Link>
      )}
      <button
        type="button"
        onClick={() => void kirim()}
        disabled={sibuk || !setuju || !kameraSiap}
        className="btn btn-primer"
      >
        {sibuk ? 'Memproses…' : 'Daftarkan wajah saya'}
      </button>
    </div>
  );
}
