import { useEffect, useRef } from 'react';
import { Check } from '@phosphor-icons/react';
import type { RunBaca } from '../../../lib/payroll-api';
import { jumlahSetuju } from '../../../lib/payroll/persetujuan';

export interface PenandaTahapProps {
  tahapAktif: number;
  tahapTerbuka: number;
  onPilihTahap: (tahap: number) => void;
  run: RunBaca | null;
  terkunci: boolean;
  financeSaja: boolean;
  berubah: boolean;
}

export type VarianStatus = 'sukses' | 'info' | 'tunggu' | 'netral' | 'tolak';

// One source for the run status: the header shows the badge, the stepper
// shows the next step. Before this, the same state was written three times.
export function statusRun(run: RunBaca | null, terkunci: boolean, berubah: boolean): { teks: string; varian: VarianStatus; berikutnya: string } {
  const setuju = run ? jumlahSetuju(run.persetujuan) : 0;
  if (run?.dariTalenta) {
    return { teks: 'Sudah dibayar', varian: 'sukses', berikutnya: '' };
  }
  if (terkunci) {
    return {
      teks: 'Terkunci',
      varian: 'sukses',
      berikutnya: `${run?.kunci_oleh ? `Dikunci oleh ${run.kunci_oleh}. ` : ''}Unduh file bank dan slip di tahap Bayar & slip.`,
    };
  }
  if (berubah || run?.draf_berubah) {
    return { teks: 'Perlu susun ulang', varian: 'tolak', berikutnya: 'Data berubah sejak draf disimpan. Susun ulang draf di tahap 3.' };
  }
  if (run?.status === 'REVIEW' || setuju > 0) {
    return { teks: `Disetujui ${setuju} dari 3`, varian: 'info', berikutnya: 'Menunggu persetujuan yang tersisa. Persetujuan ketiga mengunci gaji.' };
  }
  if (run?.status === 'DRAF') {
    return { teks: 'Menunggu persetujuan', varian: 'tunggu', berikutnya: 'Draf siap. HR, Finance, dan Owner menyetujui di tahap 4.' };
  }
  return { teks: 'Belum disusun', varian: 'netral', berikutnya: 'Periksa kehadiran, isi bonus, potongan, dan THR, lalu susun draf.' };
}

// Numbered stepper joined by a line. The step that needs work now gets the
// one yellow accent on this screen; finished steps get a check; the step
// being viewed is marked with aria-current and a dark underline.
export function PenandaTahap({ tahapAktif, tahapTerbuka, onPilihTahap, run, terkunci, berubah }: PenandaTahapProps) {
  const aktifRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    aktifRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [tahapTerbuka]);

  const setuju = run ? jumlahSetuju(run.persetujuan) : 0;
  const daftarTahap = [
    { no: 1, judul: 'Periksa hadir', sub: `${run?.baris.length ?? 0} kru` },
    { no: 2, judul: 'Bonus & potongan', sub: 'Termasuk THR' },
    { no: 3, judul: 'Susun draf', sub: run?.status === 'BELUM' || !run ? 'Belum disusun' : 'Pratinjau THP' },
    { no: 4, judul: 'Persetujuan', sub: run?.dariTalenta ? 'Selesai' : terkunci ? 'Terkunci' : `${setuju} dari 3 disetujui` },
    { no: 5, judul: 'Bayar & slip', sub: run?.dariTalenta ? 'Sudah dibayar' : terkunci ? 'Siap diunduh' : 'File bank & slip' },
  ];
  const { berikutnya } = statusRun(run, terkunci, berubah);

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Tahap gaji bulanan" className="max-w-full overflow-x-auto">
        <ol className="flex min-w-[40rem] items-start">
          {daftarTahap.map((t, i) => {
            const dibuka = t.no === tahapTerbuka;
            const selesai = t.no < tahapAktif;
            const berjalan = t.no === tahapAktif;
            const bulatan = berjalan
              ? 'bg-gold-soft text-gold-deep'
              : selesai
                ? 'bg-mint-light text-moss-dark'
                : 'border border-hairline-strong bg-canvas text-slate';
            return (
              <li key={t.no} className="flex flex-1 items-start">
                <button
                  ref={dibuka ? aktifRef : undefined}
                  type="button"
                  onClick={() => onPilihTahap(t.no)}
                  aria-label={`Tahap ${t.no}: ${t.judul}`}
                  aria-current={dibuka ? 'step' : undefined}
                  className={`flex min-h-11 w-full flex-col items-start gap-1.5 rounded-lg border-b-2 px-2 pt-1 pb-2 text-left hover:bg-surface ${dibuka ? 'border-gold' : 'border-transparent'}`}
                >
                  <span className="flex w-full items-center gap-2">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${bulatan}`}>
                      {selesai ? <Check size={16} weight="bold" aria-hidden /> : t.no}
                    </span>
                    {i < daftarTahap.length - 1 && (
                      <span aria-hidden className={`h-0.5 flex-1 rounded ${selesai ? 'bg-moss-dark/40' : 'bg-hairline'}`} />
                    )}
                  </span>
                  <span className={`text-sm leading-tight ${dibuka ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>{t.judul}</span>
                  <span className="text-xs text-slate">{t.sub}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      {run?.dariTalenta
        ? <p className="text-sm text-ink">Gaji bulan ini sudah dibayar lewat Talenta. Tidak ada yang perlu dikerjakan.</p>
        : <p className="text-sm text-ink"><span className="font-semibold">Langkah berikutnya:</span> {berikutnya}</p>}
    </div>
  );
}
