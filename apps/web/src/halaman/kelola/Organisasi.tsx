import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DaftarDivisi } from './organisasi/DaftarDivisi';
import { DetailDivisi } from './organisasi/DetailDivisi';
import { DetailJabatan } from './organisasi/DetailJabatan';
import { TanggaJabatan } from './organisasi/TanggaJabatan';
import { KUNCI, type Fokus } from './organisasi/kontrak';

// Organisasi (mockups 01–05): one page for the org chart, Divisi and
// Jabatan. The chart is the focus; the left column picks a Divisi or a
// Jabatan to highlight, the right panel shows whatever is focused.
export function Organisasi() {
  const qc = useQueryClient();
  const [fokus, setFokus] = useState<Fokus>(null);
  const berubah = () => {
    for (const k of Object.values(KUNCI)) void qc.invalidateQueries({ queryKey: k });
  };
  const tutup = () => setFokus(null);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[28px] font-medium tracking-tight text-ink">Organisasi</h1>
        <p className="mt-1 text-sm text-steel">Struktur tim, divisi, dan jabatan</p>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[18rem_minmax(0,1fr)_22rem]">
        <aside aria-label="Divisi dan jabatan" className="flex flex-col gap-4">
          <DaftarDivisi
            terpilih={fokus?.jenis === 'divisi' ? fokus.divisiId : null}
            pilih={(id) => setFokus(id === null ? null : { jenis: 'divisi', divisiId: id })}
            berubah={berubah}
          />
          <TanggaJabatan
            terpilih={fokus?.jenis === 'jabatan' ? fokus.jabatanId : null}
            pilih={(j) => setFokus(j === null ? null : { jenis: 'jabatan', jabatanId: j.id, nama: j.nama })}
            berubah={berubah}
          />
        </aside>
        <section aria-label="Bagan struktur" className="min-h-[36rem] rounded-2xl border border-hairline bg-surface" />
        {fokus !== null && (
          <aside aria-label="Detail" className="flex flex-col gap-4">
            {fokus.jenis === 'divisi' && (
              <DetailDivisi
                divisiId={fokus.divisiId}
                tutup={tutup}
                berubah={berubah}
                pilihOrang={(userId) => setFokus({ jenis: 'orang', userId })}
              />
            )}
            {fokus.jenis === 'jabatan' && <DetailJabatan jabatanId={fokus.jabatanId} tutup={tutup} berubah={berubah} />}
          </aside>
        )}
      </div>
    </div>
  );
}
