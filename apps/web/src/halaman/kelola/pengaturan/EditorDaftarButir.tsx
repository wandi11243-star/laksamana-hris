import type { ChangeEvent } from 'react';
import { buttonVariants } from '@/komponen/ui/button';

export type ButirDaftar = { teks: string; sub: string[] };

type Props = {
  label: string;
  nilai: ButirDaftar[];
  ubah: (nilai: ButirDaftar[]) => void;
  sibuk?: boolean;
};

export function EditorDaftarButir({ label, nilai, ubah, sibuk = false }: Props) {
  const ubahButir = (index: number, patch: Partial<ButirDaftar>) => {
    ubah(nilai.map((butir, i) => i === index ? { ...butir, ...patch } : butir));
  };
  const pindah = (index: number, arah: -1 | 1) => {
    const tujuan = index + arah;
    if (tujuan < 0 || tujuan >= nilai.length) return;
    const berikut = [...nilai];
    const aktif = berikut[index];
    const target = berikut[tujuan];
    if (!aktif || !target) return;
    berikut[index] = target;
    berikut[tujuan] = aktif;
    ubah(berikut);
  };

  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">{label}</legend>
      {nilai.map((butir, index) => (
        <div key={index} className="grid gap-2 rounded-xl border border-hairline p-3">
          <div className="flex items-start gap-2">
            <span className="pt-3 text-sm font-medium">{index + 1}.</span>
            <textarea
              aria-label={`${label} butir ${index + 1}`}
              rows={2}
              value={butir.teks}
              onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
                ubahButir(index, { teks: event.target.value })
              }
              className="min-h-20 min-w-0 flex-1 resize-y rounded-lg border border-hairline bg-canvas p-3 [field-sizing:content]"
            />
          </div>
          <ol className="ml-8 grid gap-2">
            {butir.sub.map((teks, subIndex) => (
              <li key={subIndex} className="flex items-center gap-2">
                <span className="text-sm">{String.fromCharCode(97 + subIndex)}.</span>
                <input
                  aria-label={`${label} butir ${index + 1} sub-butir ${subIndex + 1}`}
                  value={teks}
                  onChange={(event) => {
                    const sub = [...butir.sub];
                    sub[subIndex] = event.target.value;
                    ubahButir(index, { sub });
                  }}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3"
                />
                <button
                  type="button"
                  aria-label={`Hapus sub-butir ${subIndex + 1} pada ${label} butir ${index + 1}`}
                  disabled={sibuk}
                  onClick={() => ubahButir(index, {
                    sub: butir.sub.filter((_, i) => i !== subIndex),
                  })}
                  className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
                >Hapus</button>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={sibuk}
              onClick={() => ubahButir(index, { sub: [...butir.sub, ''] })}
              className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
            >+ Sub-butir</button>
            <button
              type="button"
              aria-label={`Naikkan ${label} butir ${index + 1}`}
              disabled={sibuk || index === 0}
              onClick={() => pindah(index, -1)}
              className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
            >Naik</button>
            <button
              type="button"
              aria-label={`Turunkan ${label} butir ${index + 1}`}
              disabled={sibuk || index === nilai.length - 1}
              onClick={() => pindah(index, 1)}
              className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
            >Turun</button>
            <button
              type="button"
              disabled={sibuk}
              onClick={() => ubah(nilai.filter((_, i) => i !== index))}
              className={`${buttonVariants({ variant: 'bahaya', size: 'sm' })}`}
            >Hapus butir</button>
          </div>
        </div>
      ))}
      <button
        type="button"
        disabled={sibuk}
        onClick={() => ubah([...nilai, { teks: '', sub: [] }])}
        className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`}
      >+ Butir</button>
    </fieldset>
  );
}
