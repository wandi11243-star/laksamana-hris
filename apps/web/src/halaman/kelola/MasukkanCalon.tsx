import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { BarisAnalisaCv, CalonDipindah, MetaAnalisaCv } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien, pesanError } from '../../lib/api';

/** Files the ticked applicants into the Pipeline in one press. */
export function MasukkanCalon({ ada, dipilih, lowongan, awal, semua, pilihSemua, selesai }: {
  /** There are rows to tick. The outcome stays readable after the last row has gone. */
  ada: boolean;
  dipilih: BarisAnalisaCv[];
  lowongan: MetaAnalisaCv['lowongan'];
  /** The vacancy the list is filtered by. */
  awal: string;
  semua: boolean;
  pilihSemua: (ya: boolean) => void;
  selesai: () => void;
}) {
  const cache = useQueryClient();
  const [tujuan, setTujuan] = useState(awal);
  const [sibuk, setSibuk] = useState(false);
  const [hasil, setHasil] = useState<CalonDipindah | null>(null);
  const [salah, setSalah] = useState('');
  const tanpaLowongan = dipilih.filter((b) => !b.posisi).length;

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setHasil(null);
    try {
      const h = await klien.post<CalonDipindah>('/hris/rekrutmen/calon/pipeline', {
        calon: dipilih.map((b) => ({ lamaran_id: b.lamaran_id, berubah: b.berubah })),
        lowongan_id: tujuan || null,
      });
      await Promise.all(
        ['analisa-cv', 'kelola-lamaran', 'kelola-lamaran-papan', 'kelola-lowongan', 'kelola-lowongan-semua', 'lamaran', 'hris-kandidat-arsip', 'karir-ringkas'].map((k) =>
          cache.invalidateQueries({ queryKey: [k] }),
        ),
      );
      setHasil(h);
      selesai();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Calon belum bisa dimasukkan. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {ada && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <Checkbox isSelected={semua} onChange={pilihSemua}>
            Pilih semua di halaman ini
          </Checkbox>
          {dipilih.length > 0 && (
            <>
              <label className="grid min-w-0 gap-1 text-sm font-medium sm:w-64">
                Masukkan ke
                <NativeSelect value={tujuan} onChange={(e) => setTujuan(e.target.value)}>
                  <option value="">Lowongan yang dilamar</option>
                  {lowongan.map((l) => <option key={l.id} value={l.id}>{l.posisi}</option>)}
                </NativeSelect>
              </label>
              <Button memproses={sibuk} onClick={() => void kirim()}>
                Masukkan {dipilih.length} calon ke Pipeline
              </Button>
            </>
          )}
        </div>
      )}
      {tanpaLowongan > 0 && !tujuan && (
        <p className="text-sm text-steel">{tanpaLowongan} calon belum punya lowongan. Pilih lowongan tujuannya supaya ikut masuk.</p>
      )}
      {hasil && (
        <div role="status" className="text-sm text-ink">
          <p className={hasil.dipindah.length > 0 ? 'text-moss-dark' : undefined}>{hasil.dipindah.length} calon masuk ke Pipeline, tahap Baru.</p>
          {hasil.gagal.length > 0 && (
            <>
              <p className="mt-1 text-coral-dark">{hasil.gagal.length} belum masuk:</p>
              <ul className="list-disc pl-5">
                {hasil.gagal.map((g) => <li key={g.lamaran_id}>{g.nama || 'Tanpa nama'}: {g.alasan}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
      {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
    </div>
  );
}
