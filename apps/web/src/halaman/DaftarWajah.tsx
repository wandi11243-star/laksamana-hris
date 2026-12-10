import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle } from '@phosphor-icons/react';
import { pesanError } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { TautanLayar } from '../komponen/TautanLayar';
import { navigasiPandangan } from '../lib/gerak';
import { adalahDw } from '../lib/akun-dw';
import { ApiError } from '../lib/api';
import { fotoSatuPose, kirimPendaftaran, POSE_DAFTAR, type FotoPose } from '../lib/daftar';
import { KUNCI_TODAY, useToday } from '../lib/today';
import { Kamera } from '../lib/wajah/Kamera';
import './DaftarWajah.css';

// Three guided photos (W2): straight, slightly left, slightly right. Each
// capture is embedded by the face service, which also reads its pose; a
// wrong direction asks for a retake instead of advancing.
export function DaftarWajah() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const today = useToday();
  const dw = adalahDw(today.data);
  const klienQuery = useQueryClient();
  const [setuju, setSetuju] = useState(false);
  const [poseKe, setPoseKe] = useState(0);
  const [foto, setFoto] = useState<FotoPose[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [selesai, setSelesai] = useState(false);
  const [kameraSiap, setKameraSiap] = useState(false);
  const navigasi = useNavigate();
  // After enrolling, go straight back to the schedule (DW) or home (crew).
  const tujuanSelesai = dw ? '/jadwal-saya' : '/';
  useEffect(() => {
    if (selesai) navigasiPandangan(navigasi, tujuanSelesai, 'kiri');
  }, [selesai, navigasi, tujuanSelesai]);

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
      // Beranda and Absen read wajahTerdaftar from today: refresh it now.
      await klienQuery.invalidateQueries({ queryKey: KUNCI_TODAY });
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mendaftar wajah.');
      if (e instanceof ApiError && e.code === 'already_enrolled') {
        // Already active (e.g. a second tap): nothing to retake, just go on.
        await klienQuery.invalidateQueries({ queryKey: KUNCI_TODAY });
        setSelesai(true);
      } else if (!(e instanceof ApiError && (e.status === 0 || e.status >= 500))) {
        // The server refused these photos (expired proof, face rejected…):
        // back to the camera for a fresh set. A network failure keeps them
        // so "Daftarkan" can simply be pressed again.
        setFoto([]);
        setPoseKe(0);
      }
    } finally {
      setSibuk(false);
    }
  };

  // The bottom nav is hidden on this full-screen camera page, so it needs
  // its own way back.
  const kembali = (
    <Button asChild variant="ghost" className="-ml-2 self-start">
      <TautanLayar ke={dw ? '/absen' : '/'} arah="kiri">
        <ArrowLeft size={18} aria-hidden />
        {dw ? 'Kembali ke absen' : 'Kembali ke beranda'}
      </TautanLayar>
    </Button>
  );

  if (selesai || today.data?.wajahTerdaftar) {
    return (
      <div className="flex flex-1 flex-col gap-2 bg-surface px-4 pt-[calc(8px+env(safe-area-inset-top))]">
        {kembali}
        <h1 className="judul-halaman text-ink">Daftar wajah</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium">Wajah sudah terdaftar dan aktif. Kamu sudah bisa absen.</p>
          <p className="mt-1 text-steel">Daftar ulang hanya bisa lewat HR.</p>
        </Card>
      </div>
    );
  }

  const lengkap = foto.length === 3;
  const salahArah = POSE_DAFTAR.some((p) => p.salahArah === salah);

  return (
    <div className="daftar-layar">
      <div className="shrink-0 bg-canvas px-4 pb-3 pt-[calc(8px+env(safe-area-inset-top))]">
        {kembali}
        <h1 className="judul-halaman text-ink">Daftar wajah</h1>
        <ol aria-label="Kemajuan foto" className="mt-2 flex gap-2">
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
      </div>
      {!lengkap ? (
        <div className="daftar-foto">
          <div className="daftar-pratinjau">
            <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} className="absolute inset-0 rounded-none" kelasVideo="h-full aspect-auto" />
            <div aria-hidden className="tengah-pose pointer-events-none absolute inset-0 grid place-items-center" data-pose={pose.pose} data-sibuk={sibuk}>
              <div className="tengah-bingkai">
                <svg viewBox="0 0 160 200" className="tengah-kepala-svg" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                  <path d="M30 196c6-30 28-40 50-40s44 10 50 40" strokeOpacity=".6" />
                  <g className="tengah-kepala">
                    <ellipse cx="80" cy="82" rx="40" ry="54" />
                    <g className="tengah-muka">
                      <path d="M64 74h2m28 0h2M80 78v18h6M66 108q14 9 28 0" />
                    </g>
                  </g>
                </svg>
                {pose.pose === 'kiri' && <ArrowLeft size={34} weight="bold" className="tengah-panah tengah-panah-kiri" />}
                {pose.pose === 'kanan' && <ArrowRight size={34} weight="bold" className="tengah-panah tengah-panah-kanan" />}
              </div>
            </div>
            <div
              key={salahArah ? salah : pose.pose}
              className="panduan-pose absolute inset-x-3 top-3 flex items-center gap-3 rounded-2xl bg-yellow-light p-2.5 text-ink shadow"
              data-pose={pose.pose}
              data-sibuk={sibuk}
            >
              <div aria-hidden="true" className="relative grid size-12 shrink-0 place-items-center">
                <svg viewBox="0 0 80 80" className="size-12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M17 73c3-13 13-17 23-17s20 4 23 17" strokeOpacity=".5" />
                  <g className="panduan-kepala">
                    <ellipse cx="40" cy="30" rx="18" ry="24" />
                    <g className="panduan-muka">
                      <path d="M32 26h1m14 0h1M40 28v10h3M34 44q6 4 12 0" />
                    </g>
                  </g>
                </svg>
                {pose.pose === 'kiri' && <ArrowLeft size={18} weight="bold" className="panduan-panah absolute -left-1 top-3 rounded-full bg-gold-bright p-0.5" />}
                {pose.pose === 'kanan' && <ArrowRight size={18} weight="bold" className="panduan-panah absolute -right-1 top-3 rounded-full bg-gold-bright p-0.5" />}
              </div>
              <div className="min-w-0">
                <p className="text-xs text-steel">{pose.judul}</p>
                <p role="status" className={`mt-0.5 text-sm font-medium${salahArah ? ' text-coral-dark' : ''}`}>{pose.arahan}</p>
                <p className="mt-0.5 text-xs text-steel">{pose.pose === 'lurus' ? 'Pastikan wajah terlihat jelas.' : 'Ikuti arah gerakan seperti bercermin.'}</p>
              </div>
            </div>
          </div>
          <div className="daftar-tindakan">
            {!kameraSiap ? (
              <p role="status" className="text-center text-xs text-steel">Menyiapkan kamera…</p>
            ) : (
              <p className="text-center text-xs text-steel">Posisikan wajah di dalam kamera.</p>
            )}
            <Checkbox isSelected={setuju} onChange={setSetuju} className="items-start rounded-panel border border-hairline-soft bg-canvas shadow-panel p-3">
              <span>
                Saya setuju wajah saya disimpan untuk absen. Data hanya dibuka HR bila ada
                kecocokan ganda. Persetujuan ini tampil sekali.
              </span>
            </Checkbox>
            {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
            <Button onClick={() => void ambil()} disabled={sibuk || !setuju || !kameraSiap} className="w-full">
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Memproses…' : `Ambil ${pose.judul.toLowerCase()}`}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 px-4 pt-3">
          <Checkbox isSelected={setuju} onChange={setSetuju} className="items-start rounded-panel border border-hairline-soft bg-canvas shadow-panel p-3">
            <span>
              Saya setuju wajah saya disimpan untuk absen. Data hanya dibuka HR bila ada
              kecocokan ganda. Persetujuan ini tampil sekali.
            </span>
          </Checkbox>
          {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
          <div className="flex flex-col gap-2">
            <p role="status" className="text-sm text-steel">3 foto sudah diambil. Periksa persetujuan lalu daftarkan.</p>
            <Button onClick={() => void kirim()} disabled={sibuk || !setuju} className="w-full">
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Mengirim…' : 'Daftarkan wajah saya'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
