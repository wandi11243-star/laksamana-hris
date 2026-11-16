import { useState } from 'react';
import { pesanError, type KalenderHari } from '@laksamana/api';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { cn } from '@/lib/utils';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { StatusAsync } from '../../komponen/StatusAsync';
import { labelJenisKalender } from '../../lib/delegasi';
import { ImporLibur } from './ImporLibur';

// HR holiday calendar: add/remove days, or import a list (ImporLibur).
export function KalenderKelola() {
  const queryClient = useQueryClient();
  const [tahun, setTahun] = useState(String(new Date().getFullYear()));
  const today = useToday();
  const daftar = useQueryAman(['kelola-kalender', tahun], () =>
    klien.get<KalenderHari[]>(`/hris/calendar?dari=${tahun}-01-01&sampai=${tahun}-12-31`),
  );
  const [tanggal, setTanggal] = useState('');
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('NASIONAL');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [impor, setImpor] = useState(false);
  const [hasilImpor, setHasilImpor] = useState('');

  const tambah = async () => {
    if (tanggal === '' || nama.trim() === '') {
      setSalah('Isi tanggal dan nama hari libur.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/calendar', { tanggal, nama: nama.trim(), jenis });
      setTanggal('');
      setNama('');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menambah hari libur.');
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async (id: string) => {
    setSalah('');
    try {
      await klien.del(`/hris/calendar/${id}`);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Kalender libur</h1>
        {today.data?.lingkup === 'semua' && (
          <Button
            variant="outline"
            onClick={() => {
              setHasilImpor('');
              setImpor(true);
            }}
          >
            Impor libur
          </Button>
        )}
      </div>
      {hasilImpor && <p role="status" className="text-sm font-medium text-moss-dark">{hasilImpor}</p>}
      <Label className="max-w-48">
        Tahun
        <Input type="number" value={tahun} onChange={(e) => setTahun(e.target.value)} />
      </Label>

      <section aria-label="Tambah hari libur" className={cardVariants()}>
        <CardTitle>Tambah hari libur</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Tanggal
            <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} />
          </Label>
          <Label>
            Jenis
            <NativeSelect value={jenis} onChange={(e) => setJenis(e.target.value)}>
              <option value="NASIONAL">Nasional</option>
              <option value="PERUSAHAAN">Perusahaan</option>
              <option value="CUTI_BERSAMA">Cuti bersama</option>
            </NativeSelect>
            {jenis === 'CUTI_BERSAMA' && (
              <span className="mt-1 block text-xs font-normal text-steel">
                Staf kantor libur tanpa memotong saldo cuti; kru shift tetap hari kerja biasa, tanpa PH.
              </span>
            )}
          </Label>
        </CardContent>
        {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
        <Button onClick={() => void tambah()} disabled={sibuk} className="mt-3">
          {sibuk ? 'Menyimpan…' : 'Tambah hari libur'}
        </Button>
      </section>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat kalender.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada hari libur tahun ini.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((h) => (
            <li key={h.id} className={cn(cardVariants(), 'flex items-center justify-between gap-2')}>
              <div>
                <p className="text-sm font-semibold text-ink">{h.tanggal} · {h.nama}</p>
                <p className="text-xs text-steel">{labelJenisKalender(h.jenis)}</p>
              </div>
              <Button variant="bahaya" onClick={() => void hapus(h.id)} aria-label={`Hapus ${h.nama}`}>
                Hapus
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ImporLibur
        terbuka={impor}
        tutup={() => setImpor(false)}
        selesai={(hasil) => {
          setHasilImpor(`${hasil.dibuat} libur baru, ${hasil.diperbarui} diperbarui`);
          setImpor(false);
          void queryClient.invalidateQueries({ queryKey: ['kelola-kalender'] });
          void queryClient.invalidateQueries({ queryKey: ['kelola-kalender-impor'] });
        }}
      />
    </div>
  );
}
