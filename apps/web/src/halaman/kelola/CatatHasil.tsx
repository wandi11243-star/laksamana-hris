import { useState } from 'react';
import type { Wawancara } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { ApiError, klien, pesanError } from '../../lib/api';
import { LembarBawah } from '../../komponen/LembarBawah';

type Kesimpulan = 'LANJUT' | 'PERTIMBANGKAN' | 'TIDAK';

export function CatatHasil({
  jadwal,
  nama,
  terbuka,
  tutup,
  tersimpan,
  jadwalkanUlang,
  tolak,
  tawarkan,
}: {
  jadwal: Wawancara;
  nama: string;
  terbuka: boolean;
  tutup: () => void;
  tersimpan: () => void;
  jadwalkanUlang: () => void;
  tolak: (alasan: string) => void;
  tawarkan: () => void;
}) {
  const [datang, setDatang] = useState(true);
  const [kriteria, setKriteria] = useState(
    (jadwal.kriteria ?? []).map(({ label, skor }) => ({ label, skor })),
  );
  const [catatan, setCatatan] = useState(jadwal.catatan ?? '');
  const [kesimpulan, setKesimpulan] = useState<Kesimpulan>('LANJUT');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const mulai = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(jadwal.mulai_at));

  const simpan = async (pilihan: 'ULANG' | 'TOLAK' | 'BIASA') => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/wawancara/${jadwal.id}/hasil`, {
        datang,
        ...(datang ? { kriteria, catatan, kesimpulan } : {}),
        berubah: jadwal.berubah,
      });
      tersimpan();
      tutup();
      if (datang && kesimpulan === 'LANJUT') tawarkan();
      if (!datang && pilihan === 'ULANG') jadwalkanUlang();
      if (!datang && pilihan === 'TOLAK') tolak('Tidak datang wawancara');
      if (datang && kesimpulan === 'TIDAK') tolak('Tidak sesuai kebutuhan');
    } catch (error) {
      setSalah(
        error instanceof ApiError
          ? pesanError(error.code, error.message)
          : 'Hasil belum bisa disimpan.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const labelSimpan = kesimpulan === 'LANJUT'
    ? 'Simpan & tawarkan'
    : kesimpulan === 'TIDAK'
      ? 'Simpan & tolak'
      : 'Simpan';

  return (
    <LembarBawah
      terbuka={terbuka}
      tutup={tutup}
      judul={`Catat hasil · ${nama}`}
      pusat
      ukuran="lebar"
      sibuk={sibuk}
    >
      <div className="flex flex-col gap-4 p-4">
        <p className="text-sm text-steel">
          {jadwal.jenis === 'WAWANCARA' ? 'Wawancara' : 'Coba kerja'} · {mulai}
        </p>
        <fieldset className="flex gap-2">
          <legend className="mb-2 text-sm font-medium">Datang?</legend>
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={datang === value}
              onClick={() => setDatang(value)}
              className="min-h-11 rounded-field border border-hairline px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {value ? 'Ya' : 'Tidak datang'}
            </button>
          ))}
        </fieldset>
        {datang ? (
          <>
            <div className="flex flex-col gap-3">
              {kriteria.map((item, index) => (
                <fieldset key={item.label}>
                  <legend className="mb-1 text-sm font-medium">{item.label}</legend>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((skor) => (
                      <button
                        key={skor}
                        type="button"
                        aria-label={`${item.label} ${skor} dari 5`}
                        aria-pressed={item.skor === skor}
                        onClick={() => setKriteria((list) => list.map((value, i) => i === index ? { ...value, skor } : value))}
                        className={`min-h-11 min-w-11 text-xl focus-visible:outline focus-visible:outline-2 ${item.skor !== null && item.skor >= skor ? 'text-yellow-dark' : 'text-steel'}`}
                      >
                        {item.skor !== null && item.skor >= skor ? '★' : '☆'}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
            <label className="grid gap-1 text-sm">Catatan<textarea rows={3} value={catatan} onChange={(event) => setCatatan(event.target.value)} className="rounded-xl border border-hairline bg-canvas p-3" /></label>
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-2 text-sm font-medium">Kesimpulan</legend>
              {([
                ['LANJUT', 'Lanjut'],
                ['PERTIMBANGKAN', 'Pertimbangkan'],
                ['TIDAK', 'Tidak lanjut'],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={kesimpulan === value} onClick={() => setKesimpulan(value)} className="min-h-11 rounded-field border border-hairline px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground">{label}</button>
              ))}
            </fieldset>
            <Button disabled={sibuk} onClick={() => void simpan('BIASA')}>{labelSimpan}</Button>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <Button disabled={sibuk} onClick={() => void simpan('ULANG')}>Simpan &amp; jadwalkan ulang</Button>
            <Button variant="outline" disabled={sibuk} onClick={() => void simpan('TOLAK')}>Simpan &amp; tolak</Button>
          </div>
        )}
        {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
