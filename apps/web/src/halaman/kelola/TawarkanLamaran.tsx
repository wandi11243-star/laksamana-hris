import { useEffect, useMemo, useState } from 'react';
import type { Penawaran, RincianPenawaran } from '@laksamana/api';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { unduhTerlindungi } from '../../lib/unduh';
import { Input } from '@/komponen/ui/input';

type KomponenTraining = { nama: string; nominal: number };
type KomponenKontrak = { nama: string; nominal: number | null; teks: string | null };
type SetelanSurat = {
  training_bulan: number;
  kontrak_bulan: number;
  waktu_kerja: string;
  waktu_libur: string;
  waktu_libur_kontrak: string;
  komponen_training: string[];
  komponen_kontrak: Array<{ nama: string; teks?: string | null }>;
};
type Props = {
  id: string; nama: string; posisi: string; jenisKerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
  berubah: number; penawaran: Penawaran[]; terbuka: boolean; tutup: () => void;
  tersimpan: () => void;
};

const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const angka = (value: string) => value.replace(/\D/g, '');
const rupiah = (value: string) => angka(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const labelSatuan = (satuan: string) => ({ BULAN: 'per bulan', HARI: 'per hari', SHIFT: 'per shift' }[satuan] ?? satuan);
const setelanBawaan: SetelanSurat = {
  training_bulan: 3,
  kontrak_bulan: 12,
  waktu_kerja: '',
  waktu_libur: '',
  waktu_libur_kontrak: '',
  komponen_training: ['Gaji Pokok'],
  komponen_kontrak: [{ nama: 'Gaji Pokok' }, { nama: 'TJ Service Charge', teks: '' }],
};
const kosongRincian = (settings: SetelanSurat): RincianPenawaran => ({
  status_pegawai: `Training (${settings.training_bulan} Bulan)`,
  training_bulan: settings.training_bulan,
  waktu_kerja: settings.waktu_kerja,
  waktu_libur: settings.waktu_libur,
  komponen_training: settings.komponen_training.map((nama) => ({ nama, nominal: 0 })),
  kontrak_bulan: settings.kontrak_bulan,
  waktu_libur_kontrak: settings.waktu_libur_kontrak,
  komponen_kontrak: settings.komponen_kontrak.map(({ nama, teks }) => ({ nama, nominal: teks ? null : 0, teks: teks ?? null })),
});

export function TawarkanLamaran(props: Props) {
  const menunggu = props.penawaran.find((item) => item.jawaban === 'MENUNGGU');
  const [posisi, setPosisi] = useState(menunggu?.posisi ?? props.posisi);
  const [nominal, setNominal] = useState(menunggu ? String(menunggu.nominal) : '');
  const [rincian, setRincian] = useState<RincianPenawaran>(() => menunggu?.rincian ?? kosongRincian(setelanBawaan));
  const [satuan, setSatuan] = useState<'BULAN' | 'HARI' | 'SHIFT'>(menunggu?.satuan ?? (props.jenisKerja === 'PEKERJA_HARIAN' ? 'HARI' : 'BULAN'));
  const [mulai, setMulai] = useState(menunggu?.tanggal_mulai ?? hariIni());
  const [catatan, setCatatan] = useState(menunggu?.catatan ?? '');
  const [pesan, setPesan] = useState('');
  const [disunting, setDisunting] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [suratId, setSuratId] = useState('');
  const [nomorSurat, setNomorSurat] = useState('');
  const [salah, setSalah] = useState('');

  useEffect(() => {
    if (props.jenisKerja !== 'KARYAWAN') return;
    void klien.get<{ rekrutmenSuratPenawaran?: SetelanSurat }>('/hris/settings')
      .then((data) => {
        const next = data.rekrutmenSuratPenawaran ?? setelanBawaan;
        if (!menunggu?.rincian) setRincian(kosongRincian(next));
      })
      .catch(() => undefined);
  }, [menunggu?.rincian, props.jenisKerja]);

  const totalTraining = useMemo(() => rincian.komponen_training.reduce((sum, item) => sum + item.nominal, 0), [rincian.komponen_training]);
  const totalKontrak = useMemo(() => rincian.komponen_kontrak.reduce((sum, item) => sum + (item.nominal ?? 0), 0), [rincian.komponen_kontrak]);
  const gajiPokok = rincian.komponen_training.find((item) => item.nama === 'Gaji Pokok')?.nominal ?? 0;

  const bodyPratinjau = useMemo(() => props.jenisKerja === 'KARYAWAN'
    ? { posisi, nominal: gajiPokok, satuan: 'BULAN', tanggal_mulai: mulai, catatan, rincian }
    : { posisi, nominal: Number(nominal), satuan, tanggal_mulai: mulai, catatan },
  [catatan, gajiPokok, mulai, nominal, posisi, props.jenisKerja, rincian, satuan]);
  useEffect(() => {
    if (!props.terbuka || !posisi || (props.jenisKerja === 'KARYAWAN' ? gajiPokok <= 0 : !nominal) || !mulai) return;
    const timer = window.setTimeout(() => {
      void klien.post<{ pesan: string }>(`/hris/lamaran/${props.id}/penawaran/pratinjau`, bodyPratinjau)
        .then((result) => { if (!disunting) setPesan(result.pesan); })
        .catch(() => setSalah('Pratinjau pesan belum bisa dimuat.'));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [bodyPratinjau, disunting, gajiPokok, mulai, nominal, posisi, props.id, props.jenisKerja, props.terbuka]);

  const simpan = async (bukaWa: boolean) => {
    setSibuk(true);
    setSalah('');
    const body = props.jenisKerja === 'KARYAWAN'
      ? { ...bodyPratinjau, nominal: gajiPokok, rincian, pesan: disunting ? pesan : undefined, buka_wa: bukaWa, berubah: props.berubah }
      : { ...bodyPratinjau, pesan: disunting ? pesan : undefined, buka_wa: bukaWa, berubah: props.berubah };
    try {
      const result = await klien.post<{ penawaran: Penawaran; wa_url: string }>(`/hris/lamaran/${props.id}/penawaran`, body);
      setSuratId(result.penawaran.id);
      setNomorSurat(result.penawaran.nomor_surat ?? '');
      props.tersimpan();
      if (bukaWa) window.open(result.wa_url, '_blank', 'noopener');
    } catch (error) {
      setSalah(error instanceof ApiError ? pesanError(error.code, error.message) : 'Penawaran belum bisa disimpan.');
    } finally {
      setSibuk(false);
    }
  };
  const ubahTraining = (index: number, patch: Partial<KomponenTraining>) => setRincian((old) => ({ ...old, komponen_training: old.komponen_training.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  const ubahKontrak = (index: number, patch: Partial<KomponenKontrak>) => setRincian((old) => ({ ...old, komponen_kontrak: old.komponen_kontrak.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  const kolomUang = (value: number, change: (value: number) => void, label: string) => <input aria-label={label} inputMode="numeric" value={rupiah(String(value))} onChange={(event) => change(Number(angka(event.target.value)))} className="min-h-10 w-full rounded-lg border border-hairline bg-canvas px-3 text-right" />;

  return <LembarBawah terbuka={props.terbuka} tutup={props.tutup} judul={`Tawarkan · ${props.nama}`} pusat ukuran="lebar" sibuk={sibuk}>
    <div className="flex min-w-0 flex-col gap-4 p-4">
      {menunggu && !suratId && <p className="text-sm text-steel">Menyimpan akan membuat versi baru.</p>}
      <label className="grid grid-cols-1 gap-1 text-sm">Posisi<input value={posisi} onChange={(event) => setPosisi(event.target.value)} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
      {props.jenisKerja === 'KARYAWAN' ? <>
        <section className="grid grid-cols-1 gap-3 rounded-xl border border-hairline p-3" aria-label="Periode training">
          <h3 className="font-semibold">Periode training</h3>
          <label className="grid grid-cols-1 gap-1 text-sm">Status pegawai<input value={rincian.status_pegawai} onChange={(event) => setRincian((old) => ({ ...old, status_pegawai: event.target.value }))} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">Lama training (bulan)<input type="number" min={1} value={rincian.training_bulan} onChange={(event) => setRincian((old) => ({ ...old, training_bulan: Number(event.target.value), status_pegawai: `Training (${event.target.value} Bulan)` }))} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">Waktu kerja<input value={rincian.waktu_kerja} onChange={(event) => setRincian((old) => ({ ...old, waktu_kerja: event.target.value }))} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">Waktu libur<input value={rincian.waktu_libur} onChange={(event) => setRincian((old) => ({ ...old, waktu_libur: event.target.value }))} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
          <div className="grid grid-cols-1 gap-2"><p className="text-sm font-medium">Komponen training</p>{rincian.komponen_training.map((item, index) => <div key={`${item.nama}-${index}`} className="grid gap-2 rounded-lg bg-surface p-2"><div className="flex gap-2"><input aria-label={`Nama komponen training ${index + 1}`} value={item.nama} onChange={(event) => ubahTraining(index, { nama: event.target.value })} className="min-h-10 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3" /><button type="button" aria-label={`Hapus ${item.nama}`} onClick={() => setRincian((old) => ({ ...old, komponen_training: old.komponen_training.filter((_, i) => i !== index) }))} className="min-h-10 px-2">Hapus</button></div>{kolomUang(item.nominal, (value) => ubahTraining(index, { nominal: value }), `Nominal ${item.nama}`)}</div>)}<button type="button" onClick={() => setRincian((old) => ({ ...old, komponen_training: [...old.komponen_training, { nama: '', nominal: 0 }] }))} className="min-h-10 self-start underline">Tambah komponen</button><p className="text-right text-sm font-semibold">Total: Rp {new Intl.NumberFormat('id-ID').format(totalTraining)}</p></div>
        </section>
        <section className="grid grid-cols-1 gap-3 rounded-xl border border-hairline p-3" aria-label="Periode kontrak">
          <h3 className="font-semibold">Periode kontrak</h3>
          <label className="grid grid-cols-1 gap-1 text-sm">Lama kontrak (bulan)<input type="number" min={1} value={rincian.kontrak_bulan} onChange={(event) => setRincian((old) => ({ ...old, kontrak_bulan: Number(event.target.value) }))} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">Waktu libur<input value={rincian.waktu_libur_kontrak} onChange={(event) => setRincian((old) => ({ ...old, waktu_libur_kontrak: event.target.value }))} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
          <div className="grid grid-cols-1 gap-2"><p className="text-sm font-medium">Komponen kontrak</p>{rincian.komponen_kontrak.map((item, index) => <div key={`${item.nama}-${index}`} className="grid grid-cols-1 gap-2 rounded-lg bg-surface p-2"><div className="flex gap-2"><input aria-label={`Nama komponen kontrak ${index + 1}`} value={item.nama} onChange={(event) => ubahKontrak(index, { nama: event.target.value })} className="min-h-10 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3" /><button type="button" aria-label={`Hapus ${item.nama}`} onClick={() => setRincian((old) => ({ ...old, komponen_kontrak: old.komponen_kontrak.filter((_, i) => i !== index) }))} className="px-2">Hapus</button></div>{item.teks !== null ? <><label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={item.nominal === null} onChange={(event) => ubahKontrak(index, { nominal: event.target.checked ? null : 0 })} />Pakai keterangan</label>{item.nominal === null ? <textarea aria-label={`Keterangan ${item.nama}`} value={item.teks ?? ''} onChange={(event) => ubahKontrak(index, { teks: event.target.value })} className="rounded-lg border border-hairline bg-canvas p-3" /> : kolomUang(item.nominal, (value) => ubahKontrak(index, { nominal: value }), `Nominal ${item.nama}`)}</> : kolomUang(item.nominal ?? 0, (value) => ubahKontrak(index, { nominal: value }), `Nominal ${item.nama}`)}</div>)}<button type="button" onClick={() => setRincian((old) => ({ ...old, komponen_kontrak: [...old.komponen_kontrak, { nama: '', nominal: 0, teks: null }] }))} className="min-h-10 self-start underline">Tambah komponen</button><p className="text-right text-sm font-semibold">Total: Rp {new Intl.NumberFormat('id-ID').format(totalKontrak)}</p>{rincian.komponen_kontrak.filter((item) => item.teks !== null && item.nominal === null).map((item, index) => <p key={`${item.nama}-${index}`} className="text-sm text-steel">Belum termasuk {item.nama}</p>)}</div>
        </section>
      </> : <>
        <fieldset className="flex gap-2"><legend className="mb-2 text-sm font-medium">Satuan upah</legend>{(['HARI', 'SHIFT'] as const).map((value) => <button key={value} type="button" aria-pressed={satuan === value} onClick={() => setSatuan(value)} className="min-h-11 rounded-field border border-hairline px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground">{value === 'HARI' ? 'Per hari' : 'Per shift'}</button>)}</fieldset>
        <label className="grid grid-cols-1 gap-1 text-sm">Upah (Rp)<input inputMode="numeric" aria-label="Upah" value={rupiah(nominal)} onChange={(event) => setNominal(angka(event.target.value))} className="min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3" /></label>
      </>}
      <label className="grid grid-cols-1 gap-1 text-sm">Mulai kerja<Input type="date" min={hariIni()} value={mulai} onChange={(event) => setMulai(event.target.value)} /></label>
      <label className="grid grid-cols-1 gap-1 text-sm">Catatan (boleh kosong)<textarea rows={2} value={catatan} onChange={(event) => setCatatan(event.target.value)} className="rounded-xl border border-hairline bg-canvas p-3" /></label>
      <label className="grid grid-cols-1 gap-1 text-sm">Pratinjau pesan<textarea aria-label="Pesan WhatsApp" rows={6} value={pesan} onChange={(event) => { setPesan(event.target.value); setDisunting(true); }} className="rounded-xl border border-hairline bg-mint-light p-3" /></label>
      {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
      <button type="button" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} onClick={() => void navigator.clipboard.writeText(pesan).catch(() => setSalah('Pesan belum bisa disalin.'))}>Salin pesan</button>
      {suratId ? <>
        {props.jenisKerja === 'KARYAWAN' && <>
        <p className="text-sm text-steel">No. {nomorSurat}</p>
        <Button
          variant="outline"
          onClick={() => void unduhTerlindungi(
            `/hris/penawaran/${suratId}/surat`,
            `surat-penawaran-${suratId}.pdf`,
          )}
        >Unduh surat penawaran (PDF)</Button>
        </>}
        <Button onClick={props.tutup}>Selesai</Button>
      </> : <>
        <Button disabled={sibuk || (props.jenisKerja === 'KARYAWAN' ? gajiPokok <= 0 : !nominal) || !mulai} onClick={() => void simpan(true)}>Simpan &amp; buka WhatsApp</Button>
        <Button variant="outline" disabled={sibuk || (props.jenisKerja === 'KARYAWAN' ? gajiPokok <= 0 : !nominal) || !mulai} onClick={() => void simpan(false)}>Simpan tanpa WA</Button>
      </>}
    </div>
  </LembarBawah>;
}

export { labelSatuan };
