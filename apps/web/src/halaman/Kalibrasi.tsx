import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StatusAsync } from '../komponen/StatusAsync';
import { klien, sesiMati } from '../lib/api';
import { cosineDistance, deteksiWajah, DETEKSI_LEBAR, embedDariPiksel, muatModel } from '../lib/wajah/wajah';
import { resizeBilinear } from '../lib/wajah/piksel';
import { YUNET_CONF_THRESHOLD, YUNET_INPUT } from '../lib/wajah/yunet';
import { jepret, Kamera } from '../lib/wajah/Kamera';

// Dev-only calibration for sface-2021dec-int8 (HR only, never production):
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

  const today = useQuery({
    queryKey: ['today'],
    queryFn: () => klien.get<{ lingkup: string }>('/hris/me/today'),
    retry: false,
  });
  useQuery({
    queryKey: ['model-wajah'],
    queryFn: () => muatModel().then(() => setModelSiap(true)),
    staleTime: Infinity,
    retry: false,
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
        <h1 className="text-xl font-bold">Kalibrasi wajah</h1>
        <p className="text-sm text-bisik">Halaman ini hanya untuk HR.</p>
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
      const { piksel } = await jepret(video);
      const t0 = performance.now();
      const v = await embedDariPiksel(piksel);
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
      'Model: sface-2021dec-int8, metrik: cosine (jarak = 1 - similarity)',
      `Orang: ${orang}, sampel: ${sampel.length}`,
      `Waktu/jepretan: min ${Math.min(...ms)} ms, maks ${Math.max(...ms)} ms, rerata ${Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)} ms`,
    ];
    if (orang < 5) baris.push('Catatan: ambang lebih bisa dipercaya dengan 5-10 orang.');
    if (intra.length > 0 && inter.length > 0) {
      const p99 = persentil(intra, 99);
      const p1 = persentil(inter, 1);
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
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sampel-kalibrasi.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4">
      <div>
        <h1 className="text-xl font-bold">Kalibrasi wajah (dev)</h1>
        <p className="text-sm text-bisik">sface-2021dec-int8. Ambil 2+ foto per orang, 5-10 orang, di HP sungguhan.</p>
      </div>
      {!modelSiap && <p role="status" className="text-sm text-bisik">Memuat model wajah…</p>}
      <Kamera aktif={!sibuk} videoRef={videoRef} onSiap={setKameraSiap} />
      {!kameraSiap && <p role="status" className="text-sm text-bisik">Menyiapkan kamera…</p>}
      <label className="flex flex-col gap-1 text-sm font-medium">
        Nama orang
        <input value={nama} onChange={(e) => setNama(e.target.value)} className="min-h-11 rounded border border-garis bg-white px-3 font-normal" />
      </label>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      <button type="button" onClick={() => void ambil()} disabled={sibuk || !modelSiap || !kameraSiap} className="min-h-11 rounded bg-emas px-4 py-2 font-medium text-white disabled:opacity-60">
        {sibuk ? 'Memproses…' : 'Ambil foto'}
      </button>
      <button type="button" onClick={() => void ujiDeteksi()} disabled={sibuk || !modelSiap || !kameraSiap} className="min-h-11 rounded border border-garis px-4 py-2 text-sm font-medium text-emas disabled:opacity-60">
        {sibuk ? 'Memproses…' : 'Uji deteksi'}
      </button>
      {uji !== '' && <p role="status" className="rounded border border-garis bg-white p-3 text-sm">{uji}</p>}
      <p className="text-sm text-bisik">
        {Object.entries(perOrang).map(([o, n]) => `${o}: ${n}`).join(', ') || 'Belum ada sampel.'}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={hitung} disabled={sampel.length < 2} className="min-h-11 flex-1 rounded border border-garis px-4 py-2 text-sm font-medium text-emas disabled:opacity-60">
          Hitung ambang
        </button>
        <button type="button" onClick={unduh} disabled={sampel.length === 0} className="min-h-11 flex-1 rounded border border-garis px-4 py-2 text-sm font-medium text-emas disabled:opacity-60">
          Unduh JSON
        </button>
      </div>
      {hasil !== '' && <pre className="whitespace-pre-wrap rounded border border-garis bg-white p-3 text-sm">{hasil}</pre>}
    </div>
  );
}
