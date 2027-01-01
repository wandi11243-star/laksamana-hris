import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { BahanAnalisa, BarisAnalisaCv, MetaAnalisaCv } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { BarisHasil } from './HasilAnalisaCv';
import { bacaJawaban, contohJawaban } from './jawaban-bot';

interface Giliran {
  sisa: number | null;
  bahan: BahanAnalisa | null;
}

const pesan = (e: unknown, lain: string) => (e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : lain);

/**
 * One CV at a time for the recruitment bot, which only has a browser: the CV
 * text and criteria as plain text, one box for its answer, then the result.
 * `?lamaran=` reads one chosen application again.
 */
export function AnalisaBot() {
  const [params, setParams] = useSearchParams();
  const pilihan = params.get('lamaran') ?? '';
  // A new visit never starts from the CV an earlier visit had in the cache.
  const [kunjungan] = useState(() => String(Date.now()));
  const [urut, setUrut] = useState(0);
  const lewati = useRef(new Set<string>());
  const mulai = useRef(1);
  const [jawaban, setJawaban] = useState('');
  const [kirim, setKirim] = useState(false);
  const [salah, setSalah] = useState('');
  const [hasil, setHasil] = useState<BarisAnalisaCv | null>(null);
  const [pindah, setPindah] = useState('');

  const giliran = useQueryAman<Giliran>(
    ['analisa-bot', kunjungan, pilihan, String(urut)],
    async () => {
      const ambil = (id: string) => klien.get<BahanAnalisa>(`/hris/lamaran/${encodeURIComponent(id)}/analisa/bahan`);
      if (pilihan) return { sisa: null, bahan: await ambil(pilihan) };
      for (let halaman = mulai.current; ; halaman++) {
        const { data, meta } = await klien.halaman<BarisAnalisaCv[], MetaAnalisaCv>(`/hris/rekrutmen/analisa-cv?sumber=BELUM&urut=NILAI&halaman=${halaman}`);
        const b = data.find((x) => x.cv_terbaca && !lewati.current.has(x.lamaran_id));
        if (b) {
          // A finished CV leaves the list and shifts the next ones one page back.
          mulai.current = Math.max(1, halaman - 1);
          return { sisa: meta.total, bahan: await ambil(b.lamaran_id) };
        }
        if (halaman * meta.per_halaman >= meta.total) return { sisa: meta.total, bahan: null };
      }
    },
    // The CV must not change under the answer being typed.
    { staleTime: Infinity },
  );
  const bahan = giliran.data?.bahan ?? null;

  const muat = () => {
    setJawaban('');
    setSalah('');
    setHasil(null);
    setPindah('');
    setUrut((n) => n + 1);
  };
  const lanjut = () => {
    if (bahan) lewati.current.add(bahan.lamaran_id);
    muat();
    if (pilihan) setParams({}, { replace: true });
  };
  const kirimHasil = async () => {
    if (!bahan) return;
    setSalah('');
    setKirim(true);
    try {
      setHasil(await klien.post<BarisAnalisaCv>(`/hris/lamaran/${encodeURIComponent(bahan.lamaran_id)}/analisa/hasil`, bacaJawaban(jawaban, bahan)));
    } catch (e) {
      setSalah(pesan(e, 'Hasil belum bisa dikirim. Coba lagi.'));
    } finally {
      setKirim(false);
    }
  };

  const cocok = hasil?.tahap === 'PRASELEKSI' ? hasil.analisa?.cocok.find((c) => c.buka && c.kelompok === 'POTENSIAL') : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="judul-halaman text-ink">Analisa CV untuk bot</h1>
        <p className="mt-1 text-sm text-steel">
          {giliran.data?.sisa == null ? 'Satu CV per giliran.' : `Satu CV per giliran. Belum dianalisa: ${giliran.data.sisa} lamaran, termasuk yang CV-nya tidak terbaca.`}
        </p>
      </div>

      {giliran.isPending && <p role="status" className="text-sm text-steel">Mencari CV berikutnya…</p>}
      {giliran.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-coral-dark">
          {pesan(giliran.error, 'CV belum bisa dimuat.')}
          <Button variant="outline" size="sm" onClick={muat}>Coba lagi</Button>
          {pilihan && <Button variant="outline" size="sm" onClick={lanjut}>CV berikutnya</Button>}
        </div>
      )}
      {giliran.data && !bahan && <p role="status" className="text-sm text-ink">Selesai. Tidak ada lagi CV yang bisa dianalisa.</p>}
      {bahan?.lowongan.length === 0 && (
        <p role="alert" className="text-sm text-coral-dark">Belum ada lowongan yang punya kriteria. Berhenti dan laporkan ke HR.</p>
      )}

      {bahan && bahan.lowongan.length > 0 && !hasil && (
        <>
          <section aria-label="Isi CV" className={`${cardVariants()} min-w-0 p-4`}>
            <h2 className="text-base font-bold text-ink">Isi CV</h2>
            <p className="mt-2 text-sm break-words whitespace-pre-wrap text-ink">{bahan.teks_cv}</p>
          </section>
          <section aria-label="Kriteria lowongan" className={`${cardVariants()} flex min-w-0 flex-col gap-4 p-4`}>
            <h2 className="text-base font-bold text-ink">Kriteria lowongan</h2>
            {bahan.lowongan.map((l, i) => (
              <div key={l.lowongan_id} className="text-sm text-ink">
                <h3 className="font-semibold">Lowongan {i + 1}: {l.posisi}</h3>
                {l.tugas && <p className="mt-1 whitespace-pre-wrap text-steel">Tugasnya, tidak dinilai:{'\n'}{l.tugas}</p>}
                {l.kriteria.map((k) => (
                  <p key={k.no} className="mt-1">Kriteria {k.no}: {k.teks}{k.wajib && ' (syarat wajib)'}</p>
                ))}
              </div>
            ))}
          </section>
          <section aria-label="Jawaban" className={`${cardVariants()} flex min-w-0 flex-col gap-3 p-4`}>
            <h2 className="text-base font-bold text-ink">Jawaban</h2>
            <p className="text-sm text-steel">Pakai bentuk ini, lalu ganti isinya:</p>
            <pre className="max-w-full overflow-x-auto rounded-lg bg-surface p-3 text-xs text-ink">{contohJawaban(bahan)}</pre>
            <label className="grid gap-1 text-sm font-medium">
              Jawaban JSON
              <Textarea className="min-h-60 font-mono text-xs" value={jawaban} onChange={(e) => setJawaban(e.target.value)} />
            </label>
            {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
            <div className="flex flex-wrap gap-2">
              <Button memproses={kirim} disabled={!jawaban.trim()} onClick={() => void kirimHasil()}>Kirim hasil</Button>
              <Button variant="outline" disabled={kirim} onClick={muat}>Muat ulang bahan</Button>
              <Button variant="outline" disabled={kirim} onClick={lanjut}>Lewati CV ini</Button>
            </div>
          </section>
        </>
      )}

      {hasil && (
        <section aria-label="Hasil tersimpan" className={`${cardVariants()} flex min-w-0 flex-col gap-3 p-4`}>
          <h2 className="text-base font-bold text-ink">Hasil tersimpan</h2>
          <ul>
            <BarisHasil hasil={hasil} sesudahPindah={setPindah} />
          </ul>
          <p role="status" className="text-sm text-ink">
            {pindah || (cocok ? `Potensial untuk ${cocok.posisi} dan belum masuk Pipeline. Tekan Detail, lalu Masukkan ke ${cocok.posisi}.` : 'Tidak perlu dipindahkan.')}
          </p>
          <Button className="self-start" onClick={lanjut}>CV berikutnya</Button>
        </section>
      )}
    </div>
  );
}
