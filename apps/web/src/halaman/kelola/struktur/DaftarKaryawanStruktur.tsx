// Employee sidebar for salary structure screen.
// Provides search, status tabs (All, Unfilled, Filled), and list items.

import { MagnifyingGlass } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Input } from '@/komponen/ui/input';
import { labelStatusKerja } from './helpers';
import type { KaryawanStrukturItem, TabKaryawan } from './types';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import { cn } from '@/lib/utils';

interface DaftarKaryawanStrukturProps {
  daftar: KaryawanStrukturItem[];
  terpilihId: string;
  onPilih: (karyawan: KaryawanStrukturItem) => void;
  tabAktif: TabKaryawan;
  onGantiTab: (tab: TabKaryawan) => void;
  cari: string;
  onCariChange: (v: string) => void;
  jumlahSemua: number;
  jumlahBelum: number;
  jumlahSudah: number;
}

function inisial(nama: string): string {
  const parts = nama.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] || ''}${parts[1]![0] || ''}`.toUpperCase();
  }
  return (nama.slice(0, 2) || 'KR').toUpperCase();
}

export function DaftarKaryawanStruktur({
  daftar,
  terpilihId,
  onPilih,
  tabAktif,
  onGantiTab,
  cari,
  onCariChange,
  jumlahSemua,
  jumlahBelum,
  jumlahSudah,
}: DaftarKaryawanStrukturProps) {
  return (
    <aside aria-label="Daftar karyawan" className="flex flex-col gap-3 rounded-panel border border-hairline-soft bg-card shadow-panel p-4">
      {/* Status tabs */}
      <div role="tablist" aria-label="Filter status struktur" className={cn(kelasRel, 'flex-nowrap self-stretch')}>
        <button
          type="button"
          role="tab"
          aria-selected={tabAktif === 'semua'}
          onClick={() => onGantiTab('semua')}
          className={cn(kelasSegmen(tabAktif === 'semua'), 'flex-auto px-1.5 text-xs')}
        >
          Semua ({jumlahSemua})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tabAktif === 'belum'}
          onClick={() => onGantiTab('belum')}
          className={cn(kelasSegmen(tabAktif === 'belum'), 'flex-auto px-1.5 text-xs')}
        >
          Belum diisi ({jumlahBelum})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tabAktif === 'sudah'}
          onClick={() => onGantiTab('sudah')}
          className={cn(kelasSegmen(tabAktif === 'sudah'), 'flex-auto px-1.5 text-xs')}
        >
          Sudah ({jumlahSudah})
        </button>
      </div>

      {/* Search Input */}
      <div className="relative">
        <label htmlFor="pencarian-karyawan-struktur" className="sr-only">
          Cari nama atau jabatan
        </label>
        <Input
          id="pencarian-karyawan-struktur"
          value={cari}
          onChange={(e) => onCariChange(e.target.value)}
          placeholder="Cari nama atau jabatan…"
          className="pl-9 text-sm"
        />
        <MagnifyingGlass
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-steel"
          aria-hidden
        />
      </div>

      {/* Employee list */}
      <ul
        role="list"
        aria-label="Karyawan"
        className="flex max-h-[640px] flex-col gap-1.5 snap-y snap-proximity overflow-y-auto pr-1"
      >
        {daftar.length === 0 ? (
          <li className="py-8 text-center text-sm text-steel">
            Tidak ada karyawan yang cocok dengan filter atau pencarian.
          </li>
        ) : (
          daftar.map((k) => {
            const terpilih = k.user_id === terpilihId;
            const subtitle = [k.divisi?.nama, k.jabatan?.nama].filter(Boolean).join(' · ') || 'Belum dipetakan';
            const statusKerja = (k.status_kerja ?? '').toUpperCase();
            const isProbation = statusKerja === 'PROBATION';

            return (
              <li key={k.user_id} className="snap-start">
                <button
                  type="button"
                  onClick={() => onPilih(k)}
                  aria-pressed={terpilih}
                  className={`min-h-11 flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors ${
                    terpilih
                      ? 'border border-hairline bg-surface-yellow shadow-sm'
                      : 'hover:bg-surface border border-transparent'
                  }`}
                >
                  {/* Avatar */}
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-pricing text-xs font-bold text-blue-pressed">
                    {inisial(k.nama)}
                  </div>

                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-sm font-semibold text-ink">{k.nama}</span>
                    </div>
                    <span className="block truncate text-xs text-steel">{subtitle}</span>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {k.sudahDiisi ? (
                        <Badge variant="sukses" className="text-[12.5px] py-0.5 px-2">
                          ✓ Sudah
                        </Badge>
                      ) : (
                        <Badge variant="tunggu" className="text-[12.5px] py-0.5 px-2">
                          ● Belum diisi
                        </Badge>
                      )}
                      {isProbation && (
                        <Badge variant="info" className="text-[12.5px] py-0.5 px-2">
                          {labelStatusKerja(k.status_kerja)}
                        </Badge>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </aside>
  );
}
