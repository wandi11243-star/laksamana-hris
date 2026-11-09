import { useState } from 'react';
import type { Wawancara } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';

type Props = { jadwal: Wawancara; muatUlang: () => void };
const parts = (value: number) => {
  const date = new Date(value);
  const fields = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const get = (type: string) => fields.find((part) => part.type === type)?.value ?? '';
  return { tanggal: `${get('year')}-${get('month')}-${get('day')}`, jam: `${get('hour')}:${get('minute')}` };
};

export function KelolaJadwal({ jadwal, muatUlang }: Props) {
  const initial = parts(jadwal.mulai_at);
  const [terbuka, setTerbuka] = useState(false);
  const [tanggal, setTanggal] = useState(initial.tanggal);
  const [jam, setJam] = useState(initial.jam);
  const [lokasi, setLokasi] = useState(jadwal.lokasi);
  const [dibawa, setDibawa] = useState(jadwal.yang_dibawa ?? '');
  const [pesan, setPesan] = useState('');
  const [waUrl, setWaUrl] = useState('');
  const [catatan, setCatatan] = useState('');
  const [batalDialog, setBatalDialog] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');

  const konflik = async () => { setSalah('Jadwal berubah. Data dimuat ulang; coba lagi.'); await muatUlang(); };
  const simpan = async () => {
    setSibuk(true); setSalah('');
    try {
      const result = await klien.patch<{ pesan: string; wa_url: string }>(`/hris/wawancara/${jadwal.id}`, {
        tanggal, jam, lokasi, yang_dibawa: dibawa, berubah: jadwal.berubah,
      });
      setPesan(result.pesan); setWaUrl(result.wa_url); await muatUlang();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'conflict') await konflik();
      else setSalah(error instanceof ApiError ? pesanError(error.code, error.message) : 'Jadwal belum bisa diubah.');
    } finally { setSibuk(false); }
  };
  const batalkan = async () => {
    setSibuk(true); setSalah('');
    try {
      await klien.post(`/hris/wawancara/${jadwal.id}/batal`, { catatan, berubah: jadwal.berubah });
      setBatalDialog(false); await muatUlang();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'conflict') await konflik();
      else setSalah(error instanceof ApiError ? pesanError(error.code, error.message) : 'Jadwal belum bisa dibatalkan.');
    } finally { setSibuk(false); }
  };

  return <>
    <div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" onClick={() => setTerbuka(true)}>Ubah jadwal</Button><Button variant="bahaya" onClick={() => setBatalDialog(true)}>Batalkan</Button></div>
    {pesan && <div className="mt-3 rounded-xl bg-mint-light p-3"><p className="whitespace-pre-wrap text-sm">{pesan}</p><div className="mt-2 flex flex-wrap gap-2"><Button onClick={() => window.open(waUrl, '_blank', 'noopener')}>Kirim perubahan via WhatsApp</Button><Button variant="outline" onClick={() => void navigator.clipboard.writeText(pesan)}>Salin pesan</Button></div></div>}
    <LembarBawah terbuka={terbuka} tutup={() => setTerbuka(false)} judul="Ubah jadwal" pusat ukuran="lebar" sibuk={sibuk}>
      <div className="flex flex-col gap-4 p-4"><label className="grid gap-1 text-sm">Tanggal<input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label><label className="grid gap-1 text-sm">Jam<input type="time" value={jam} onChange={(e) => setJam(e.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label><label className="grid gap-1 text-sm">Lokasi<input value={lokasi} onChange={(e) => setLokasi(e.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label><label className="grid gap-1 text-sm">Yang dibawa<input value={dibawa} onChange={(e) => setDibawa(e.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label>{salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}<Button disabled={sibuk || !lokasi} onClick={() => void simpan()}>Simpan jadwal</Button></div>
    </LembarBawah>
    <LembarBawah terbuka={batalDialog} tutup={() => setBatalDialog(false)} judul="Batalkan jadwal?" pusat ukuran="ringkas" sibuk={sibuk}><div className="flex flex-col gap-3 p-4"><label className="grid gap-1 text-sm">Catatan (boleh kosong)<textarea rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} className="rounded-xl border border-hairline bg-canvas p-3" /></label>{salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}<Button variant="bahaya" disabled={sibuk} onClick={() => void batalkan()}>Batalkan jadwal</Button><Button variant="outline" onClick={() => setBatalDialog(false)}>Kembali</Button></div></LembarBawah>
  </>;
}
