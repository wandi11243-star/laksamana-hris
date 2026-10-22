import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle } from '@phosphor-icons/react';
import { pesanError } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { ApiError } from '../lib/api';
import { fotoSatuPose, kirimPendaftaran, POSE_DAFTAR, type FotoPose } from '../lib/daftar';
import { Kamera } from '../lib/wajah/Kamera';
import './DaftarWajah.css';

// Three guided photos (W2): straight, slightly left, slightly right. Each
// capture is embedded by the face service, which also reads its pose; a
// wrong direction asks for a retake instead of advancing.
export function DaftarWajah() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [setuju, setSetuju] = useState(false);
  const [poseKe, setPoseKe] = useState(0);
  const [foto, setFoto] = useState<FotoPose[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [selesai, setSelesai] = useState(false);
  const [kameraSiap, setKameraSiap] = useState(false);

  const pose = POSE_DAFTAR[poseKe] ?? POSE_DAFTAR[0];
  if (!pose) throw new Error('Daftar pose kosong.');

  const ambil = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const satu = await fotoSatuPose(videoRef.current, pose.pose);
      const baru = [...foto, satu];
      setFoto(baru);
      setPoseKe(baru.length);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengambil foto.');
    } finally {
      setSibuk(false);
    }
  };

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const tiga = foto as [FotoPose, FotoPose, FotoPose];
      await kirimPendaftaran(tiga, setuju);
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
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Daftar wajah</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium">3 foto tersimpan dan langsung aktif.</p>
          <p className="mt-1 text-steel">Daftar ulang hanya bisa lewat HR.</p>
        </Card>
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
          <div
            key={salahArah ? salah : pose.pose}
            className="panduan-pose flex items-center gap-4 rounded-2xl bg-yellow-light p-3 text-ink"
            data-pose={pose.pose}
            data-sibuk={sibuk}
          >
            <div aria-hidden="true" className="relative grid size-20 shrink-0 place-items-center">
              <svg viewBox="0 0 80 80" className="size-20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M17 73c3-13 13-17 23-17s20 4 23 17" strokeOpacity=".5" />
                <g className="panduan-kepala">
                  <ellipse cx="40" cy="30" rx="18" ry="24" />
                  <g className="panduan-muka">
                    <path d="M32 26h1m14 0h1M40 28v10h3M34 44q6 4 12 0" />
                  </g>
                </g>
              </svg>
              {pose.pose === 'kiri' && <ArrowLeft size={22} weight="bold" className="panduan-panah absolute -left-1 top-7 rounded-full bg-brand-yellow p-0.5" />}
              {pose.pose === 'kanan' && <ArrowRight size={22} weight="bold" className="panduan-panah absolute -right-1 top-7 rounded-full bg-brand-yellow p-0.5" />}
            </div>
            <div>
              <p className="text-xs text-steel">{pose.judul}</p>
              <p role="status" className={`mt-1 text-sm font-medium${salahArah ? ' text-coral-dark' : ''}`}>{pose.arahan}</p>
              <p className="mt-1 text-xs text-steel">{pose.pose === 'lurus' ? 'Pastikan wajah terlihat jelas.' : 'Ikuti arah gerakan seperti bercermin.'}</p>
            </div>
          </div>
          <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} />
          {!kameraSiap && <p role="status" className="text-sm text-steel">Menyiapkan kamera…</p>}
        </>
      )}
      <Checkbox isSelected={setuju} onChange={setSetuju} className="items-start rounded-2xl border border-hairline-soft bg-canvas p-3">
        <span>
          Saya setuju wajah saya disimpan untuk absen. Data hanya dibuka HR bila ada
          kecocokan ganda. Persetujuan ini tampil sekali.
        </span>
      </Checkbox>
      {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
      {!lengkap ? (
        <Button onClick={() => void ambil()} disabled={sibuk || !setuju || !kameraSiap}>
          {sibuk && <span aria-hidden className="spinner" />}
          {sibuk ? 'Memproses…' : `Ambil ${pose.judul.toLowerCase()}`}
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-sm text-steel">3 foto sudah diambil. Periksa persetujuan lalu daftarkan.</p>
          <Button onClick={() => void kirim()} disabled={sibuk || !setuju}>
            {sibuk && <span aria-hidden className="spinner" />}
            {sibuk ? 'Mengirim…' : 'Daftarkan wajah saya'}
          </Button>
        </div>
      )}
    </div>
  );
}
