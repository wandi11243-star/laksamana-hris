import { Link } from 'react-router';
import { BookOpenText, Camera, CaretRight, SignOut } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { useAuth } from '../../lib/auth';
import { useToday } from '../../lib/today';

// Profile of a Pekerja Harian login: who they are, whether the face is
// enrolled (with the way to do it) and sign-out. No HR data lives here.
export function ProfilDwSaya() {
  const { sesi, keluar } = useAuth();
  const today = useToday();
  const wajah = today.data?.wajahTerdaftar;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="judul-halaman text-ink">Profil</h1>
      <Card>
        <p className="font-semibold text-ink">{sesi?.nama ?? 'Pekerja harian'}</p>
        <p className="mt-1 text-sm text-steel">Pekerja Harian</p>
      </Card>
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-ink text-lg font-bold lg:text-xl">Wajah</h2>
          {today.isSuccess && <Badge variant={wajah ? 'sukses' : 'tunggu'}>{wajah ? 'Sudah terdaftar' : 'Belum terdaftar'}</Badge>}
        </div>
        {today.isSuccess && !wajah && (
          <>
            <p className="text-sm text-steel">Wajah dipakai untuk absen. Daftar sekali sekarang, tiga foto dari kamera depan.</p>
            <Button asChild className="self-start">
              <Link to="/daftar-wajah"><Camera aria-hidden="true" />Daftar wajah</Link>
            </Button>
          </>
        )}
        {today.isSuccess && wajah && (
          <p className="text-sm text-steel">Untuk mengganti wajah, minta HR mereset pendaftaranmu.</p>
        )}
      </Card>
      <Link
        to="/panduan"
        className={`${cardVariants()} baris-tekan flex items-center justify-between gap-3 text-ink no-underline hover:border-gold`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-yellow-light text-ink">
            <BookOpenText size={20} weight="duotone" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-ink">Panduan penggunaan HRIS</span>
            <span className="block text-xs text-steel">Cara absen, jadwal, &amp; upah mingguan</span>
          </span>
        </span>
        <CaretRight size={18} className="shrink-0 text-steel" aria-hidden />
      </Link>
      <p className="text-sm text-steel">Sesi tersimpan di perangkat ini. Jangan bagikan PIN ke siapa pun.</p>
      <Button asChild variant="outline" className="self-start">
        <Link to="/ganti-pin">Ganti PIN</Link>
      </Button>
      <Button variant="bahaya" onClick={() => void keluar()} className="self-start">
        <SignOut size={18} aria-hidden />
        Keluar
      </Button>
    </div>
  );
}
