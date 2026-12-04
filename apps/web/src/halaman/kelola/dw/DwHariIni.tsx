import { useState } from 'react';
import { ChatCircle } from '@phosphor-icons/react';
import type { DwAjuan, DwOverview } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { barisDivisiku, bolehKonfirmasiDw, labelDivisiDw, namaDw, pesanWaDw, tautanWa } from '../../../lib/dw';
import { hariIniWib } from '../../../lib/tanggal-wib';
import { HadirDwLencana, SumberHadirDw } from './lencana';
import { SheetShift } from './SheetShift';

// Today's approved DW shifts of the head's divisions, on the crew screen:
// who really came, who came instead, and a WhatsApp nudge. The gate is the
// API's: HRD or the head of the row's division. No money is shown here.
export function DwHariIni({ data, selesai }: { data: DwOverview; selesai: (pesan: string) => void }) {
  const [shift, setShift] = useState<{ mode: 'hadir' | 'ganti'; a: DwAjuan; awal?: string } | null>(null);
  const hari = hariIniWib();
  const { peran, pekerja } = data;
  const baris = data.ajuan
    .filter((a) => a.tgl === hari && a.status === 'DISETUJUI' && barisDivisiku(a.divisi, peran))
    .sort((a, b) => a.m.localeCompare(b.m));
  if (baris.length === 0) return null;

  return (
    <section aria-label="DW hari ini" className={cardVariants()}>
      <CardTitle>DW hari ini</CardTitle>
      <p className="mt-1 text-sm text-steel">Catat siapa yang benar-benar datang. Bila ada yang tidak hadir, catat penggantinya.</p>
      <ul className="mt-4 flex flex-col gap-3">
        {baris.map((a) => {
          const orang = pekerja.find((p) => p.id === a.dwId);
          const nama = namaDw(pekerja, a.dwId);
          const boleh = bolehKonfirmasiDw(a, peran);
          const wa = peran.lihat === 1 ? tautanWa(orang?.hp) : '';
          return (
            <li key={a.id} className={`${cardVariants()} flex flex-col gap-2`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-ink text-lg font-bold lg:text-xl">{nama}</h2>
                  <p className="text-sm text-steel">{a.m}–{a.s} · {labelDivisiDw(a.divisi)}{a.posisi ? ` · ${a.posisi}` : ''}</p>
                </div>
                <HadirDwLencana hadir={a.hadir} />
              </div>
              <SumberHadirDw a={a} />
              {a.hadirNota !== '' && <p className="text-sm text-slate">Catatan: {a.hadirNota}</p>}
              {boleh && (
                <div className="flex flex-wrap gap-2">
                  {(['HADIR', 'TELAT', 'ALFA'] as const).map((h) => (
                    <Button key={h} size="sm" variant={a.hadir === h ? 'default' : 'outline'} onClick={() => setShift({ mode: 'hadir', a, awal: h })}>
                      {h === 'HADIR' ? 'Hadir' : h === 'TELAT' ? 'Telat' : 'Alfa'}
                    </Button>
                  ))}
                  <Button size="sm" variant="outline" onClick={() => setShift({ mode: 'ganti', a })}>Ganti orang</Button>
                  {wa !== '' && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={`${wa}?text=${encodeURIComponent(pesanWaDw(nama, a))}`} target="_blank" rel="noopener noreferrer">
                        <ChatCircle size={16} aria-hidden />WhatsApp
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <SheetShift
        mode={shift?.mode ?? 'hadir'}
        ajuan={shift?.a ?? null}
        awalHadir={shift?.awal}
        pekerja={pekerja}
        tutup={() => setShift(null)}
        selesai={(pesan) => {
          setShift(null);
          selesai(pesan);
        }}
      />
    </section>
  );
}
