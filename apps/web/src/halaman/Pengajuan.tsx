import { useState } from 'react';
import { useRef } from 'react';
import { ArrowsLeftRight, CalendarBlank, ClockCounterClockwise, FirstAid, Suitcase, CaretRight, TreePalm } from '@phosphor-icons/react';
import { type JenisPengajuan } from '@laksamana/api';
import { StripSaldo } from '../komponen/StripSaldo';
import { FormIzinCuti } from './pengajuan/FormIzinCuti';
import { FormUbahShift } from './pengajuan/FormUbahShift';
import { FormKoreksi } from './pengajuan/FormKoreksi';
import { DaftarPengajuan } from './pengajuan/DaftarPengajuan';

type JenisForm = JenisPengajuan | 'UBAH_SHIFT' | 'KOREKSI_ABSEN';

const JENIS: { kunci: JenisForm; label: string; keterangan: string; Ikon: typeof Suitcase; warna: string }[] = [
  { kunci: 'IZIN', label: 'Izin tidak masuk', keterangan: 'Sertakan foto bukti.', Ikon: FirstAid, warna: 'bg-sky-light text-blue-pressed' },
  { kunci: 'CUTI', label: 'Cuti', keterangan: 'Pakai jatah cuti tahunan.', Ikon: TreePalm, warna: 'bg-mint-light text-success-accent' },
  { kunci: 'PH', label: 'Libur pengganti / PH', keterangan: 'Gunakan saldo PH.', Ikon: CalendarBlank, warna: 'bg-lilac-light text-blue-pressed' },
  { kunci: 'UBAH_SHIFT', label: 'Ubah shift', keterangan: 'Ajukan perubahan jadwal.', Ikon: ArrowsLeftRight, warna: 'bg-coral-light text-coral-dark' },
  {
    kunci: 'KOREKSI_ABSEN',
    label: 'Koreksi absen',
    keterangan: 'Perbaiki jam masuk atau pulang.',
    Ikon: ClockCounterClockwise,
    warna: 'bg-teal-light text-moss-dark',
  },
];

// IZIN proof is photographed with the live camera (no file picker anywhere
// in the app): a sick note or letter is captured, JPEG 720px q0.7.
export function Pengajuan() {
  const [jenis, setJenis] = useState<JenisForm | null>(null);
  const daftarRef = useRef<HTMLDivElement | null>(null);
  const lihatPengajuan = () => {
    setJenis(null);
    requestAnimationFrame(() => daftarRef.current?.scrollIntoView({ behavior: 'smooth' }));
  };
  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">Mau mengajukan apa?</h1>
        <p className="mt-1 text-steel">Pilih jenis pengajuan.</p>
      </header>
      <StripSaldo />

      <section aria-label="Pilih jenis pengajuan">
        <div role="group" aria-label="Jenis pengajuan" className="flex flex-col gap-2">
          {JENIS.map(({ kunci, label, keterangan, Ikon, warna }) => (
            <button
              key={kunci}
              type="button"
              onClick={() => {
                setJenis(kunci);
              }}
              aria-pressed={jenis === kunci}
              aria-label={kunci === 'PH' ? 'Libur pengganti' : label}
              className="flex min-h-[88px] items-center gap-3 rounded-2xl border border-hairline bg-canvas px-4 py-3 text-left"
            >
              <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${warna}`}><Ikon size={28} weight="duotone" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">{label}</span>
                <span className="block text-sm text-steel">{keterangan}</span>
              </span>
              <CaretRight size={22} className="shrink-0 text-steel" aria-hidden />
            </button>
          ))}
        </div>
      </section>

      {jenis !== null && ['IZIN', 'CUTI', 'PH'].includes(jenis) && (
        <FormIzinCuti key={jenis} jenis={jenis as JenisPengajuan} lihatPengajuan={lihatPengajuan} />
      )}
      {jenis === 'UBAH_SHIFT' && <FormUbahShift key={jenis} lihatPengajuan={lihatPengajuan} />}
      {jenis === 'KOREKSI_ABSEN' && <FormKoreksi key={jenis} lihatPengajuan={lihatPengajuan} />}
      <div ref={daftarRef}>
        <DaftarPengajuan />
      </div>
    </div>
  );
}

