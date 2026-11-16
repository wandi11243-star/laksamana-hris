import { pesanError, type Kontrak } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { TombolBerkas } from '../komponen/TombolBerkas';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import {
  LABEL_JENIS_KONTRAK, LABEL_KEPUTUSAN, LABEL_STATUS_KONTRAK, teksBerakhir, teksPeriode,
} from './kelola/karyawan/kontrak-berkas';

// Crew view of their own contract (GET me/kontrak). The API leaves out HR
// notes and cancelled rows, so everything here is safe to show as-is.

function Status({ k }: { k: Kontrak }) {
  if (k.sumber === 'profil') return <Badge variant="netral">Dari data profil</Badge>;
  if (k.keputusan) return <Badge variant={k.keputusan === 'DIAKHIRI' ? 'tolak' : 'sukses'}>{LABEL_KEPUTUSAN[k.keputusan]}</Badge>;
  return <Badge variant={k.status === 'AKTIF' ? 'sukses' : 'netral'}>{LABEL_STATUS_KONTRAK[k.status]}</Badge>;
}

export function KontrakSaya() {
  const q = useQueryAman(['profil-kontrak'], () => klien.get<Kontrak[]>('/hris/me/kontrak'));

  if (q.isPending) return null;
  if (q.isError) {
    return <section aria-label="Kontrak kerja" className={cardVariants()}>
      <h2 className="text-base font-medium tracking-tight text-ink">Kontrak kerja</h2>
      <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
        {pesanError((q.error as { code?: string }).code ?? '', 'Kontrak kerja belum dapat dimuat.')}
      </p>
      <Button variant="outline" size="sm" className="mt-2" onClick={() => void q.refetch()}>Coba lagi</Button>
    </section>;
  }

  const baris = Array.isArray(q.data) ? q.data : [];
  if (baris.length === 0) return null;
  const utama = baris.find((k) => k.status === 'AKTIF') ?? baris[0]!;
  const lain = baris.filter((k) => k !== utama);

  return <section aria-label="Kontrak kerja" className={cardVariants()}>
    <h2 className="text-base font-medium tracking-tight text-ink">Kontrak kerja</h2>
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="text-sm text-ink">{LABEL_JENIS_KONTRAK[utama.jenis]}</strong>
        <Status k={utama} />
      </div>
      <p className="text-sm text-ink">{teksPeriode(utama)}</p>
      {utama.sisa_hari !== null && utama.status === 'AKTIF' && (
        <p className={`text-sm font-medium ${utama.sisa_hari <= 30 ? 'text-coral-dark' : 'text-steel'}`}>{teksBerakhir(utama.sisa_hari)}</p>
      )}
      {utama.berkas && <TombolBerkas berkas={utama.berkas} label="Lihat berkas kontrak" />}
    </div>
    {lain.length > 0 && <details className="mt-3 border-t border-hairline-soft pt-1">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-ink">Kontrak sebelumnya ({lain.length})</summary>
      <ul className="flex flex-col divide-y divide-hairline-soft">
        {lain.map((k, i) => <li key={k.id ?? `profil-${i}`} className="flex flex-col gap-1 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-sm text-ink">{LABEL_JENIS_KONTRAK[k.jenis]}</strong>
            <Status k={k} />
          </div>
          <p className="text-sm text-steel">{teksPeriode(k)}</p>
          {k.berkas && <TombolBerkas berkas={k.berkas} label="Lihat berkas" />}
        </li>)}
      </ul>
    </details>}
  </section>;
}
