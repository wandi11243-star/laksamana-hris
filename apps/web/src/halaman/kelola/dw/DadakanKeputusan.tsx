import { useState } from 'react';
import type { DwDadakanBaris } from '@laksamana/api';
import { useDw } from '../../../lib/dw';
import { tolakDadakan } from '../../../lib/dw-dadakan';
import { SheetPutus } from './SheetPutus';
import { SheetSahkan } from './SheetSahkan';
import { TabDadakan } from './TabDadakan';

// The dadakan queue with its decisions, for Kotak keputusan.
export function DadakanKeputusan({ selesai }: { selesai: () => void }) {
  const dw = useDw();
  const [sahkan, setSahkan] = useState<DwDadakanBaris | null>(null);
  const [tolak, setTolak] = useState<DwDadakanBaris | null>(null);
  const beres = () => {
    setSahkan(null);
    setTolak(null);
    selesai();
  };
  if (!dw.data) return null;
  return (
    <section aria-label="DW tanpa jadwal">
      <TabDadakan sahkan={setSahkan} tolak={setTolak} />
      <SheetSahkan baris={sahkan} data={dw.data} tutup={() => setSahkan(null)} selesai={beres} />
      <SheetPutus
        terbuka={tolak !== null}
        tutup={() => setTolak(null)}
        judul="Tolak DW dadakan"
        teksKirim="Tolak"
        notaWajib
        petunjuk="Hari ini tidak dibayar. DW melihat catatanmu di jadwalnya."
        kirim={async (nota) => {
          if (!tolak) return;
          await tolakDadakan({ dw_id: tolak.dw_id, tgl: tolak.tgl, catatan: nota });
          beres();
        }}
      />
    </section>
  );
}
