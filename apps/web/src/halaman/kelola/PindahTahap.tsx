import type { LamaranBaris } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { LembarBawah } from '../../komponen/LembarBawah';
import type { TahapPapan } from './PapanLamaran';
import { labelStatusRekrutmen } from './rekrutmen-status';

export interface RencanaPindah {
  lamaran: LamaranBaris;
  ke: TahapPapan;
}

/** The form that normally comes with entering a stage; null when there is none. */
export function langkahPindah({ lamaran, ke }: RencanaPindah): 'PANGGIL' | 'TAWARKAN' | 'CATAT_JAWABAN' | null {
  if (ke === 'INTERVIEW') return 'PANGGIL';
  if (ke === 'DITAWARI') return 'TAWARKAN';
  if (ke === 'DITERIMA' && lamaran.tahap === 'DITAWARI') return 'CATAT_JAWABAN';
  return null;
}

const LANGKAH = {
  PANGGIL: { tombol: 'Atur jadwal wawancara', teks: 'Jadwal wawancara belum dibuat.' },
  TAWARKAN: { tombol: 'Buat penawaran', teks: 'Penawaran belum dibuat.' },
  CATAT_JAWABAN: { tombol: 'Catat jawaban kandidat', teks: 'Jawaban atas penawaran belum dicatat.' },
} as const;

/** Stages cannot be moved back, so a dropped card always asks before anything is saved. */
export function PindahTahap({
  rencana,
  sibuk,
  tutup,
  pindahkan,
  jalankan,
}: {
  rencana: RencanaPindah | null;
  sibuk: boolean;
  tutup: () => void;
  pindahkan: (r: RencanaPindah) => void;
  jalankan: (r: RencanaPindah, langkah: 'PANGGIL' | 'TAWARKAN' | 'CATAT_JAWABAN') => void;
}) {
  const langkah = rencana && langkahPindah(rencana);
  return (
    <LembarBawah
      pusat
      terbuka={rencana !== null}
      tutup={tutup}
      sibuk={sibuk}
      judul={rencana ? `Pindahkan ke ${labelStatusRekrutmen(rencana.ke)}?` : 'Pindah tahap'}
      kaki={
        rencana && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={sibuk} onClick={tutup}>
              Batal
            </Button>
            <Button variant={langkah ? 'outline' : 'default'} memproses={sibuk} onClick={() => pindahkan(rencana)}>
              {langkah ? 'Pindahkan saja' : 'Pindahkan'}
            </Button>
            {langkah && (
              <Button disabled={sibuk} onClick={() => jalankan(rencana, langkah)}>
                {LANGKAH[langkah].tombol}
              </Button>
            )}
          </div>
        )
      }
    >
      {rencana && (
        <div className="flex flex-col gap-2 text-sm text-ink">
          <p>
            <strong>{rencana.lamaran.nama}</strong> pindah dari {labelStatusRekrutmen(rencana.lamaran.tahap)} ke{' '}
            {labelStatusRekrutmen(rencana.ke)}.
          </p>
          {langkah && <p>{LANGKAH[langkah].teks}</p>}
          {rencana.ke === 'DITERIMA' && rencana.lamaran.tahap !== 'DITAWARI' && (
            <p>Kandidat ini belum sampai tahap Ditawari, jadi belum ada jawaban penawaran yang tercatat.</p>
          )}
          <p className="text-steel">Kartu tidak bisa digeser kembali ke tahap sebelumnya.</p>
        </div>
      )}
    </LembarBawah>
  );
}
