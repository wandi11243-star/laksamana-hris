import { pesanError, type KpiDivisi, type PeopleScore, type SkorListResponse } from '@laksamana/api';
import { Card } from '@/komponen/ui/card';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { StatusAsync } from '../komponen/StatusAsync';

function bulanLalu(): string {
  const kini = new Date();
  const d = new Date(kini.getFullYear(), kini.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function Skor() {
  const bulan = bulanLalu();
  const skor = useQueryAman(['skor', bulan], () => klien.get<SkorListResponse>(`/hris/skor?bulan=${bulan}`));
  const kpi = useQueryAman(['kpi', bulan], () => klien.get<KpiDivisi>(`/hris/kpi?bulan=${bulan}`));

  if (skor.isPending || skor.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Skor</h1>
        <StatusAsync
          status={skor.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={skor.error ? pesanError((skor.error as { code?: string }).code ?? '', 'Gagal memuat skor.') : ''}
          cobaLagi={() => skor.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const daftarSkor: PeopleScore[] = Array.isArray(skor.data) ? skor.data : (skor.data?.skor ?? []);
  const saya = daftarSkor.find((s) => s.diranking) ?? null;
  const belumRank = daftarSkor.length > 0 && !saya;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Skor {bulan}</h1>
      {saya ? (
        <Card>
          <p className="text-4xl font-medium tracking-tight text-ink">{saya.skor}</p>
          <p className="text-sm text-steel">Kelengkapan {saya.kelengkapan}%</p>
          <ul className="mt-3 flex flex-col gap-1">
            {Object.entries(saya.komponen).map(([nama, k]) => (
              <li key={nama} className="flex justify-between text-sm">
                <span className="capitalize">{nama}</span>
                <span className="text-steel">{k.skor} (bobot {k.bobot})</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {belumRank ? 'Data kurang untuk diranking bulan ini.' : 'Belum ada skor bulan lalu.'}
          </p>
        </Card>
      )}

      {kpi.data && (
        <Card>
          <p className="text-lg font-medium tracking-tight text-ink">KPI tim {kpi.data.divisi}: {kpi.data.skor ?? '–'}%</p>
          <ul className="mt-2 flex flex-col gap-1">
            {kpi.data.item.map((it) => (
              <li key={it.id} className="text-sm">
                {it.nama}: {it.nilai ?? '–'}/{it.target} ({it.capaian ?? '–'}%)
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
