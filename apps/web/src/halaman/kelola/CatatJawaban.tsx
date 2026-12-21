import { useState } from 'react';
import type { Penawaran } from '@laksamana/api';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';

type Props = {
  nama: string;
  jenisKerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
  penawaran: Penawaran;
  terbuka: boolean;
  tutup: () => void;
  tersimpan: () => void;
  onJadikan: () => void;
  onMintaUbah: () => void;
};

const formatUang = (n: number) => new Intl.NumberFormat('id-ID').format(n);
const satuan = (value: string) => ({
  BULAN: 'per bulan',
  HARI: 'per hari',
  SHIFT: 'per shift',
}[value] ?? value);

export function CatatJawaban(props: Props) {
  const [catatan, setCatatan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [kuota, setKuota] = useState<{ terisi: number; jumlah: number } | null>(null);
  const [diterima, setDiterima] = useState(false);
  const [konfirmasiTolak, setKonfirmasiTolak] = useState(false);

  const jawab = async (
    jawaban: 'TERIMA' | 'UBAH' | 'TOLAK',
    lewatKuota = false,
  ) => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/penawaran/${props.penawaran.id}/jawaban`, {
        jawaban,
        catatan,
        ...(lewatKuota ? { lewat_kuota: true } : {}),
        berubah: props.penawaran.berubah,
      });
      props.tersimpan();
      if (jawaban === 'TERIMA') setDiterima(true);
      else if (jawaban === 'UBAH') {
        props.tutup();
        props.onMintaUbah();
      } else {
        setKonfirmasiTolak(false);
        props.tutup();
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === 'kuota_penuh') {
        const details = error.details as {
          terisi?: number;
          jumlah?: number;
        } | undefined;
        setKuota({
          terisi: details?.terisi ?? 0,
          jumlah: details?.jumlah ?? 0,
        });
      } else {
        setSalah(
          error instanceof ApiError
            ? pesanError(error.code, error.message)
            : 'Jawaban belum bisa dicatat.',
        );
      }
    } finally {
      setSibuk(false);
    }
  };

  const mulai = props.penawaran.tanggal_mulai
    ? new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(`${props.penawaran.tanggal_mulai}T00:00:00+07:00`))
    : '—';

  // One sheet with steps instead of stacked dialogs: the reject
  // confirmation and the full-quota question replace the sheet content.
  const langkah = kuota !== null ? 'kuota' : konfirmasiTolak ? 'tolak' : 'jawab';
  const judul =
    langkah === 'kuota'
      ? 'Kuota lowongan penuh'
      : langkah === 'tolak'
        ? `Catat ${props.nama} menolak penawaran?`
        : `Jawaban ${props.nama}`;
  return (
    <LembarBawah
      terbuka={props.terbuka}
      tutup={() => {
        if (langkah === 'kuota') setKuota(null);
        else if (langkah === 'tolak') setKonfirmasiTolak(false);
        else props.tutup();
      }}
      judul={judul}
      pusat
      sibuk={sibuk}
    >
      {langkah === 'kuota' ? (
        <div className="flex flex-col gap-3 p-4">
          <p className="text-sm">
            {props.penawaran.posisi} sudah terisi {kuota?.terisi ?? 0} dari{' '}
            {kuota?.jumlah ?? 0}. Tetap terima?
          </p>
          <Button onClick={() => void jawab('TERIMA', true)}>
            Terima dengan kuota penuh
          </Button>
          <Button variant="outline" onClick={() => setKuota(null)}>
            Batal
          </Button>
        </div>
      ) : langkah === 'tolak' ? (
        <div className="flex flex-col gap-3 p-4">
          <p className="text-sm">Lamaran jadi Mundur.</p>
          <label className="grid gap-1 text-sm">
            Catatan (boleh kosong)
            <textarea
              rows={2}
              value={catatan}
              onChange={(event) => setCatatan(event.target.value)}
              className="rounded-xl border border-hairline bg-canvas p-3"
            />
          </label>
          <Button variant="bahaya" disabled={sibuk} onClick={() => void jawab('TOLAK')}>
            Catat penolakan
          </Button>
          <Button variant="outline" onClick={() => setKonfirmasiTolak(false)}>
            Kembali
          </Button>
        </div>
      ) : (
      <div className="flex flex-col gap-4 p-4">
        <p className="rounded-xl bg-surface p-3 text-sm">
          {props.penawaran.posisi} · Rp {formatUang(props.penawaran.nominal)}{' '}
          {satuan(props.penawaran.satuan)} · mulai {mulai}
        </p>
        <label className="grid gap-1 text-sm">
          Catatan (boleh kosong)
          <textarea
            rows={3}
            value={catatan}
            onChange={(event) => setCatatan(event.target.value)}
            className="rounded-xl border border-hairline bg-canvas p-3"
          />
        </label>
        {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
        {diterima ? (
          <div role="status" className="rounded-xl bg-mint-light p-4 text-sm">
            <p className="font-medium">
              {props.nama} diterima.{' '}
              {props.jenisKerja === 'KARYAWAN'
                ? 'Jadikan karyawan sekarang?'
                : 'Masukkan ke pool Pekerja Harian sekarang?'}
            </p>
            <Button className="mt-3 w-full" onClick={props.onJadikan}>
              {props.jenisKerja === 'KARYAWAN'
                ? 'Jadikan karyawan'
                : 'Masukkan ke pool'}
            </Button>
            <button type="button" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-2`} onClick={props.tutup}>
              Nanti
            </button>
          </div>
        ) : (
          <>
            <Button disabled={sibuk} onClick={() => void jawab('TERIMA')}>
              Terima
            </Button>
            <Button variant="outline" disabled={sibuk} onClick={() => void jawab('UBAH')}>
              Minta ubah
            </Button>
            <Button variant="bahaya" disabled={sibuk} onClick={() => setKonfirmasiTolak(true)}>
              Tolak
            </Button>
          </>
        )}
      </div>
      )}
    </LembarBawah>
  );
}
