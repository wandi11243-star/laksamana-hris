import { humanAlasan, pesanError, type PunchesResponse } from '@laksamana/api';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';

function bulanBerjalan(): { dari: string; sampai: string } {
  const kini = new Date();
  const ym = `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}`;
  const akhir = new Date(kini.getFullYear(), kini.getMonth() + 1, 0).getDate();
  return { dari: `${ym}-01`, sampai: `${ym}-${String(akhir).padStart(2, '0')}` };
}

// "1 j 20 m" for 80, "8 j" for 480, "20 m" for 20.
function formatKurang(menit: number): string {
  const m = Math.max(0, Math.round(menit));
  if (m < 60) return `${m} m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} j` : `${h} j ${r} m`;
}

export function Riwayat() {
  const { dari, sampai } = bulanBerjalan();
  const q = useQueryAman(['riwayat', dari, sampai], () =>
    klien.get<PunchesResponse>(`/hris/punches?from=${dari}&to=${sampai}`),
  );

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Riwayat</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  if (q.data.ketukan.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Riwayat</h1>
        <p role="status" className="kartu text-sm text-steel">
          Belum ada absen bulan ini.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Riwayat</h1>
      <ul className="flex flex-col divide-y divide-hairline-soft rounded-2xl border border-hairline-soft bg-canvas px-4 py-1">
        {q.data.ketukan.map((k) => (
          <li key={k.id} className="py-3 first:pt-2 last:pb-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">{k.tanggal_kerja} · {k.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {k.jam}</p>
              <LencanaStatus status={k.status} />
            </div>
            {(k.telat_menit ?? 0) > 0 && (
              <p className="mt-1"><span className="lencana lencana-tunggu">Telat {Math.round(k.telat_menit as number)} mnt</span></p>
            )}
            {k.pulang_awal === true && (
              <p className="mt-1"><span className="lencana lencana-info">Pulang awal (kurang {formatKurang(k.kurang_menit ?? 0)})</span></p>
            )}
            {k.alasan_antrean.length > 0 && (
              <p className="mt-1 text-xs text-steel">{humanAlasan(k.alasan_antrean)}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
