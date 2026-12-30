import { Plus } from '@phosphor-icons/react';
import type { Lowongan } from '@laksamana/api';
import { useSearchParams } from 'react-router';
import { LembarBawah } from '@/komponen/LembarBawah';
import { Button } from '@/komponen/ui/button';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { ScanCv } from './ScanCv';
import { TambahLamaran } from './TambahLamaran';

export function TambahCalon({ disabled }: { disabled: boolean }) {
  const [params, setParams] = useSearchParams();
  const mode = params.get('tambah');
  const lowongan = useQueryAman(['kelola-lowongan-semua'], () => klien.get<Lowongan[]>('/hris/lowongan?tutup=1'), {
    enabled: mode === 'manual',
  });
  const buka = (tujuan?: string) => {
    const next = new URLSearchParams(params);
    if (tujuan) next.set('tambah', tujuan);
    else next.delete('tambah');
    setParams(next, { replace: true });
  };

  return (
    <>
      <Button disabled={disabled} onClick={() => buka('pilih')}>
        <Plus aria-hidden size={18} /> Tambah calon
      </Button>
      <LembarBawah
        terbuka={mode === 'pilih' || mode === 'unggah'}
        tutup={() => buka()}
        pusat
        ukuran={mode === 'unggah' ? 'lebar' : 'ringkas'}
        judul={mode === 'unggah' ? 'Unggah CV' : 'Tambah calon'}
      >
        <div className="flex flex-col gap-3 p-4">
          {mode === 'unggah' ? <ScanCv keDaftarCalon /> : (
            <>
              <Button onClick={() => buka('unggah')}>Unggah CV</Button>
              <Button variant="outline" onClick={() => buka('manual')}>Isi manual</Button>
            </>
          )}
        </div>
      </LembarBawah>
      {mode === 'manual' && (
        <TambahLamaran
          terbuka
          keDaftarCalon
          lowonganId=""
          lowonganPilihan={(lowongan.data ?? []).filter((l) => l.status !== 'TUTUP')}
          tutup={() => buka()}
          selesai={() => buka()}
        />
      )}
    </>
  );
}
