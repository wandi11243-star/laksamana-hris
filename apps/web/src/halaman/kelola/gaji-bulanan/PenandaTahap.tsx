import { useEffect, useRef } from 'react';
import { CheckCircle } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import type { RunBaca } from '../../../lib/payroll-api';

export interface PenandaTahapProps {
  tahapAktif: number;
  tahapTerbuka: number;
  onPilihTahap: (tahap: number) => void;
  run: RunBaca | null;
  terkunci: boolean;
  financeSaja: boolean;
  berubah: boolean;
}

export function PenandaTahap({
  tahapAktif,
  tahapTerbuka,
  onPilihTahap,
  run,
  terkunci,
  berubah,
}: PenandaTahapProps) {
  const aktifRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    aktifRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [tahapTerbuka]);

  const perluSusunUlang = !terkunci && (berubah || Boolean(run?.draf_berubah));

  // Stepper definition
  const daftarTahap = [
    { no: 1, judul: 'Periksa Hadir', sub: `${run?.baris.length ?? 0} kru` },
    { no: 2, judul: 'Bonus, potongan', sub: 'Kompensasi & bonus' },
    { no: 3, judul: 'Susun Draf', sub: run?.status === 'BELUM' ? 'Belum disusun' : 'Pratinjau THP' },
    { no: 4, judul: 'Finance memeriksa', sub: !perluSusunUlang && run?.disetujui_finance ? 'Disetujui' : 'Pemeriksaan' },
    { no: 5, judul: 'Pemilik mengunci', sub: terkunci ? 'Terkunci' : 'Bekukan data' },
    { no: 6, judul: 'Bayar & Slip', sub: terkunci ? 'Siap diunduh' : 'File bank & slip' },
  ];

  // Server state badge & label
  let statusBadge: { teks: string; varian: 'sukses' | 'info' | 'tunggu' | 'netral' | 'tolak' };
  let statusDesc: string;

  if (terkunci) {
    statusBadge = { teks: 'Terkunci', varian: 'sukses' };
    statusDesc = run?.kunci_oleh ? `Gaji dikunci oleh ${run.kunci_oleh}` : 'Gaji bulan ini sudah terkunci';
  } else if (perluSusunUlang) {
    statusBadge = { teks: 'Perlu Susun Ulang', varian: 'tolak' };
    statusDesc = 'Data berubah sejak draf disimpan · Menunggu HR menyusun ulang';
  } else if (run?.status === 'REVIEW' || run?.disetujui_finance) {
    statusBadge = { teks: 'Disetujui Finance', varian: 'info' };
    statusDesc = run?.disetujui_finance_oleh
      ? `Disetujui oleh ${run.disetujui_finance_oleh} · Menunggu Pemilik mengunci`
      : 'Disetujui Finance · Menunggu Pemilik mengunci';
  } else if (run?.status === 'DRAF') {
    statusBadge = { teks: 'Menunggu Finance', varian: 'tunggu' };
    statusDesc = 'Draf siap · Menunggu Finance memeriksa dan menyetujui';
  } else {
    statusBadge = { teks: 'Belum Disusun', varian: 'netral' };
    statusDesc = 'Menunggu HR memeriksa kehadiran dan menyusun draf pertama';
  }

  return (
    <div className="flex max-w-full flex-col gap-3 overflow-hidden rounded-2xl border border-hairline bg-canvas p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/60 pb-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-steel">
            Alur 6 Tahap Penggajian
          </span>
          <p className="text-sm font-medium text-ink">
            {statusDesc}
          </p>
        </div>
        <Badge variant={statusBadge.varian}>{statusBadge.teks}</Badge>
      </div>

      <nav
        aria-label="Tahap gaji bulanan"
        className="flex max-w-full gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-6 lg:overflow-visible"
      >
        {daftarTahap.map((t) => {
          const sedangDibuka = t.no === tahapTerbuka;
          const sudahSelesai = t.no < tahapAktif;
          const sedangBerjalan = t.no === tahapAktif;

          return (
            <button
              key={t.no}
              ref={sedangDibuka ? aktifRef : undefined}
              type="button"
              onClick={() => onPilihTahap(t.no)}
              aria-label={`Tahap ${t.no}: ${t.judul}`}
              aria-current={sedangDibuka ? 'step' : undefined}
              className={`baris-tekan flex min-h-[56px] w-[140px] shrink-0 sm:w-[160px] lg:w-auto flex-col justify-between rounded-xl p-2.5 text-left transition-all ${
                sedangDibuka
                  ? 'border-2 border-primary bg-surface shadow-xs'
                  : sedangBerjalan
                    ? 'border-2 border-yellow-deep bg-surface-yellow hover:bg-yellow-light/40'
                    : sudahSelesai
                      ? 'border border-hairline bg-surface-soft hover:bg-surface'
                      : 'border border-dashed border-hairline bg-canvas opacity-70 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-[11px] font-bold ${
                    sedangDibuka
                      ? 'text-primary'
                      : sedangBerjalan
                        ? 'text-yellow-dark'
                        : sudahSelesai
                          ? 'text-moss-dark'
                          : 'text-stone'
                  }`}
                >
                  TAHAP {t.no}
                </span>
                {sudahSelesai ? (
                  <CheckCircle size={14} weight="fill" className="text-moss-dark shrink-0" aria-hidden />
                ) : sedangBerjalan ? (
                  <span className="size-2 rounded-full bg-brand-yellow shrink-0" aria-hidden />
                ) : null}
              </div>

              <div className="mt-1">
                <p className={`text-[13px] font-semibold leading-tight ${sedangDibuka ? 'text-primary' : 'text-ink'}`}>
                  {t.judul}
                </p>
                <p className="text-[11px] text-steel truncate">
                  {t.sub}
                </p>
              </div>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
