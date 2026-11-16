import { pesanError, type KalenderHari } from '@laksamana/api';
import { Card } from '@/komponen/ui/card';
import { klien } from '../lib/api';
import { labelJenisKalender } from '../lib/delegasi';
import { useQueryAman } from '../lib/query-aman';
import { StatusAsync } from '../komponen/StatusAsync';

export function Kalender() {
  const tahun = new Date().getFullYear();
  const q = useQueryAman(['kalender', String(tahun)], () =>
    klien.get<KalenderHari[]>(`/hris/calendar?dari=${tahun}-01-01&sampai=${tahun}-12-31`),
  );

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Kalender libur</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat kalender.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  if (q.data.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Kalender libur</h1>
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Belum ada hari libur tahun ini.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Kalender libur</h1>
      <ul className="flex flex-col divide-y divide-hairline-soft rounded-2xl border border-hairline-soft bg-canvas px-4 py-1">
        {q.data.map((h) => (
          <li key={h.id} className="py-3 first:pt-2 last:pb-2">
            <p className="text-sm font-semibold text-ink">{h.tanggal} · {h.nama}</p>
            <p className="text-xs text-steel">{labelJenisKalender(h.jenis)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
