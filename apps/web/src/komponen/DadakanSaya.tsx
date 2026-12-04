import type { DwDadakanSaya } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { STATUS_DADAKAN, VARIAN_DADAKAN, jamDadakan } from '../lib/dw-dadakan';
import { labelTanggalPanjang } from '../lib/tanggal-wib';

/** The DW's own "dadakan" days (punched without an assignment), each with HRD's verdict. */
export function DadakanSaya({ baris }: { baris: DwDadakanSaya[] }) {
  if (baris.length === 0) return null;
  return (
    <section aria-label="Absen tanpa penugasan" className="flex flex-col gap-3">
      <h2 className="text-ink text-lg font-bold lg:text-xl">Absen tanpa penugasan</h2>
      <ul className="flex flex-col gap-2">
        {baris.map((d) => (
          <li key={d.tgl} className="flex flex-col gap-1.5 rounded-xl border border-hairline p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold text-ink">{labelTanggalPanjang(d.tgl)}</span>
              <span className="ml-auto"><Badge variant={VARIAN_DADAKAN[d.status]}>{STATUS_DADAKAN[d.status]}</Badge></span>
            </div>
            <span className="text-sm tabular-nums text-slate">{jamDadakan(d.masuk, d.pulang)}</span>
            {d.status === 'DITOLAK' && <p className="text-sm text-ink">Tidak dibayar.{d.catatan !== '' ? ` ${d.catatan}` : ''}</p>}
            {d.status !== 'DITOLAK' && d.catatan !== '' && <p className="text-sm text-slate">{d.catatan}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
