import { Warning } from '@phosphor-icons/react';
import type { SaringCepat, TandaPelamar } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';

const TANDA: Record<TandaPelamar['kode'], string> = {
  DOMISILI: 'Domisili belum jelas',
  LAMARAN_LAMA: 'Lamaran lama',
  TIDAK_HADIR: 'Pernah tidak hadir',
  PERNAH_DIUNDANG: 'Pernah diundang',
  HP_DOBEL: 'Nomor HP dobel',
  KARYAWAN: 'Sudah jadi karyawan',
};

const STATUS = {
  TERPENUHI: { label: 'Terpenuhi', varian: 'sukses' },
  TIDAK: { label: 'Tidak memenuhi', varian: 'tolak' },
  BELUM_JELAS: { label: 'Belum jelas', varian: 'netral' },
} as const;

const angka = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export function LencanaSaring({ saring }: { saring?: SaringCepat | null }) {
  if (!saring) return null;
  return (
    <Badge variant="netral" title="Saring cepat dari formulir atau teks CV, tanpa AI">
      {saring.cukup ? `Nilai ${saring.skor}/${saring.maks}` : 'Data belum cukup'}
    </Badge>
  );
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
        <div className="flex flex-col items-start gap-1">
          <Badge variant="tolak">Tidak memenuhi syarat</Badge>
          <ul className="list-disc pl-5">
            {gagal.map((s) => <li key={s.syarat} className="break-words">{s.syarat}. {s.alasan}</li>)}
          </ul>
        </div>
      )}
      {tanda.length > 0 && (
        <div className="flex flex-col items-start gap-1">
          <Badge variant="tunggu">
            <Warning aria-hidden size={14} />
            Perlu dicek
          </Badge>
          <ul className="list-disc pl-5">
            {tanda.map((t) => <li key={t.kode} className="break-words"><span className="font-medium">{TANDA[t.kode]}:</span> {t.alasan}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Every part of the quick score with its reason. */
export function RincianSaring({ saring }: { saring: SaringCepat }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <ul aria-label={`Rincian nilai untuk ${saring.posisi}`} className="divide-y divide-hairline-soft">
        {saring.rincian.map((r) => (
          <li key={r.bagian} className="flex items-start justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="font-medium text-ink">{r.bagian}</p>
              <p className="break-words text-steel">{r.alasan}</p>
            </div>
            <span className="shrink-0 font-semibold text-ink tabular-nums">
              {angka(r.nilai)}
              {r.maks > 0 && <span className="font-normal text-steel"> / {r.maks}</span>}
            </span>
          </li>
        ))}
      </ul>
      {saring.syarat.length > 0 && (
        <ul aria-label="Syarat lowongan" className="flex flex-col gap-2">
          {saring.syarat.map((s) => (
            <li key={s.syarat} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-ink">{s.syarat}</p>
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
