import { Warning, XCircle } from '@phosphor-icons/react';
import type { KelompokCalon, SaringCepat, TandaPelamar } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { cn } from '@/lib/utils';

const STATUS = {
  TERPENUHI: { label: 'Terpenuhi', varian: 'sukses' },
  TIDAK: { label: 'Tidak memenuhi', varian: 'tolak' },
  BELUM_JELAS: { label: 'Belum jelas', varian: 'netral' },
} as const;

const angka = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

const WARNA = {
  sukses: { teks: 'text-moss-dark', kotak: 'bg-teal-light text-moss-dark', batang: 'bg-brand-teal' },
  tunggu: { teks: 'text-yellow-dark', kotak: 'bg-gold-soft text-yellow-dark', batang: 'bg-gold-bright' },
  tolak: { teks: 'text-coral-dark', kotak: 'bg-coral-light text-coral-dark', batang: 'bg-brand-coral' },
  netral: { teks: 'text-slate', kotak: 'bg-surface text-slate', batang: 'bg-hairline-strong' },
} as const;

/** The points as a share of the maximum. Deductions can push points below zero; the share stops at 0. */
const persenSaring = (s: SaringCepat) => Math.max(0, Math.round((s.skor / s.maks) * 100));

/** Colour only helps the eye along the list: no decision hangs on these bands. */
function warnaNilai(s: SaringCepat): keyof typeof WARNA {
  if (!s.cukup) return 'netral';
  const persen = persenSaring(s);
  if (persen >= 70) return 'sukses';
  return persen >= 40 ? 'tunggu' : 'tolak';
}

/** The share with a bar, so a column of them can be compared at a glance. */
export function NilaiSaring({ saring }: { saring: SaringCepat }) {
  const w = WARNA[warnaNilai(saring)];
  return (
    <div title="Saring cepat dari formulir atau teks CV, tanpa AI" className="w-16 lg:w-20">
      <p className={cn('text-lg leading-6 font-bold tabular-nums', w.teks)}>{saring.cukup ? `${persenSaring(saring)}%` : '?'}</p>
      <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-hairline">
        <span className={cn('block h-full rounded-full', w.batang)} style={{ width: `${saring.cukup ? persenSaring(saring) : 0}%` }} />
      </span>
    </div>
  );
}

/** For a heading: the share, or why there is none. */
export const teksNilaiSaring = (s: SaringCepat) => (s.cukup ? `${persenSaring(s)}%` : 'data belum cukup');

const KELOMPOK: Record<KelompokCalon, { label: string; varian: 'sukses' | 'info' | 'tunggu' | 'tolak' }> = {
  COCOK: { label: 'Cocok', varian: 'sukses' },
  POTENSIAL: { label: 'Potensial', varian: 'info' },
  BELUM_PASTI: { label: 'Belum pasti', varian: 'tunggu' },
  BELUM_COCOK: { label: 'Belum cocok', varian: 'tolak' },
};

export function LencanaKelompok({ kelompok }: { kelompok?: KelompokCalon }) {
  if (!kelompok) return null;
  return <Badge variant={KELOMPOK[kelompok].varian}>{KELOMPOK[kelompok].label}</Badge>;
}

/** Stands where a score would mislead: nobody has read this CV yet. */
export function LencanaBelumDianalisa() {
  return <Badge variant="netral">Belum dianalisa</Badge>;
}

/** Unmet requirements and warnings, each with its reason. Labels only: HR decides. */
export function CatatanPelamar({ saring, tanda = [] }: { saring?: SaringCepat | null; tanda?: TandaPelamar[] }) {
  const gagal = saring?.syarat.filter((s) => s.status === 'TIDAK') ?? [];
  if (gagal.length === 0 && tanda.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 text-sm text-ink">
      {gagal.length > 0 && (
        <div className="rounded-lg bg-coral-light px-4 py-3">
          <p className="flex items-center gap-2 font-semibold text-coral-dark">
            <XCircle aria-hidden size={18} weight="fill" />
            Tidak memenuhi syarat
          </p>
          <ul className="mt-1 list-disc pl-5">
            {gagal.map((s) => <li key={s.syarat} className="break-words">{s.syarat}. {s.alasan}</li>)}
          </ul>
        </div>
      )}
      {tanda.length > 0 && (
        <div className="rounded-lg bg-gold-soft px-4 py-3">
          <p className="flex items-center gap-2 font-semibold text-yellow-dark">
            <Warning aria-hidden size={18} weight="fill" />
            Perlu dicek
          </p>
          <ul className="mt-1 list-disc pl-5">
            {tanda.map((t) => <li key={t.kode} className="break-words">{t.alasan}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

const warnaBagian = (nilai: number, maks: number): keyof typeof WARNA =>
  nilai < 0 ? 'tolak' : nilai === 0 ? 'netral' : nilai >= maks ? 'sukses' : 'tunggu';

/** Every part of the quick score with its reason. */
export function RincianSaring({ saring }: { saring: SaringCepat }) {
  return (
    <div className="flex flex-col gap-4 rounded-lg bg-surface-soft p-4 text-sm">
      <ul aria-label={`Rincian nilai untuk ${saring.posisi}`} className="flex flex-col gap-4">
        {saring.rincian.map((r) => {
          const w = WARNA[warnaBagian(r.nilai, r.maks)];
          return (
            <li key={r.bagian} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{r.bagian}</p>
                <p className="break-words text-steel">{r.alasan}</p>
              </div>
              <span aria-hidden className="order-last col-span-2 h-2 overflow-hidden rounded-full bg-hairline sm:order-none sm:col-span-1">
                <span className={cn('block h-full rounded-full', w.batang)} style={{ width: `${r.maks > 0 ? Math.max(0, Math.min(100, (r.nilai / r.maks) * 100)) : 100}%` }} />
              </span>
              <span className={cn('min-w-14 rounded-md px-2 py-1 text-center font-semibold tabular-nums', w.kotak)}>
                {r.maks > 0 ? `${r.nilai}/${r.maks}` : angka(r.nilai)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="flex justify-between gap-4 border-t border-hairline pt-4 font-semibold text-ink">
        Total poin
        <span className="tabular-nums">
          {String(saring.skor).replace('-', '−')} dari {saring.maks}{saring.cukup && ` = ${persenSaring(saring)}%`}
        </span>
      </p>
      {saring.syarat.length > 0 && (
        <ul aria-label="Syarat lowongan" className="flex flex-col gap-3 border-t border-hairline pt-4">
          {saring.syarat.map((s) => (
            <li key={s.syarat} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{s.syarat}</p>
                <p className="break-words text-steel">{s.alasan}</p>
              </div>
              <Badge variant={STATUS[s.status].varian}>{STATUS[s.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
