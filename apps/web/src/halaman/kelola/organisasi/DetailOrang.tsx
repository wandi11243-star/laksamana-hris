import { Link } from 'react-router';
import { X } from '@phosphor-icons/react';
import type { NodeStruktur } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { inisial, tintDivisi } from './warna';

// Right panel for one person (mockup 01): who they are, who they report
// to and why (set by HR, or automatic from the Divisi head), their direct
// reports, and the keyboard path to change the superior.
export function DetailOrang({
  userId,
  semua,
  bolehUbah,
  tutup,
  pilihOrang,
  gantiAtasan,
}: {
  userId: string;
  semua: NodeStruktur[];
  bolehUbah: boolean;
  tutup: () => void;
  pilihOrang: (userId: string) => void;
  gantiAtasan: () => void;
}) {
  const o = semua.find((n) => n.user_id === userId);
  if (!o) {
    return (
      <section className={cardVariants()}>
        <p role="status" className="text-sm text-steel">Karyawan ini tidak ada di struktur aktif.</p>
        <Button variant="outline" onClick={tutup} className="mt-3">Tutup</Button>
      </section>
    );
  }
  const atasan = o.atasan_user_id ? semua.find((n) => n.user_id === o.atasan_user_id) ?? null : null;
  const bawahan = semua.filter((n) => n.atasan_user_id === o.user_id).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  return (
    <section aria-label={`Detail ${o.nama}`} className={cn(cardVariants(), 'flex flex-col gap-4')}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-ink text-lg font-bold lg:text-xl">Detail karyawan</h2>
        <Button variant="ghost" size="icon" onClick={tutup} aria-label="Tutup detail">
          <X size={18} aria-hidden />
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <span aria-hidden className={cn('grid size-14 place-items-center rounded-full text-lg font-semibold text-ink', tintDivisi(o.divisi, o.divisi_id))}>
          {inisial(o.nama)}
        </span>
        <p className="text-xl font-medium text-ink">{o.nama}</p>
      </div>
      <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-3 text-sm">
        <dt className="text-slate">Jabatan</dt>
        <dd className="text-ink">{o.jabatan ?? 'Tanpa jabatan'}</dd>
        <dt className="text-slate">Divisi</dt>
        <dd>
          {o.divisi ? (
            <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium text-ink', tintDivisi(o.divisi, o.divisi_id))}>{o.divisi}</span>
          ) : (
            <span className="text-ink">Tanpa divisi</span>
          )}
        </dd>
        <dt className="text-slate">Atasan</dt>
        <dd className="text-ink">
          {atasan ? (
            <button type="button" onClick={() => pilihOrang(atasan.user_id)} className="text-left font-medium underline underline-offset-2">
              {atasan.nama}
            </button>
          ) : (
            'Tidak ada (puncak bagan)'
          )}
          {o.atasan_otomatis && <span className="block text-xs text-slate">Otomatis dari kepala divisi</span>}
        </dd>
        <dt className="text-slate">Bawahan</dt>
        <dd className="text-ink">
          {bawahan.length === 0 ? (
            'Tidak ada bawahan'
          ) : (
            <ul className="flex flex-col gap-1">
              {bawahan.map((b) => (
                <li key={b.user_id}>
                  <button type="button" onClick={() => pilihOrang(b.user_id)} className="min-h-8 text-left underline underline-offset-2">
                    {b.nama}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </dd>
      </dl>
      {bolehUbah && <Button onClick={gantiAtasan}>Ganti atasan</Button>}
      <Link to={`/kelola/karyawan/${o.user_id}`} className="flex min-h-11 items-center justify-center text-sm font-medium text-ink underline underline-offset-2">
        Buka data karyawan
      </Link>
    </section>
  );
}
