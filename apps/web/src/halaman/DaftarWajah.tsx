import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CheckCircle } from '@phosphor-icons/react';
import { pesanError } from '@laksamana/api';
import { ApiError } from '../lib/api';
import { fotoSatuPose, kirimPendaftaran, POSE_DAFTAR, type FotoPose } from '../lib/daftar';
import { pemeriksaanCepat } from '../lib/data';
import { Kamera } from '../lib/wajah/Kamera';
import { GalatMuatModel } from '../lib/wajah/wajah';

// Three guided photos (W2): straight, slightly left, slightly right. Each
// capture checks its pose from the YuNet landmarks; a wrong direction asks
// for a retake instead of advancing.
export function DaftarWajah() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [setuju, setSetuju] = useState(false);
  const [poseKe, setPoseKe] = useState(0);
  const [foto, setFoto] = useState<FotoPose[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [selesai, setSelesai] = useState(false);
  const [kameraSiap, setKameraSiap] = useState(false);
  const [perluSiapkan, setPerluSiapkan] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let hidup = true;
    void pemeriksaanCepat().then((k) => {
      if (hidup && !k.siap) navigate('/siapkan', { replace: true });
    });
    return () => {
      hidup = false;
    };
  }, [navigate]);

  const pose = POSE_DAFTAR[poseKe] ?? POSE_DAFTAR[0];
  if (!pose) throw new Error('Daftar pose kosong.');

  const ambil = async () => {
    setSibuk(true);
    setSalah('');
    setPerluSiapkan(false);
    try {
      const satu = await fotoSatuPose(videoRef.current, pose.pose);
      const baru = [...foto, satu];
      setFoto(baru);
      setPoseKe(baru.length);
    } catch (e) {
      if (e instanceof GalatMuatModel) setPerluSiapkan(true);
      setSalah(e instanceof Error ? e.message : 'Gagal mengambil foto.');
    } finally {
      setSibuk(false);
    }
  };

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setPerluSiapkan(false);
    try {
      const tiga = foto as [FotoPose, FotoPose, FotoPose];
      await kirimPendaftaran(tiga, setuju);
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
          <p className="font-medium">3 foto tersimpan dan langsung aktif.</p>
          <p className="mt-1 text-steel">Daftar ulang hanya bisa lewat HR.</p>
        </div>
      </div>
    );
  }

  const lengkap = foto.length === 3;
  const salahArah = POSE_DAFTAR.some((p) => p.salahArah === salah);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Daftar wajah</h1>
      <ol aria-label="Kemajuan foto" className="flex gap-2">
        {POSE_DAFTAR.map((p, i) => {
          const selesai = i < foto.length;
          return (
            <li
              key={p.pose}
              aria-label={`${p.judul}${selesai ? ', sudah diambil' : ''}`}
              className="relative h-2 flex-1 rounded-full bg-hairline"
            >
              <span aria-hidden className="pose-bilah-isi" style={{ transform: selesai ? 'scaleX(1)' : 'scaleX(0)' }} />
              {selesai && (
                <span aria-hidden className="pose-centang">
                  <CheckCircle size={12} weight="fill" />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {!lengkap && (
        <>
          <p
            key={salahArah ? salah : pose.pose}
            role="status"
            className={`kartu-teal rounded-2xl p-3 text-sm font-medium text-ink${salahArah ? ' goyang-arah' : ' memuat-pudar'}`}
          >
            {pose.judul}: {pose.arahan}
          </p>
          <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} />
          {!kameraSiap && <p role="status" className="text-sm text-steel">Menyiapkan kamera…</p>}
        </>
      )}
      <label className="flex cursor-pointer gap-2 rounded-2xl border border-hairline-soft bg-canvas p-3 text-sm">
        <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} className="mt-1 h-5 w-5 accent-brand-yellow" />
        <span>
          Saya setuju wajah saya disimpan untuk absen. Data hanya dibuka HR bila ada
          kecocokan ganda. Persetujuan ini tampil sekali.
        </span>
      </label>
      {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
      {perluSiapkan && (
        <Link to="/siapkan" className="btn btn-sekunder w-full">
          Buka Siapkan aplikasi
        </Link>
      )}
      {!lengkap ? (
        <button
          type="button"
          onClick={() => void ambil()}
          disabled={sibuk || !setuju || !kameraSiap}
          className="btn btn-primer gap-2"
        >
          {sibuk && <span aria-hidden className="spinner" />}
          {sibuk ? 'Memproses…' : `Ambil ${pose.judul.toLowerCase()}`}
        </button>
      ) : (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-sm text-steel">3 foto sudah diambil. Periksa persetujuan lalu daftarkan.</p>
          <button type="button" onClick={() => void kirim()} disabled={sibuk || !setuju} className="btn btn-primer gap-2">
            {sibuk && <span aria-hidden className="spinner" />}
            {sibuk ? 'Mengirim…' : 'Daftarkan wajah saya'}
          </button>
        </div>
      )}
    </div>
  );
}
