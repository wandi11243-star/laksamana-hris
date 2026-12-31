import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkle } from '@phosphor-icons/react';
import type { CocokLowongan, LamaranDetail, StatusKriteriaCv } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { ApiError, klienAi, pesanError } from '../../lib/api';
import { DaftarKriteria, LencanaAnalisa } from './AnalisaCv';

const HITUNG: [StatusKriteriaCv, string][] = [
  ['TERPENUHI', 'terpenuhi'],
  ['SEBAGIAN', 'sebagian'],
  ['TIDAK_TERLIHAT', 'tidak disebut'],
  ['BERTENTANGAN', 'tidak sesuai'],
];

/** The AI verdict for the vacancy applied for, criterion by criterion. */
export function KecocokanAi({ c }: { c: CocokLowongan }) {
  const jumlah = HITUNG.map(([status, label]) => [c.kriteria.filter((k) => k.status === status).length, label] as const)
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}`);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-base font-bold text-ink">Kecocokan</h4>
        <LencanaAnalisa analisa={c} />
      </div>
      <p className="text-sm text-ink">
        Dari {c.kriteria.length} kriteria: {jumlah.join(', ')}.
      </p>
      {c.usang && <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">Kriteria lowongan ini berubah setelah dianalisa.</p>}
      <DaftarKriteria c={c} />
      <p className="text-xs text-steel">
        Nilai dihitung dari kriteria yang terpenuhi, sebagian dihitung setengah, dibagi semua kriteria. AI bisa salah, keputusan tetap di HR.
      </p>
    </div>
  );
}

/** Asks the AI to read this CV against the vacancy applied for; only on HR's press, with the candidate's consent. */
export function AnalisaLamaran({ data, ulang }: { data: LamaranDetail; ulang: boolean }) {
  const cache = useQueryClient();
  const [izin, setIzin] = useState(false);
  const [jalan, setJalan] = useState(false);
  const [salah, setSalah] = useState('');

  const mulai = async () => {
    setJalan(true);
    setSalah('');
    try {
      await klienAi.post(`/hris/lamaran/${data.id}/analisa`, { lowongan_ids: [data.lowongan_id], kandidat_setuju: true });
      await Promise.all(['lamaran', 'kelola-lamaran', 'analisa-cv'].map((k) => cache.invalidateQueries({ queryKey: [k] })));
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'CV belum bisa dianalisa. Coba lagi.');
    } finally {
      setJalan(false);
    }
  };

  return (
    <section aria-label="Analisa kecocokan dengan AI" className="flex flex-col gap-3 border-t border-hairline pt-4">
      <p className="text-sm text-ink">
        {ulang ? 'CV atau kriterianya sudah berubah. Analisa ulang supaya hasilnya sesuai.' : 'AI bisa menilai CV ini per kriteria lowongan, lengkap dengan kutipan dari CV.'}
      </p>
      {data.sumber === 'WEBSITE' && (
        <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">
          Kandidat ini melamar lewat website. Persetujuan di website belum menyebut AI, jadi tanyakan dulu ke orangnya.
        </p>
      )}
      <Checkbox className="items-start" isSelected={izin} isDisabled={jalan} onChange={setIzin}>
        <span>
          Kandidat setuju CV-nya dibaca AI
          <span className="block text-xs text-steel">Teks CV dikirim ke penyedia AI setelah penyaringan otomatis data pribadi.</span>
        </span>
      </Checkbox>
      <Button className="self-start" disabled={!izin} memproses={jalan} onClick={() => void mulai()}>
        <Sparkle aria-hidden size={18} />
        {ulang ? 'Analisa ulang dengan AI' : 'Analisa dengan AI'}
      </Button>
      {jalan && (
        <p role="status" className="text-sm text-steel">
          AI sedang membaca CV. Bisa sampai 2 menit.
        </p>
      )}
      {salah && (
        <p role="alert" className="text-sm text-coral-dark">
          {salah}
        </p>
      )}
    </section>
  );
}
