import { useRef, type KeyboardEvent } from 'react';
import type { KalenderHari } from '@laksamana/api';
import { labelJenisKalender } from '../../lib/delegasi';

// Tint per holiday type, dark text on a light tint (AA). Shared by the
// calendar cells, the list chips and the legend so one colour means one type.
export const WARNA_JENIS: Record<string, string> = {
  NASIONAL: 'bg-coral-light text-coral-dark',
  CUTI_BERSAMA: 'bg-yellow-light text-yellow-dark',
  PERUSAHAAN: 'bg-sky-light text-blue-pressed',
};

export function warnaJenis(jenis: string): string {
  return WARNA_JENIS[jenis] ?? 'bg-sky-light text-blue-pressed';
}

export function isoLokal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dariIso(iso: string): Date {
  const [t = 0, b = 1, h = 1] = iso.split('-').map(Number);
  return new Date(t, b - 1, h);
}

const fmtPanjang = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export function tanggalPanjang(iso: string): string {
  return fmtPanjang.format(dariIso(iso));
}

const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const fmtBulan = new Intl.DateTimeFormat('id-ID', { month: 'long' });

function geser(iso: string, hari: number): string {
  const d = dariIso(iso);
  d.setDate(d.getDate() + hari);
  return isoLokal(d);
}

function geserBulan(iso: string, bulan: number): string {
  const d = dariIso(iso);
  const target = new Date(d.getFullYear(), d.getMonth() + bulan, 1);
  const akhir = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return isoLokal(new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), akhir)));
}

// Twelve month grids for one year. One roving tab stop for the whole year:
// arrows move by day/week, PageUp/PageDown by month, so keyboard users do
// not tab through 365 buttons. Enter/Space (native button) opens the day.
export function KalenderTahun({
  tahun,
  libur,
  hariIni,
  aktif,
  setAktif,
  pilih,
}: {
  tahun: number;
  libur: Map<string, KalenderHari>;
  hariIni: string;
  aktif: string;
  setAktif: (iso: string) => void;
  pilih: (iso: string) => void;
}) {
  const akar = useRef<HTMLDivElement>(null);

  const pindah = (e: KeyboardEvent<HTMLButtonElement>, iso: string) => {
    const langkah: Record<string, () => string> = {
      ArrowLeft: () => geser(iso, -1),
      ArrowRight: () => geser(iso, 1),
      ArrowUp: () => geser(iso, -7),
      ArrowDown: () => geser(iso, 7),
      PageUp: () => geserBulan(iso, -1),
      PageDown: () => geserBulan(iso, 1),
    };
    const hitung = langkah[e.key];
    if (!hitung) return;
    e.preventDefault();
    const tujuan = hitung();
    if (!tujuan.startsWith(`${tahun}-`)) return;
    setAktif(tujuan);
    akar.current?.querySelector<HTMLButtonElement>(`[data-tanggal="${tujuan}"]`)?.focus();
  };

  return (
    <div ref={akar} className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 12 }, (_, bulan) => {
        const awal = new Date(tahun, bulan, 1);
        const jumlah = new Date(tahun, bulan + 1, 0).getDate();
        const geserAwal = (awal.getDay() + 6) % 7; // Monday-first
        const namaBulan = fmtBulan.format(awal);
        return (
          <section key={bulan} aria-label={`${namaBulan} ${tahun}`}>
            <h3 className="mb-1 text-sm font-semibold capitalize text-ink">{namaBulan}</h3>
            <div className="grid grid-cols-7 text-center">
              {HARI.map((h, i) => (
                <span key={h} aria-hidden className={`py-1 text-[12.5px] ${i >= 5 ? 'text-steel' : 'text-slate'}`}>{h}</span>
              ))}
              {Array.from({ length: geserAwal }, (_, i) => <span key={`k${i}`} aria-hidden />)}
              {Array.from({ length: jumlah }, (_, i) => {
                const iso = isoLokal(new Date(tahun, bulan, i + 1));
                const h = libur.get(iso);
                const akhirPekan = (geserAwal + i) % 7 >= 5;
                const warna = h ? `${warnaJenis(h.jenis)} font-semibold` : akhirPekan ? 'text-steel hover:bg-surface' : 'text-ink hover:bg-surface';
                return (
                  <button
                    key={iso}
                    type="button"
                    data-tanggal={iso}
                    tabIndex={iso === aktif ? 0 : -1}
                    aria-label={`${tanggalPanjang(iso)}${h ? `, ${h.nama}, ${labelJenisKalender(h.jenis)}` : ''}`}
                    aria-current={iso === hariIni ? 'date' : undefined}
                    onKeyDown={(e) => pindah(e, iso)}
                    onFocus={() => setAktif(iso)}
                    onClick={() => pilih(iso)}
                    className={`m-px grid aspect-square min-h-9 place-items-center rounded-lg text-[13px] tabular-nums ${warna} ${iso === hariIni ? 'ring-2 ring-gold ring-inset' : ''}`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
