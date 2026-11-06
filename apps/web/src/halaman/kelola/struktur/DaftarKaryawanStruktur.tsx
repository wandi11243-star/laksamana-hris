// Employee sidebar for salary structure screen.
// Provides search, status tabs (All, Unfilled, Filled), and list items.

import { MagnifyingGlass } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Input } from '@/komponen/ui/input';
import { labelStatusKerja } from './helpers';
import type { KaryawanStrukturItem, TabKaryawan } from './types';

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
    <aside aria-label="Daftar Karyawan" className="flex flex-col gap-3 rounded-2xl border border-hairline-soft bg-card p-4">
      {/* Status tabs */}
      <div role="tablist" aria-label="Filter status struktur" className="flex items-center gap-1 rounded-xl bg-surface p-1">
        <button
          type="button"
          role="tab"
          aria-selected={tabAktif === 'semua'}
          onClick={() => onGantiTab('semua')}
          className={`min-h-11 flex-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
            tabAktif === 'semua' ? 'bg-canvas text-ink shadow-sm' : 'text-steel hover:text-ink'
          }`}
        >
          Semua ({jumlahSemua})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tabAktif === 'belum'}
          onClick={() => onGantiTab('belum')}
          className={`min-h-11 flex-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
            tabAktif === 'belum' ? 'bg-canvas text-ink shadow-sm' : 'text-steel hover:text-ink'
          }`}
        >
          Belum diisi ({jumlahBelum})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tabAktif === 'sudah'}
          onClick={() => onGantiTab('sudah')}
          className={`min-h-11 flex-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
            tabAktif === 'sudah' ? 'bg-canvas text-ink shadow-sm' : 'text-steel hover:text-ink'
          }`}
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
        className="flex max-h-[640px] flex-col gap-1.5 overflow-y-auto pr-1"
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
              <li key={k.user_id}>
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
                        <Badge variant="sukses" className="text-[11px] py-0.5 px-2">
                          ✓ Sudah
                        </Badge>
                      ) : (
                        <Badge variant="tunggu" className="text-[11px] py-0.5 px-2">
                          ● Belum diisi
                        </Badge>
                      )}
                      {isProbation && (
                        <Badge variant="info" className="text-[11px] py-0.5 px-2">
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
