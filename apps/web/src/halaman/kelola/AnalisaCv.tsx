import type { ReactNode } from 'react';
import { CaretDown, Sparkle } from '@phosphor-icons/react';
import type { AnalisaCv, CocokLowongan, KelompokCv, StatusKriteriaCv } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';

const KELOMPOK: Record<KelompokCv, { label: string; varian: 'sukses' | 'tunggu' | 'tolak' }> = {
  POTENSIAL: { label: 'Potensial', varian: 'sukses' },
  PERLU_DICEK: { label: 'Perlu dicek', varian: 'tunggu' },
  KURANG_COCOK: { label: 'Kurang cocok', varian: 'tolak' },
  TIDAK_SYARAT: { label: 'Tidak memenuhi syarat', varian: 'tolak' },
};

const STATUS: Record<StatusKriteriaCv, { label: string; varian: 'sukses' | 'tunggu' | 'tolak' | 'netral' }> = {
  TERPENUHI: { label: 'Terpenuhi', varian: 'sukses' },
  SEBAGIAN: { label: 'Sebagian', varian: 'tunggu' },
  TIDAK_TERLIHAT: { label: 'Tidak disebut', varian: 'netral' },
  BERTENTANGAN: { label: 'Tidak sesuai', varian: 'tolak' },
};

const waktuTampil = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });

/** Group and score from the AI reading; nothing when HR never asked for one. */
export function LencanaAnalisa({ analisa }: { analisa?: { kelompok: KelompokCv; skor: number } | null }) {
  if (!analisa) return null;
  const k = KELOMPOK[analisa.kelompok];
  return (
    <Badge variant={k.varian} title="Hasil Analisa CV oleh AI">
      <Sparkle aria-hidden size={14} />
      {k.label} · {analisa.skor}
    </Badge>
  );
}

function Daftar({ judul, isi }: { judul: string; isi: string[] }) {
  if (isi.length === 0) return null;
  return (
    <div>
      <h4 className="text-sm font-semibold text-ink">{judul}</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink">
        {isi.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

/** Every criterion of one vacancy with its verdict and the CV quote behind it. */
export function DaftarKriteria({ c }: { c: CocokLowongan }) {
  return (
    <ul aria-label={`Penilaian untuk ${c.posisi}`} className="divide-y divide-hairline">
      {c.kriteria.map((k) => (
        <li key={k.teks} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">
              {k.teks}
              {k.wajib && <span className="font-normal text-steel"> · syarat wajib</span>}
            </p>
            {k.kutipan && <p className="text-xs break-words text-steel">Di CV: “{k.kutipan}”</p>}
          </div>
          <Badge variant={STATUS[k.status].varian}>{STATUS[k.status].label}</Badge>
        </li>
      ))}
    </ul>
  );
}

function Lowongan({ c, buka, aksi }: { c: CocokLowongan; buka: boolean; aksi?: ReactNode }) {
  return (
    <details open={buka} className="group rounded-xl border border-hairline px-3 sm:px-4">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 py-2 text-sm font-semibold text-ink">
        {c.posisi}
        <LencanaAnalisa analisa={c} />
        {!c.buka && <Badge variant="netral">Lowongan tidak dibuka</Badge>}
        <CaretDown aria-hidden size={16} className="ml-auto text-steel group-open:rotate-180" />
      </summary>
      {c.usang && (
        <p className="mb-2 rounded-lg bg-surface-yellow p-3 text-sm text-ink">Kriteria lowongan ini berubah setelah dianalisa.</p>
      )}
      <DaftarKriteria c={c} />
      {aksi && <div className="border-t border-hairline py-3">{aksi}</div>}
    </details>
  );
}

/** The whole AI reading: what the CV says, then each vacancy with its reasons. `aksi` adds a control per vacancy. */
export function IsiAnalisa({ analisa, aksi }: { analisa: AnalisaCv; aksi?: (c: CocokLowongan) => ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      {analisa.usang && (
        <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">
          CV-nya sudah diganti setelah analisa ini. Analisa ulang supaya hasilnya sesuai.
        </p>
      )}
      {analisa.ringkasan && <p className="text-sm text-ink">{analisa.ringkasan}</p>}
      <div className="flex flex-col gap-2">
        {analisa.cocok.map((c, i) => (
          <Lowongan key={c.lowongan_id} c={c} buka={i === 0} aksi={aksi?.(c)} />
        ))}
      </div>
      <Daftar judul="Kekuatan" isi={analisa.kekuatan} />
      <Daftar judul="Perlu digali" isi={analisa.perlu_digali} />
      <Daftar judul="Saran pertanyaan wawancara" isi={analisa.pertanyaan} />
      <p className="text-xs text-steel">
        Dianalisa {waktuTampil.format(analisa.waktu)} oleh {analisa.oleh}. AI bisa salah, keputusan tetap di HR.
      </p>
    </div>
  );
}
