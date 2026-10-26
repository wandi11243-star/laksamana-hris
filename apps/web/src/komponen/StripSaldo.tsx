import { useQuery } from '@tanstack/react-query';
import { klien, pesanError, sesiMati } from '../lib/api';
import type { SaldoMe } from '@laksamana/api';
import { StatusAsync } from './StatusAsync';
import { CalendarBlank, Gift } from '@phosphor-icons/react';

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
    <div className="grid grid-cols-2 rounded-2xl border border-brand-yellow bg-surface-yellow p-3" aria-label="Saldo cuti dan PH">
      <div className="flex items-center gap-3 border-r border-brand-yellow px-2">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-yellow/20 text-yellow-dark"><CalendarBlank size={24} weight="duotone" aria-hidden /></span>
        <div>
        <p className="text-sm text-ink">Cuti</p>
        <p className="text-lg font-semibold text-ink">{cuti.saldo} hari</p>
        </div>
      </div>
      <div className="flex items-center gap-3 px-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-yellow/20 text-yellow-dark"><Gift size={24} weight="duotone" aria-hidden /></span>
        <div>
        <p className="text-sm text-ink">PH</p>
        <p className="text-lg font-semibold text-ink">{ph.saldo} hari</p>
        {dekat && (
          <p className="mt-1 text-xs text-steel">
            {dekat.sisa} hangus {dekat.kedaluwarsa ?? dekat.tanggal}
          </p>
        )}
        </div>
      </div>
    </div>
  );
}
