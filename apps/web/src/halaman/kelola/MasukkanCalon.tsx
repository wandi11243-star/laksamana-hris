import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { BarisAnalisaCv, CalonDipindah, MetaAnalisaCv } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien, pesanError } from '../../lib/api';

/** Moves the ticked applicants in one press: into the Pipeline, or to the archive. */
export function MasukkanCalon({ ada, keArsip = false, dipilih, lowongan, awal, semua, pilihSemua, selesai }: {
  /** There are rows to tick. The outcome stays readable after the last row has gone. */
  ada: boolean;
  /** On the tab of those who do not fit yet. */
  keArsip?: boolean;
  dipilih: BarisAnalisaCv[];
  /** Where they can go: vacancies only, no CV folder. */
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
  const n = dipilih.length;
  const tanpaLowongan = dipilih.filter((b) => !b.posisi || b.kumpulan).length;

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setHasil(null);
    try {
      const calon = dipilih.map((b) => ({ lamaran_id: b.lamaran_id, berubah: b.berubah }));
      const h = keArsip
        ? await klien.post<CalonDipindah>('/hris/rekrutmen/calon/arsip', { calon })
        : await klien.post<CalonDipindah>('/hris/rekrutmen/calon/pipeline', { calon, lowongan_id: tujuan || null });
      await Promise.all(
        ['analisa-cv', 'kelola-lamaran', 'kelola-lamaran-papan', 'kelola-lowongan', 'kelola-lowongan-semua', 'lamaran', 'hris-kandidat-arsip', 'karir-ringkas'].map((k) =>
          cache.invalidateQueries({ queryKey: [k] }),
        ),
      );
      setHasil(h);
      selesai();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Calon belum bisa dipindahkan. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  const petunjuk =
    n === 0
      ? `Centang calon yang mau ${keArsip ? 'diarsipkan' : 'dimasukkan ke Pipeline'}.`
      : tanpaLowongan > 0 && !tujuan && !keArsip
        ? `${tanpaLowongan} calon belum punya lowongan. Pilih dulu mau dipindahkan ke mana.`
        : `${n} calon dipilih.${keArsip ? ' Bisa dikembalikan dari Arsip.' : ''}`;

  return (
    <div>
      {/* Always there, so ticking someone does not push the list down. */}
      {ada && (
        <div className="flex flex-col gap-3 border-b border-hairline-soft px-4 py-3 lg:flex-row lg:items-center lg:justify-between lg:px-5">
          <div className="min-w-0">
            <Checkbox isSelected={semua} onChange={pilihSemua}>
              Pilih semua di halaman ini
            </Checkbox>
            <p className="text-sm text-steel">{petunjuk}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {!keArsip && (
              <Label className="flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:gap-2">
                <span className="whitespace-nowrap">Pindahkan ke</span>
                <NativeSelect className="sm:w-60" disabled={n === 0} value={tujuan} onChange={(e) => setTujuan(e.target.value)}>
                  <option value="">Lowongan yang dilamar</option>
                  {lowongan.map((l) => <option key={l.id} value={l.id}>{l.posisi}</option>)}
                </NativeSelect>
              </Label>
            )}
            <Button className="sm:min-w-52" memproses={sibuk} disabled={n === 0 || (!keArsip && !tujuan && tanpaLowongan === n)} onClick={() => void kirim()}>
              {keArsip ? 'Pindahkan ke arsip' : 'Masukkan ke Pipeline'}
            </Button>
          </div>
        </div>
      )}
      {hasil && (
        <div role="status" className="border-b border-hairline-soft px-4 py-3 text-sm text-ink lg:px-5">
          <p className={hasil.dipindah.length > 0 ? 'text-moss-dark' : undefined}>
            {hasil.dipindah.length} calon {keArsip ? 'dipindahkan ke arsip.' : 'masuk ke Pipeline, tahap Baru.'}
          </p>
          {hasil.gagal.length > 0 && (
            <>
              <p className="mt-1 text-coral-dark">{hasil.gagal.length} belum {keArsip ? 'dipindahkan' : 'masuk'}:</p>
              <ul className="list-disc pl-5">
                {hasil.gagal.map((g) => <li key={g.lamaran_id}>{g.nama || 'Tanpa nama'}: {g.alasan}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
      {salah && <p role="alert" className="border-b border-hairline-soft px-4 py-3 text-sm text-coral-dark lg:px-5">{salah}</p>}
    </div>
  );
}
