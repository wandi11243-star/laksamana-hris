import type { ReactNode } from 'react';
import type { SisaKemarin } from '@laksamana/api';
import { cardVariants } from '@/komponen/ui/card';
import { teksHariSisa } from '../lib/absen';

/**
 * Warning shown while a past work date is still open: clock in is locked
 * until it is closed. `aksi` is the button that goes to the right clock-out.
 */
export function PeringatanBelumPulang({ sisa, pesan, aksi }: { sisa: SisaKemarin; pesan?: string; aksi: ReactNode }) {
  return (
    <section aria-label="Belum absen pulang" className={cardVariants({ variant: 'kuning' })}>
      <p className="font-medium text-ink">
        {pesan ?? `Kamu belum absen pulang untuk ${teksHariSisa(sisa)} (masuk ${sisa.masuk_jam}). Absen pulang dulu sebelum absen masuk.`}
      </p>
      {sisa.perlu_koreksi && (
        <p className="mt-1 text-sm text-charcoal">Isi jam pulang yang sebenarnya. Pengajuan ini diperiksa kepala divisi atau HR.</p>
      )}
      {aksi}
    </section>
  );
}
