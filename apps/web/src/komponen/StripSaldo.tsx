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

// Balance strip: PH balance with nearest expiry, CUTI balance with yearly
// quota. `strip` sits inline on Beranda; `hero` is the raised white card
// inside the Pengajuan yellow header, where the balance is the focal point.
export function StripSaldo({ varian = 'strip' }: { varian?: 'strip' | 'hero' }) {
  const hero = varian === 'hero';
  const q = useQuery({
    queryKey: ['saldo-saya'],
    queryFn: () => klien.get<SaldoMe>('/hris/balances/me'),
    retry: false,
  });

  if (q.isPending || q.isError) {
    const status = (
      <StatusAsync
        status={q.isPending ? 'memuat' : 'gagal'}
        kosong={false}
        salah={q.error ? (sesiMati(q.error) ? 'Sesi berakhir. Masuk lagi.' : pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat saldo.')) : ''}
        cobaLagi={() => q.refetch()}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
    // StatusAsync renders its own white card, so on the yellow header the
    // error text already sits on white.
    return status;
  }

  const ph = q.data.PH;
  const cuti = q.data.CUTI;
  const dekat = ph.hangus_dekat[0];
  const angka = hero ? 'text-2xl font-semibold tracking-tight text-ink' : 'text-lg font-semibold text-ink';
  return (
    <div className={hero
      ? 'grid grid-cols-2 rounded-2xl bg-canvas p-4 shadow-sm'
      : 'grid grid-cols-2 rounded-2xl border border-brand-yellow bg-surface-yellow p-3'} aria-label="Saldo cuti dan PH">
      <div className={`flex items-center gap-3 border-r px-2 ${hero ? 'border-hairline' : 'border-brand-yellow'}`}>
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-yellow/20 text-yellow-dark"><CalendarBlank size={24} weight="duotone" aria-hidden /></span>
        <div>
        <p className="text-sm text-ink">Cuti</p>
        <p className={angka}>{cuti.saldo} hari</p>
        </div>
      </div>
      <div className="flex items-center gap-3 px-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-yellow/20 text-yellow-dark"><Gift size={24} weight="duotone" aria-hidden /></span>
        <div>
        <p className="text-sm text-ink">PH</p>
        <p className={angka}>{ph.saldo} hari</p>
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
