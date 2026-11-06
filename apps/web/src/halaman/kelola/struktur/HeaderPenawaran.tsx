// Top bar of detail panel displaying offer total, breakdown tags, and action buttons.

import { Link } from 'react-router';
import { ArrowLeft, Check, FloppyDisk } from '@phosphor-icons/react';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { rp } from './helpers';

interface HeaderPenawaranProps {
  total: number;
  totalPokok: number;
  totalTunjangan: number;
  perkiraanMakan: number;
  tarifMakan: number | null;
  hariKerjaSebulan: number;
  sedangSimpan: boolean;
  onSimpan: () => void;
  onSimpanDanLanjut: () => void;
  onKembaliMobile?: () => void;
}

export function HeaderPenawaran({
  total,
  totalPokok,
  totalTunjangan,
  perkiraanMakan,
  tarifMakan,
  hariKerjaSebulan,
  sedangSimpan,
  onSimpan,
  onSimpanDanLanjut,
  onKembaliMobile,
}: HeaderPenawaranProps) {
  return (
    <div className="sticky top-0 z-20 flex flex-col gap-3 rounded-2xl border border-hairline bg-card p-4 shadow-xs">
      {/* Mobile back button */}
      {onKembaliMobile && (
        <button
          type="button"
          onClick={onKembaliMobile}
          className="flex lg:hidden items-center gap-1.5 text-xs font-semibold text-brand-blue hover:underline min-h-11"
        >
          <ArrowLeft size={16} aria-hidden />
          Kembali ke daftar karyawan
        </button>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Total penawaran */}
        <div>
          <span className="block text-xs font-medium text-steel">
            Total Surat Penawaran (Bulan Hadir Penuh {hariKerjaSebulan} Hari)
          </span>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {rp(total)}
            </span>
          </div>
          {/* Breakdown tags */}
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-md bg-surface px-2 py-0.5 text-slate">
              Pokok: <strong className="text-ink">{rp(totalPokok)}</strong>
            </span>
            <span className="rounded-md bg-surface px-2 py-0.5 text-slate">
              Tunjangan: <strong className="text-ink">{rp(totalTunjangan)}</strong>
            </span>
            <span className="rounded-md bg-surface px-2 py-0.5 text-slate">
              Uang makan:{' '}
              <strong className="text-ink">
                {tarifMakan !== null ? rp(perkiraanMakan) : 'Ikut divisi'}
              </strong>
            </span>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="default"
            disabled={sedangSimpan}
            onClick={onSimpanDanLanjut}
            className="flex-1 sm:flex-initial"
            aria-label="Simpan & Lanjut ke karyawan berikutnya yang belum diisi"
          >
            <Check size={18} aria-hidden />
            {sedangSimpan ? 'Menyimpan…' : 'Simpan & Lanjut'}
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={sedangSimpan}
            onClick={onSimpan}
            className="flex-1 sm:flex-initial"
            aria-label="Simpan struktur"
          >
            <FloppyDisk size={18} aria-hidden />
            {sedangSimpan ? 'Menyimpan…' : 'Simpan struktur'}
          </Button>

          <Link
            to="/kelola/payroll/struktur/massal"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            Isi massal
          </Link>
        </div>
      </div>
    </div>
  );
}
