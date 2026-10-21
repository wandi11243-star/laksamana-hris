import { useState } from 'react';
import { pesanError, type Tiket } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardTitle } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ApiError, klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { StatusAsync } from '../komponen/StatusAsync';

export function TiketLayar() {
  const daftar = useQueryAman(['tiket'], () => klien.get<Tiket[]>('/hris/coordination'));
  const [judul, setJudul] = useState('');
  const [tujuan, setTujuan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kirim = async () => {
    if (judul.trim() === '' || tujuan.trim() === '') {
      setSalah('Isi judul dan divisi tujuan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/coordination', { judul: judul.trim(), keDivisi: tujuan.trim() });
      setJudul('');
      setTujuan('');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membuat tiket.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Tiket</h1>
      <Card asChild>
        <section aria-label="Buat tiket">
          <CardTitle>Buat tiket</CardTitle>
          <CardContent className="flex flex-col gap-3">
            <Label>
              Judul
              <Input value={judul} onChange={(e) => setJudul(e.target.value)} />
            </Label>
            <Label>
              Divisi tujuan
              <Input value={tujuan} onChange={(e) => setTujuan(e.target.value)} placeholder="Contoh: dapur" />
            </Label>
            {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
            <Button onClick={() => void kirim()} disabled={sibuk}>
              {sibuk ? 'Mengirim…' : 'Kirim tiket'}
            </Button>
          </CardContent>
        </section>
      </Card>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat tiket.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : daftar.data.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada tiket.</p>
        </Card>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline-soft rounded-2xl border border-hairline-soft bg-canvas px-4 py-1">
          {daftar.data.map((t) => (
            <li key={t.id} className="py-3 first:pt-2 last:pb-2">
              <p className="text-sm font-semibold text-ink">{t.judul}</p>
              <p className="text-xs text-steel">{t.dariDivisi} ke {t.keDivisi} · {t.status}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
