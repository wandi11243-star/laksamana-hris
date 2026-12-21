import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { LembarBawah } from '../../komponen/LembarBawah';
import { Input } from '@/komponen/ui/input';

type Props = {
  id: string;
  nama: string;
  posisi: string;
  jenisKerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
  berubah: number;
  terbuka: boolean;
  tutup: () => void;
  tersimpan: () => void;
  lihatJadwal?: () => void;
};

function tanggalBesok(): string {
  const date = new Date(Date.now() + 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export function PanggilLamaran(props: Props) {
  const settings = useQueryAman(['hris-settings'], () =>
    klien.get<{ rekrutmenLokasiWawancara?: string }>('/hris/settings'),
  );
  const [jenis, setJenis] = useState(
    props.jenisKerja === 'PEKERJA_HARIAN' ? 'COBA_KERJA' : 'WAWANCARA',
  );
  const [tanggal, setTanggal] = useState(tanggalBesok);
  const [jam, setJam] = useState('10:00');
  const [lokasi, setLokasi] = useState('');
  const [dibawa, setDibawa] = useState('');
  const [pesan, setPesan] = useState('');
  const [disunting, setDisunting] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [waUrl, setWaUrl] = useState('');
  const [fallbackWa, setFallbackWa] = useState(false);

  useEffect(() => {
    if (!lokasi && settings.data?.rekrutmenLokasiWawancara) {
      setLokasi(settings.data.rekrutmenLokasiWawancara);
    }
  }, [lokasi, settings.data]);

  useEffect(() => {
    if (!props.terbuka || disunting || !tanggal || !jam || !lokasi) return;
    const timer = window.setTimeout(() => {
      void klien
        .post<{ pesan: string }>(
          `/hris/lamaran/${props.id}/wawancara/pratinjau`,
          {
            jenis,
            tanggal,
            jam,
            lokasi,
            yang_dibawa: dibawa,
          },
        )
        .then((result) => setPesan(result.pesan))
        .catch(() => setSalah('Pratinjau pesan belum bisa dimuat.'));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [dibawa, disunting, jam, jenis, lokasi, props.id, props.terbuka, tanggal]);

  const simpan = async (bukaWa: boolean) => {
    setSibuk(true);
    setSalah('');
    try {
      const result = await klien.post<{ wa_url: string }>(
        `/hris/lamaran/${props.id}/wawancara`,
        {
          jenis,
          tanggal,
          jam,
          lokasi,
          yang_dibawa: dibawa,
          pesan: disunting ? pesan : undefined,
          buka_wa: bukaWa,
          berubah: props.berubah,
        },
      );
      props.tersimpan();
      if (bukaWa) {
        const opened = window.open(result.wa_url, '_blank', 'noopener');
        if (!opened) {
          setWaUrl(result.wa_url);
          setFallbackWa(true);
          return;
        }
      }
      props.tutup();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'jadwal_sudah_ada') {
        setSalah('Lamaran ini sudah punya jadwal.');
        return;
      }
      if (error instanceof ApiError && error.code === 'conflict') {
        setSalah('Data lamaran berubah. Muat ulang lalu coba lagi.');
      } else {
        setSalah(
          error instanceof ApiError
            ? pesanError(error.code, error.message)
            : 'Jadwal belum bisa disimpan.',
        );
      }
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      terbuka={props.terbuka}
      tutup={props.tutup}
      judul={`Panggil ${props.nama} · ${props.posisi}`}
      pusat
      ukuran="lebar"
      sibuk={sibuk}
    >
      <div className="flex flex-col gap-4 p-4">
        <div className="flex gap-2" aria-label="Jenis jadwal">
          {(['WAWANCARA', 'COBA_KERJA'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={jenis === value}
              onClick={() => setJenis(value)}
              className="min-h-11 rounded-field border border-hairline px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {value === 'WAWANCARA' ? 'Wawancara' : 'Coba kerja'}
            </button>
          ))}
        </div>
        <label className="grid gap-1 text-sm">Tanggal<Input aria-label="Tanggal" type="date" value={tanggal} onChange={(event) => setTanggal(event.target.value)} /></label>
        <label className="grid gap-1 text-sm">Jam<Input aria-label="Jam" type="time" value={jam} onChange={(event) => setJam(event.target.value)} /></label>
        <label className="grid gap-1 text-sm">Lokasi<input aria-label="Lokasi" value={lokasi} onChange={(event) => setLokasi(event.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label>
        <label className="grid gap-1 text-sm">Yang perlu dibawa (boleh kosong)<input value={dibawa} onChange={(event) => setDibawa(event.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label>
        <label className="grid gap-1 text-sm">Pratinjau pesan<textarea aria-label="Pesan WhatsApp" value={pesan} onChange={(event) => { setPesan(event.target.value); setDisunting(true); }} rows={6} className="rounded-xl border border-hairline bg-mint-light p-3" /></label>
        {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
        {salah === 'Lamaran ini sudah punya jadwal.' && props.lihatJadwal && <Button variant="outline" onClick={props.lihatJadwal}>Lihat jadwal</Button>}
        {fallbackWa && <div className="flex gap-3"><a className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`} href={waUrl} target="_blank" rel="noopener">Buka WhatsApp</a><button type="button" className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`} onClick={() => void navigator.clipboard.writeText(pesan)}>Salin pesan</button></div>}
        <button type="button" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} onClick={() => void navigator.clipboard.writeText(pesan).catch(() => setSalah('Pesan belum bisa disalin.'))}>Salin pesan</button>
        <Button disabled={sibuk || !lokasi} onClick={() => void simpan(true)}>Simpan &amp; buka WhatsApp</Button>
        <Button variant="outline" disabled={sibuk || !lokasi} onClick={() => void simpan(false)}>Simpan tanpa WA</Button>
      </div>
    </LembarBawah>
  );
}
