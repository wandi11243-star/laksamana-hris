import { useState } from 'react';
import { pesanError, type Pelanggaran } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { akhirBulan } from '../../lib/tanggal-wib';
import { StatusAsync } from '../../komponen/StatusAsync';
import { PilihPengguna } from '../../komponen/PilihPengguna';

function bulanIni(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// HR discipline: violation records + void. Never hard-deleted server-side.
export function Disiplin() {
  const [bulan, setBulan] = useState(bulanIni());
  const daftar = useQueryAman(['kelola-disiplin', bulan], () =>
    klien.get<Pelanggaran[]>(`/hris/pelanggaran?dari=${bulan}-01&sampai=${akhirBulan(bulan)}`),
  );
  const [user, setUser] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [tingkat, setTingkat] = useState('RINGAN');
  const [keterangan, setKeterangan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const simpan = async () => {
    if (user === '' || tanggal === '') {
      setSalah('Pilih orang dan tanggal.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/pelanggaran', {
        user, tanggal, tingkat, keterangan: keterangan.trim(),
      });
      setUser('');
      setTanggal('');
      setKeterangan('');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan pelanggaran.');
    } finally {
      setSibuk(false);
    }
  };

  const batal = async (id: string) => {
    setSalah('');
    try {
      await klien.post(`/hris/pelanggaran/${id}/batal`, {});
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Disiplin</h1>
      <Label className="max-w-48">
        Bulan
        <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
      </Label>

      <section aria-label="Catat pelanggaran" className={cardVariants()}>
        <CardTitle>Catat pelanggaran</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <PilihPengguna nilai={user} ubah={setUser} label="Orang" />
          <Label>
            Tanggal
            <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <Label>
            Tingkat
            <NativeSelect value={tingkat} onChange={(e) => setTingkat(e.target.value)}>
              <option value="RINGAN">Ringan</option>
              <option value="SEDANG">Sedang</option>
              <option value="BERAT">Berat</option>
            </NativeSelect>
          </Label>
          <Label>
            Keterangan
            <Input value={keterangan} onChange={(e) => setKeterangan(e.target.value)} />
          </Label>
        </CardContent>
        {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
        <Button onClick={() => void simpan()} disabled={sibuk} className="mt-3">
          {sibuk ? 'Menyimpan…' : 'Simpan pelanggaran'}
        </Button>
      </section>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat pelanggaran.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Tidak ada pelanggaran bulan ini.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((p) => (
            <li key={p.id} className={cardVariants()}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{p.nama} · {p.tingkat}</p>
                <span className="text-xs text-steel">{p.status}</span>
              </div>
              <p className="text-xs text-steel">{p.tanggal}{p.keterangan !== '' ? ` · ${p.keterangan}` : ''}</p>
              {p.status === 'AKTIF' && (
                <Button variant="bahaya" onClick={() => void batal(p.id)} className="mt-2">
                  Batalkan
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
