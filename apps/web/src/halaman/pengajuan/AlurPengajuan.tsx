import { CaretLeft, Check } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

export type LangkahPengajuan = 1 | 2 | 3;

export function AlurPengajuan({
  judul,
  kembali,
  langkah,
  keLangkah,
  lanjut,
  labelLanjut = 'Lanjut',
  children,
}: {
  judul: string;
  kembali: () => void;
  langkah: LangkahPengajuan;
  keLangkah: (nomor: LangkahPengajuan) => void;
  lanjut?: () => void;
  labelLanjut?: string;
  children: ReactNode;
}) {
  const namaLangkah = ['Tanggal', 'Detail', 'Tinjau'];
  const mundur = () => langkah > 1 ? keLangkah((langkah - 1) as LangkahPengajuan) : kembali();
  return (
    <section aria-label="Alur pengajuan" className="flex flex-col gap-4 pb-24">
      <header className="flex items-center gap-3">
        <button type="button" aria-label="Kembali" onClick={mundur} className="grid size-11 place-items-center rounded-full text-ink hover:bg-surface">
          <CaretLeft size={24} aria-hidden />
        </button>
        <h1 className="judul-halaman text-ink">{judul}</h1>
      </header>
      <ol aria-label="Langkah pengajuan" className="flex items-start">
        {namaLangkah.map((nama, indeks) => {
          const nomor = (indeks + 1) as LangkahPengajuan;
          const aktif = langkah === nomor;
          const selesai = langkah > nomor;
          return (
            <li key={nama} className="flex flex-1 flex-col items-center gap-1 text-center">
              <button
                type="button"
                aria-current={aktif ? 'step' : undefined}
                aria-label={nama}
                disabled={!selesai}
                onClick={() => keLangkah(nomor)}
                className={`grid size-11 place-items-center rounded-full font-semibold ${aktif ? 'bg-gold-soft text-gold-deep' : selesai ? 'bg-teal-light text-moss-dark' : 'bg-surface text-steel'}`}
              >
                {selesai ? <Check size={18} weight="bold" aria-hidden /> : nomor}
              </button>
              <span className={aktif ? 'text-sm font-semibold text-ink' : 'text-sm text-steel'}>{nama}</span>
            </li>
          );
        })}
      </ol>
      {children}
      {lanjut && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-hairline bg-canvas px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:px-0 md:py-0">
          <button type="button" onClick={lanjut} className="min-h-12 w-full rounded-field bg-primary px-6 py-3 font-semibold text-on-primary shadow-md shadow-gold/25">
            {labelLanjut}
          </button>
        </div>
      )}
    </section>
  );
}
