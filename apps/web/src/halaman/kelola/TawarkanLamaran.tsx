import { useEffect, useState } from 'react';
import type { Penawaran } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { unduhTerlindungi } from '../../lib/unduh';

type Props = {
  id: string; nama: string; posisi: string; jenisKerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
  berubah: number; penawaran: Penawaran[]; terbuka: boolean; tutup: () => void;
  tersimpan: () => void;
};

const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const angka = (value: string) => value.replace(/\D/g, '');
const rupiah = (value: string) => angka(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const labelSatuan = (satuan: string) => ({ BULAN: 'per bulan', HARI: 'per hari', SHIFT: 'per shift' }[satuan] ?? satuan);

export function TawarkanLamaran(props: Props) {
  const menunggu = props.penawaran.find((item) => item.jawaban === 'MENUNGGU');
  const [posisi, setPosisi] = useState(menunggu?.posisi ?? props.posisi);
  const [nominal, setNominal] = useState(menunggu ? String(menunggu.nominal) : '');
  const [satuan, setSatuan] = useState<'BULAN' | 'HARI' | 'SHIFT'>(menunggu?.satuan ?? (props.jenisKerja === 'PEKERJA_HARIAN' ? 'HARI' : 'BULAN'));
  const [mulai, setMulai] = useState(menunggu?.tanggal_mulai ?? hariIni());
  const [catatan, setCatatan] = useState(menunggu?.catatan ?? '');
  const [pesan, setPesan] = useState('');
  const [disunting, setDisunting] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [suratId, setSuratId] = useState('');
  const [salah, setSalah] = useState('');

  useEffect(() => {
    if (!props.terbuka || !posisi || !nominal || !mulai) return;
    const timer = window.setTimeout(() => {
      void klien.post<{ pesan: string }>(`/hris/lamaran/${props.id}/penawaran/pratinjau`, {
        posisi, nominal: Number(nominal), satuan, tanggal_mulai: mulai, catatan,
      }).then((result) => { if (!disunting) setPesan(result.pesan); })
        .catch(() => setSalah('Pratinjau pesan belum bisa dimuat.'));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [catatan, disunting, mulai, nominal, posisi, props.id, props.terbuka, satuan]);

  const simpan = async (bukaWa: boolean) => {
    setSibuk(true); setSalah('');
    try {
      const result = await klien.post<{ penawaran: Penawaran; wa_url: string }>(`/hris/lamaran/${props.id}/penawaran`, {
        posisi, nominal: Number(nominal), satuan, tanggal_mulai: mulai, catatan,
        pesan: disunting ? pesan : undefined, buka_wa: bukaWa, berubah: props.berubah,
      });
      setSuratId(result.penawaran.id); props.tersimpan();
      if (bukaWa) window.open(result.wa_url, '_blank', 'noopener');
    } catch (error) {
      setSalah(error instanceof ApiError ? pesanError(error.code, error.message) : 'Penawaran belum bisa disimpan.');
    } finally { setSibuk(false); }
  };

  return <LembarBawah terbuka={props.terbuka} tutup={props.tutup} judul={`Tawarkan · ${props.nama}`} pusat ukuran="lebar" sibuk={sibuk}>
    <div className="flex flex-col gap-4 p-4">
      {menunggu && <p className="text-sm text-steel">Menyimpan akan membuat versi baru.</p>}
      <label className="grid gap-1 text-sm">Posisi<input value={posisi} onChange={(e) => setPosisi(e.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label>
      {props.jenisKerja === 'PEKERJA_HARIAN' && <fieldset className="flex gap-2"><legend className="mb-2 text-sm font-medium">Satuan upah</legend>{(['HARI', 'SHIFT'] as const).map((value) => <button key={value} type="button" aria-pressed={satuan === value} onClick={() => setSatuan(value)} className="min-h-11 rounded-full border border-hairline px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground">{value === 'HARI' ? 'Per hari' : 'Per shift'}</button>)}</fieldset>}
      <label className="grid gap-1 text-sm">{props.jenisKerja === 'KARYAWAN' ? 'Gaji per bulan' : 'Upah'} (Rp)<input inputMode="numeric" aria-label={props.jenisKerja === 'KARYAWAN' ? 'Gaji per bulan' : 'Upah'} value={rupiah(nominal)} onChange={(e) => setNominal(angka(e.target.value))} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label>
      <label className="grid gap-1 text-sm">Mulai kerja<input type="date" min={hariIni()} value={mulai} onChange={(e) => setMulai(e.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label>
      <label className="grid gap-1 text-sm">Catatan (boleh kosong)<textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className="rounded-xl border border-hairline bg-canvas p-3" /></label>
      <label className="grid gap-1 text-sm">Pratinjau pesan<textarea aria-label="Pesan WhatsApp" rows={6} value={pesan} onChange={(e) => { setPesan(e.target.value); setDisunting(true); }} className="rounded-xl border border-hairline bg-mint-light p-3" /></label>
      {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
      <button type="button" className="min-h-11 self-start text-sm underline" onClick={() => void navigator.clipboard.writeText(pesan).catch(() => setSalah('Pesan belum bisa disalin.'))}>Salin pesan</button>
      <Button disabled={sibuk || !nominal || !mulai} onClick={() => void simpan(true)}>Simpan &amp; buka WhatsApp</Button>
      <Button variant="outline" disabled={sibuk || !nominal || !mulai} onClick={() => void simpan(false)}>Simpan tanpa WA</Button>
      {suratId && <Button variant="outline" onClick={() => void unduhTerlindungi(`/hris/penawaran/${suratId}/surat`, `surat-penawaran-${suratId}.pdf`)}>Unduh surat penawaran (PDF)</Button>}
    </div>
  </LembarBawah>;
}

export { labelSatuan };
