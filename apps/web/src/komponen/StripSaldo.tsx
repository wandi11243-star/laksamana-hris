import { useQuery } from '@tanstack/react-query';
import { klien, pesanError, sesiMati } from '../lib/api';
import type { SaldoMe } from '@laksamana/api';
import { StatusAsync } from './StatusAsync';

export function useSaldo() {
  return useQuery({
    queryKey: ['saldo-saya'],
    queryFn: () => klien.get<SaldoMe>('/hris/balances/me'),
    retry: false,
  });
}

// Compact balance strip (Beranda + Pengajuan): PH balance with nearest
// expiry, CUTI balance with yearly quota.
export function StripSaldo() {
  const q = useQuery({
    queryKey: ['saldo-saya'],
    queryFn: () => klien.get<SaldoMe>('/hris/balances/me'),
    retry: false,
  });

  if (q.isPending || q.isError) {
    return (
      <StatusAsync
        status={q.isPending ? 'memuat' : 'gagal'}
        kosong={false}
        salah={q.error ? (sesiMati(q.error) ? 'Sesi berakhir. Masuk lagi.' : pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat saldo.')) : ''}
        cobaLagi={() => q.refetch()}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
  }

  const ph = q.data.PH;
  const cuti = q.data.CUTI;
  const dekat = ph.hangus_dekat[0];
  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Saldo cuti dan PH">
      <div className="rounded-2xl border border-hairline-soft bg-canvas p-3">
        <p className="text-xs text-steel">PH tersisa</p>
        <p className="text-xl font-semibold text-ink">{ph.saldo} hari</p>
        {dekat && (
          <p className="mt-1 text-xs text-steel">
            {dekat.sisa} hangus {dekat.kedaluwarsa ?? dekat.tanggal}
          </p>
        )}
      </div>
      <div className="rounded-2xl border border-hairline-soft bg-canvas p-3">
        <p className="text-xs text-steel">Cuti tersisa</p>
        <p className="text-xl font-semibold text-ink">{cuti.saldo} hari</p>
        <p className="mt-1 text-xs text-steel">Jatah {cuti.jatah_tahunan} hari/tahun</p>
      </div>
    </div>
  );
}
