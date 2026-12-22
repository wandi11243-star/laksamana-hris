import type { LamaProsesPermintaan, StatusSla } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';

type Sla = {
  hari_di_tahap?: number | null;
  batas_hari?: number | null;
  status_sla?: StatusSla | null;
};

const VARIAN_SLA = {
  ok: 'netral',
  batas: 'tunggu',
  lewat: 'tolak',
} as const;

/** Badge with the days a candidate has spent in the stage; null for final stages. */
export function LencanaSla({ sla }: { sla: Sla }) {
  if (sla.status_sla == null || sla.hari_di_tahap == null) return null;
  const hari = sla.hari_di_tahap;
  const batas = sla.batas_hari ?? null;
  const teks =
    sla.status_sla === 'lewat'
      ? `Lewat ${batas != null ? hari - batas : hari} hari`
      : `Hari ke-${hari}${batas != null ? ` dari ${batas}` : ''}`;
  return (
    <Badge
      variant={VARIAN_SLA[sla.status_sla]}
      title={
        batas != null
          ? `Sudah ${hari} hari di tahap ini, batasnya ${batas} hari.`
          : undefined
      }
    >
      {teks}
    </Badge>
  );
}

/** One sentence for the table row: how far the HR clock is against the target. */
export function ringkasLama(lama: LamaProsesPermintaan): string {
  if (lama.selesai) return `Selesai dalam ${lama.proses_hr} hari`;
  if (lama.lewat) return `Lewat ${-lama.sisa} hari dari target ${lama.target}`;
  return `Hari ke-${lama.proses_hr} dari ${lama.target}`;
}

const SEGMEN = [
  { kunci: 'menunggu_persetujuan', label: 'Menunggu persetujuan', warna: 'bg-gold' },
  { kunci: 'proses_hr', label: 'Proses HR', warna: 'bg-blue-pressed' },
  { kunci: 'menunggu_mulai', label: 'Menunggu mulai kerja', warna: 'bg-steel' },
] as const;

/** Where the days went: one bar split in three, each part carrying its own number. */
export function RincianLama({ lama }: { lama: LamaProsesPermintaan }) {
  return (
    <div className="flex flex-col gap-3">
      <div
        role="img"
        aria-label={`${SEGMEN.map((s) => `${s.label} ${lama[s.kunci]} hari`).join(', ')}. Target proses HR ${lama.target} hari.`}
        className="flex h-8 w-full overflow-hidden rounded-lg bg-surface"
      >
        {SEGMEN.map((s) =>
          lama[s.kunci] > 0 ? (
            <span
              key={s.kunci}
              className={`grid min-w-7 place-items-center text-sm font-bold text-white ${s.warna}`}
              style={{ flexGrow: lama[s.kunci], flexBasis: 0 }}
            >
              {lama[s.kunci]}
            </span>
          ) : null,
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-steel">
        {SEGMEN.map((s) => (
          <li key={s.kunci} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-2.5 shrink-0 rounded-sm ${s.warna}`} />
            {s.label} <span>{lama[s.kunci]} hari</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
