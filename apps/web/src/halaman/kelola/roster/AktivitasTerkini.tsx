import type { RosterSimpanItem } from '@laksamana/api';
import { Link } from 'react-router';
import { cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { buttonVariants } from '@/komponen/ui/button';

// Sidebar "Aktivitas terbaru" di tab Jadwal (HR): tiga simpanan terakhir
// divisi ini. Murni tampil; pengambilan data tetap di Roster.
export function AktivitasTerkini({ data, loading, error, retry }: { data: RosterSimpanItem[]; loading: boolean; error: boolean; retry: () => void }) {
  return (
    <section className={cn(cardVariants(), 'flex flex-col gap-3')}>
      <div><h2 className="text-ink text-lg font-bold lg:text-xl">Aktivitas terbaru</h2><p className="text-sm text-steel">Perubahan tersimpan di divisi ini.</p></div>
      {loading || error ? <StatusAsync
        status={loading ? 'memuat' : 'gagal'}
        kosong={false}
        salah={error ? 'Gagal memuat aktivitas roster.' : ''}
        cobaLagi={retry}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
        : data.length === 0 ? <p role="status" className="text-sm text-steel">Belum ada simpanan pada bulan ini.</p>
          : <ul className="flex flex-col divide-y divide-hairline-soft">{data.slice(0, 3).map((item) => <li key={item.id} className="py-3">
            <p className="font-medium text-ink">{item.aktor}</p>
            <p className="text-xs text-steel">{item.peran === 'HR' ? 'HR' : 'Kepala Divisi'} · {item.tanggal_dari}–{item.tanggal_sampai}</p>
            <p className="mt-1 text-sm text-ink">{item.jumlah_berubah} sel diubah</p>
            {item.catatan && <p className="mt-1 text-sm text-steel">{item.catatan}</p>}
            <time
              className="text-xs text-steel"
              dateTime={new Date(item.waktu).toISOString()}
            >
              {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </li>)}</ul>}
      <Link className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} to="/kelola/roster/aktivitas">Lihat semua aktivitas</Link>
    </section>
  );
}
