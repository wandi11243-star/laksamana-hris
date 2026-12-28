import type { NodeStruktur } from '@laksamana/api';
import { cn } from '@/lib/utils';
import { cardVariants } from '@/komponen/ui/card';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';

const MAKS_REKAN = 5;
const sama = (a?: string | null, b?: string | null) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

function Kotak({ jabatan, nama, aksen }: { jabatan: string; nama: string; aksen: 'atasan' | 'rekan' | 'dicari' }) {
  return (
    <div
      className={cn(
        'w-40 rounded-xl border border-hairline bg-canvas px-3 py-2 text-left',
        aksen === 'atasan' && 'border-t-4 border-t-blue-pressed',
        aksen === 'dicari' && 'border-2 border-dashed border-gold bg-gold-soft',
      )}
    >
      <p className="text-sm font-bold break-words text-ink">{jabatan}</p>
      <p className="text-xs break-words text-steel">{nama}</p>
    </div>
  );
}

/** Where the requested position lands: the division's head(s), then the people already in that position. */
export function PosisiStruktur({ divisi, posisi, jumlah, terisi }: { divisi: string; posisi: string; jumlah: number; terisi: boolean }) {
  const struktur = useQueryAman(['kelola-struktur'], () => klien.get<NodeStruktur[]>('/hris/kelola/struktur'));
  const semua = Array.isArray(struktur.data) ? struktur.data : [];
  const anggota = semua.filter((n) => sama(n.divisi, divisi));
  const kepala = anggota.filter((n) => n.kepala);
  const rekan = anggota.filter((n) => !n.kepala && sama(n.jabatan, posisi));
  return (
    <section aria-label="Posisi di struktur organisasi" className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-ink">Posisi di struktur organisasi</h3>
      <div className={`${cardVariants()} p-4`}>
        {struktur.isPending ? (
          <p role="status" className="text-sm text-steel">Memuat struktur…</p>
        ) : struktur.isError ? (
          <p role="alert" className="text-sm text-coral-dark">Struktur organisasi belum bisa dimuat.</p>
        ) : (
          <div className="flex flex-col items-center">
            <div className="flex flex-wrap justify-center gap-3">
              {kepala.length === 0 ? (
                <Kotak aksen="atasan" jabatan={`Kepala ${divisi}`} nama="Belum terisi" />
              ) : (
                kepala.map((k) => <Kotak key={k.user_id} aksen="atasan" jabatan={k.jabatan ?? 'Kepala divisi'} nama={k.nama} />)
              )}
            </div>
            <span aria-hidden className="h-5 w-px bg-hairline-strong" />
            <div className="flex flex-wrap justify-center gap-3">
              {rekan.slice(0, MAKS_REKAN).map((r) => (
                <Kotak key={r.user_id} aksen="rekan" jabatan={r.jabatan ?? posisi} nama={r.nama} />
              ))}
              {!terisi && <Kotak aksen="dicari" jabatan={posisi} nama={`Dibutuhkan ${jumlah} orang`} />}
            </div>
            {rekan.length > MAKS_REKAN && (
              <p className="mt-3 text-xs text-steel">dan {rekan.length - MAKS_REKAN} {posisi} lainnya</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
