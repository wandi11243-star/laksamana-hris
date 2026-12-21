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
  { kunci: 'menunggu_persetujuan', label: 'Menunggu persetujuan', warna: 'bg-steel' },
  { kunci: 'proses_hr', label: 'Proses HR', warna: 'bg-gold-bright' },
  { kunci: 'menunggu_mulai', label: 'Menunggu mulai kerja', warna: 'bg-moss-dark' },
] as const;

/** Three-segment bar plus a legend. Widths are relative to the longest of total and target. */
export function RincianLama({ lama }: { lama: LamaProsesPermintaan }) {
  const lebar = Math.max(lama.total, lama.target, 1);
  return (
    <div className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={`${SEGMEN.map((s) => `${s.label} ${lama[s.kunci]} hari`).join(', ')}. Target proses HR ${lama.target} hari.`}
        className="flex h-3 w-full overflow-hidden rounded-full bg-surface"
      >
        {SEGMEN.map((s) =>
          lama[s.kunci] > 0 ? (
            <span
              key={s.kunci}
              className={s.warna}
              style={{ width: `${(lama[s.kunci] / lebar) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <ul className="grid gap-1 text-xs text-steel sm:grid-cols-3">
        {SEGMEN.map((s) => (
          <li key={s.kunci} className="flex items-center gap-2">
            <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${s.warna} ring-1 ring-hairline`} />
            {s.label}: <strong className="text-ink">{lama[s.kunci]} hari</strong>
          </li>
        ))}
      </ul>
      <p className={`text-sm ${lama.lewat ? 'font-medium text-coral-dark' : 'text-steel'}`}>
        {ringkasLama(lama)}
        {lama.selesai ? '' : ' (proses HR, tanpa hari tunda)'}
      </p>
    </div>
  );
}
