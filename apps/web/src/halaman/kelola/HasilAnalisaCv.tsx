import { useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { BarisAnalisaCv, CocokLowongan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { alasanKelompok, IsiAnalisa, LencanaAnalisa } from './AnalisaCv';
import { pindahTahapLamaran } from './rekrutmen-aksi';
import { TANPA_LOWONGAN } from './rekrutmen-status';

const BATAS_COCOK = 40;

function pesan(e: unknown): string {
  if (e instanceof ApiError) return e.code === 'lamaran_sudah_ada' ? 'Orang ini sudah tercatat di lowongan ini.' : pesanError(e.code, e.message);
  return e instanceof Error ? e.message : 'Lamaran belum bisa disimpan.';
}

/** A compact result row. Reasons and filing actions are available in the detail. */
export function BarisHasil({ hasil, utama, ringkas = false, sesudahPindah }: {
  hasil: BarisAnalisaCv;
  /** Inside a list row that already names the person. */
  ringkas?: boolean;
  /** For a list the person leaves once filed, so the message has to live outside the row. */
  sesudahPindah?: (pesan: string) => void;
  /** Vacancy HR filters by; its score is shown instead of the best one. */
  utama?: string;
}) {
  const cache = useQueryClient();
  const [lihat, setLihat] = useState(false);
  const [sibuk, setSibuk] = useState('');
  const [salah, setSalah] = useState('');
  const [info, setInfo] = useState('');

  const analisa = hasil.analisa;
  if (!analisa) return null;

  const calon = hasil.tahap === 'PRASELEKSI';
  const terbuka = analisa.cocok.filter((c) => c.buka);
  const atas = terbuka.find((c) => c.lowongan_id === utama) ?? terbuka[0];
  const cocok = atas && (utama || (atas.skor >= BATAS_COCOK && atas.kelompok !== 'TIDAK_SYARAT')) ? atas : undefined;

  const masukkan = async (c: CocokLowongan) => {
    setSalah('');
    setInfo('');
    setSibuk(c.lowongan_id);
    try {
      if (calon) {
        if (!hasil.berubah) throw new Error('Muat ulang hasil analisa sebelum memasukkan calon.');
        await pindahTahapLamaran(hasil.lamaran_id, 'BARU', hasil.berubah, { lowongan_id: c.lowongan_id });
      } else {
        await klien.post(`/hris/lowongan/${c.lowongan_id}/lamaran`, { kandidat_id: hasil.kandidat_id, sumber: 'ARSIP' });
      }
      const kabarPindah = `Masuk ke Pipeline ${c.posisi}, tahap Baru.${calon ? '' : ' Lamaran sebelumnya tetap ada.'}`;
      setInfo(kabarPindah);
      sesudahPindah?.(`${hasil.nama}: ${kabarPindah}`);
      await Promise.all(
        ['kelola-lamaran', 'kelola-lowongan', 'kelola-lowongan-semua', 'analisa-cv', 'lamaran', 'hris-kandidat-arsip', 'karir-ringkas'].map((k) =>
          cache.invalidateQueries({ queryKey: [k] }),
        ),
      );
    } catch (e) {
      setSalah(pesan(e));
    } finally {
      setSibuk('');
    }
  };
  const tombol = (c: CocokLowongan) => {
    const ada = hasil.terdaftar.find((t) => t.lowongan_id === c.lowongan_id);
    if (ada && !(calon && ada.lamaran_id === hasil.lamaran_id))
      return (
        <Button asChild variant="outline" size="sm" className="whitespace-normal text-center">
          <Link to={`/kelola/rekrutmen/lamaran/${ada.lamaran_id}`}>Sudah di {c.posisi}</Link>
        </Button>
      );
    return c.buka ? (
      <Button size="sm" className="whitespace-normal text-center" memproses={sibuk === c.lowongan_id} disabled={sibuk !== ''} onClick={() => void masukkan(c)}>
        Masukkan ke {c.posisi}
      </Button>
    ) : null;
  };
  const kabar = (
    <>
      {info && (
        <p role="status" className="text-sm text-moss-dark">
          {info}
        </p>
      )}
      {salah && (
        <p role="alert" className="text-sm text-coral-dark">
          {salah}
        </p>
      )}
    </>
  );

  const Bungkus = ringkas ? 'div' : 'li';

  return (
    <Bungkus className={ringkas ? 'flex flex-col gap-2' : 'flex flex-col gap-2 py-3'}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          {!ringkas && (
            <>
              <p className="text-sm font-semibold break-words text-ink">
                <Link to={`/kelola/rekrutmen/lamaran/${hasil.lamaran_id}?dari=calon`}>{hasil.nama}</Link>
              </p>
              <p className="text-xs break-words text-steel">{hasil.posisi ? `${calon ? 'Calon untuk' : 'Melamar'} ${hasil.posisi}` : TANPA_LOWONGAN}</p>
            </>
          )}
          <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
            {cocok ? (
              <>
                {utama ? cocok.posisi : `Paling cocok: ${cocok.posisi}`}
                <LencanaAnalisa analisa={cocok} />
              </>
            ) : terbuka.length > 0 ? (
              'Belum ada lowongan yang cocok'
            ) : (
              'Lowongan yang dibandingkan sudah tidak dibuka'
            )}
          </p>
          {cocok && <p className="text-xs break-words text-steel">{alasanKelompok(cocok)}</p>}
        </div>
        <Button variant="outline" size="sm" aria-label={`Lihat analisa ${hasil.nama}`} onClick={() => setLihat(true)}>
          Detail
        </Button>
      </div>
      {!lihat && kabar}
      {lihat && (
        <LembarBawah terbuka tutup={() => setLihat(false)} judul={hasil.nama || 'Hasil analisa'} pusat ukuran="lebar" sibuk={sibuk !== ''}>
          <div className="flex flex-col gap-4 p-4">
            {kabar}
            <IsiAnalisa analisa={analisa} aksi={tombol} />
          </div>
        </LembarBawah>
      )}
    </Bungkus>
  );
}
