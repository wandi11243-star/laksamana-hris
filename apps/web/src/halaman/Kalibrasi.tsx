import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { pesanError, type KalibrasiResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { StatusAsync } from '../komponen/StatusAsync';
import { ApiError, klien, sesiMati } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import { cosineDistance, deteksiWajah, DETEKSI_LEBAR, muatModel } from '../lib/wajah/wajah';
import { FACE_MODEL, resizeBilinear, YUNET_CONF_THRESHOLD, YUNET_INPUT } from '@laksamana/wajah';
import { jepret, Kamera } from '../lib/wajah/Kamera';
import { depDaftarAsli } from '../lib/daftar';
import { mintaSidik } from '../lib/sidik';

// Dev-only calibration for the face service model (HR only, never production):
// capture 2+ photos per person on a real phone, compute same-person vs
// different-person cosine distances, propose `wajahAmbang` as the midpoint
// of p99-intra and p1-inter with FAR/FRR. The final value is stored
// server-side in hris_pengaturan (PUT /hris/settings {data:{wajahAmbang}}).
interface Sampel {
  orang: string;
  v: number[];
  ms: number;
}

function persentil(xs: number[], p: number): number {
  if (xs.length === 0) return Number.NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * s.length)))] ?? Number.NaN;
}

export function Kalibrasi() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [nama, setNama] = useState('');
  const [sampel, setSampel] = useState<Sampel[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [hasil, setHasil] = useState('');
  const [uji, setUji] = useState('');
  const [modelSiap, setModelSiap] = useState(false);
  const [kameraSiap, setKameraSiap] = useState(false);
  const [p1Perangkat, setP1Perangkat] = useState<number | null>(null);

  const today = useToday();
  useQuery({
    queryKey: ['model-wajah'],
    queryFn: () => muatModel().then(() => setModelSiap(true)),
    staleTime: Infinity,
    retry: false,
  });
  // Server check-score percentiles (W6): same-person audit over 90 days.
  // HR only; a 404 means an old server, and the panel hides itself.
  const kal = useQueryAman(['kalibrasi-server'], () => klien.get<KalibrasiResponse>('/hris/faces/kalibrasi'), {
    enabled: today.data?.lingkup === 'semua',
  });

  if (today.isPending) {
    return <StatusAsync status="memuat" kosong={false} salah="" cobaLagi={() => today.refetch()} offline={!navigator.onLine}>{() => null}</StatusAsync>;
  }
  if (today.isError) {
    const mati = sesiMati(today.error);
    return (
      <StatusAsync
        status="gagal"
        kosong={false}
        salah={mati ? 'Sesi berakhir. Masuk lagi.' : 'Tidak bisa memuat data hari ini. Periksa koneksi.'}
        cobaLagi={() => today.refetch()}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
  }
  if (today.data.lingkup !== 'semua') {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="judul-halaman text-ink">Kalibrasi wajah</h1>
        <p className="text-base text-steel">Halaman ini hanya untuk HR.</p>
      </div>
    );
  }

  const perOrang: Record<string, number> = {};
  for (const s of sampel) perOrang[s.orang] = (perOrang[s.orang] ?? 0) + 1;

  const ambil = async () => {
    const orang = nama.trim();
    if (orang === '') {
      setSalah('Isi nama orang dulu.');
      return;
    }
    const video = videoRef.current;
    if (!video || !modelSiap) return;
    setSibuk(true);
    setSalah('');
    try {
      // Same path as the crew: JPEG to the face service, descriptor back.
      const { base64 } = await depDaftarAsli.foto(video);
      const t0 = performance.now();
      const { descriptor: v } = await mintaSidik(base64, FACE_MODEL);
      setSampel((s) => [...s, { orang, v, ms: Math.round(performance.now() - t0) }]);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengambil wajah.');
    } finally {
      setSibuk(false);
    }
  };

  const hitung = () => {
    const intra: number[] = [];
    const inter: number[] = [];
    for (let i = 0; i < sampel.length; i++) {
      for (let j = i + 1; j < sampel.length; j++) {
        const a = sampel[i];
        const b = sampel[j];
        if (!a || !b) continue;
        const d = cosineDistance(a.v, b.v);
        (a.orang === b.orang ? intra : inter).push(d);
      }
    }
    const orang = new Set(sampel.map((s) => s.orang)).size;
    const ms = sampel.map((s) => s.ms);
    const baris = [
      `Model: ${FACE_MODEL}, metrik: cosine (jarak = 1 - similarity)`,
      `Orang: ${orang}, sampel: ${sampel.length}`,
      `Waktu/jepretan: min ${Math.min(...ms)} ms, maks ${Math.max(...ms)} ms, rerata ${Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)} ms`,
    ];
    if (orang < 5) baris.push('Catatan: ambang lebih bisa dipercaya dengan 5-10 orang.');
    if (intra.length > 0 && inter.length > 0) {
      const p99 = persentil(intra, 99);
      const p1 = persentil(inter, 1);
      setP1Perangkat(p1);
      const ambang = (p99 + p1) / 2;
      const far = inter.filter((d) => d <= ambang).length / inter.length;
      const frr = intra.filter((d) => d > ambang).length / intra.length;
      baris.push(`Intra p99: ${p99.toFixed(4)}, inter p1: ${p1.toFixed(4)}`);
      baris.push(`Usulan ambang: ${ambang.toFixed(4)} (titik tengah p99-intra dan p1-inter)`);
      baris.push(`Pada ambang itu: FAR ${(far * 100).toFixed(2)}%, FRR ${(frr * 100).toFixed(2)}%`);
      if (p99 >= p1) baris.push('Catatan: sampel intra dan inter bertumpuk.');
    } else {
      baris.push('Butuh sampel orang yang sama dan yang berbeda.');
    }
    setHasil(baris.join('\n'));
  };

  // Detection-only probe for calibrating the YuNet threshold: same
  // downscale path as enrolment, but reports face count + raw scores
  // instead of embedding. Faces below YUNET_CONF_THRESHOLD are dropped.
  const ujiDeteksi = async () => {
    const video = videoRef.current;
    if (!video || !modelSiap) return;
    setSibuk(true);
    setUji('');
    try {
      const { piksel } = await jepret(video);
      const lebar = Math.min(DETEKSI_LEBAR, piksel.width);
      const kecil = resizeBilinear(piksel, lebar, Math.max(1, Math.round((piksel.height * lebar) / piksel.width)));
      const kecil320 = resizeBilinear(kecil, YUNET_INPUT, YUNET_INPUT);
      const daftar = await deteksiWajah(kecil320);
      const skor = daftar.map((w) => w.score.toFixed(3)).join(', ');
      setUji(`Wajah: ${daftar.length}${skor === '' ? '' : ` (skor: ${skor})`}. Ambang deteksi: ${YUNET_CONF_THRESHOLD}.`);
    } catch (e) {
      setUji(e instanceof Error ? e.message : 'Gagal uji deteksi.');
    } finally {
      setSibuk(false);
    }
  };

  const unduh = () => {    const blob = new Blob([JSON.stringify(sampel)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sampel-kalibrasi.json';
    // Jangkar menempel + revoke ditunda: Firefox/Safari mengabaikan klik
    // jangkar lepas dan revoke sinkron (lihat unduhTerlindungi).
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4">
      <div>
        <h1 className="judul-halaman text-ink">Kalibrasi wajah (dev)</h1>
        <p className="text-base text-steel">{FACE_MODEL}. Ambil 2+ foto per orang, 5-10 orang, di HP sungguhan.</p>
      </div>
      {!modelSiap && <p role="status" className="text-sm text-steel">Memuat model wajah…</p>}
      <Kamera aktif videoRef={videoRef} onSiap={setKameraSiap} />
      {!kameraSiap && <p role="status" className="text-sm text-steel">Menyiapkan kamera…</p>}
      <Label>
        Nama orang
        <Input value={nama} onChange={(e) => setNama(e.target.value)} />
      </Label>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      <Button onClick={() => void ambil()} disabled={sibuk || !modelSiap || !kameraSiap}>
        {sibuk ? 'Memproses…' : 'Ambil foto'}
      </Button>
      <Button variant="outline" onClick={() => void ujiDeteksi()} disabled={sibuk || !modelSiap || !kameraSiap}>
        {sibuk ? 'Memproses…' : 'Uji deteksi'}
      </Button>
      {uji !== '' && <p role="status" className="rounded-panel border border-hairline-soft bg-canvas shadow-panel p-3 text-sm">{uji}</p>}
      <p className="text-sm text-steel">
        {Object.entries(perOrang).map(([o, n]) => `${o}: ${n}`).join(', ') || 'Belum ada sampel.'}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={hitung} disabled={sampel.length < 2} className="flex-1">
          Hitung ambang
        </Button>
        <Button variant="outline" onClick={unduh} disabled={sampel.length === 0} className="flex-1">
          Unduh JSON
        </Button>
      </div>
      {hasil !== '' && <pre className="whitespace-pre-wrap rounded-panel border border-hairline-soft bg-canvas shadow-panel p-3 text-sm">{hasil}</pre>}
      {kal.data && (
        <section aria-label="Persentil cek wajah server" className="rounded-panel border border-hairline-soft bg-canvas shadow-panel p-3">
          <h2 className="text-sm font-semibold text-ink">Persentil cek wajah server (90 hari)</h2>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {Object.entries(kal.data).map(([model, p]) => {
              const usulan = p1Perangkat === null ? null : (p.p99 + p1Perangkat) / 2;
              return (
                <li key={model} className="border-t border-hairline-soft pt-2 first:border-t-0 first:pt-0">
                  <p className="font-medium text-ink">{model} · n={p.n}</p>
                  <p className="text-steel">p50 {p.p50} · p90 {p.p90} · p95 {p.p95} · p99 {p.p99}</p>
                  {usulan !== null && (
                    <p className="mt-1 font-medium text-ink">
                      Ambang usulan: {usulan.toFixed(4)} (titik tengah p99 audit orang-sama dan p1 beda-orang perangkat)
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {p1Perangkat === null && (
            <p className="mt-2 text-sm text-steel">Ambil sampel beda-orang di perangkat lalu hitung untuk melihat ambang usulan.</p>
          )}
        </section>
      )}
      {kal.isError && !(kal.error instanceof ApiError && kal.error.status === 404) && (
        <p role="alert" className="text-sm font-medium text-coral-dark">
          {pesanError((kal.error as { code?: string }).code ?? '', 'Persentil server gagal dimuat.')}
        </p>
      )}
    </div>
  );
}
