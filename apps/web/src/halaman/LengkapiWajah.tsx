import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { pesanError, type TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { ApiError, klien } from '../lib/api';
import { lengkapiWajah } from '../lib/daftar';
import { useQueryAman } from '../lib/query-aman';
import { Kamera } from '../lib/wajah/Kamera';
import { StatusAsync } from '../komponen/StatusAsync';

// Self-service face completion (W3): one straight photo, checked against
// the stored set, appended up to 3 total. Replacing a face still needs an
// HR reset. Hidden on old servers (404 or missing wajahJumlah).
export function LengkapiWajah() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [takDidukung, setTakDidukung] = useState(false);
  const [jumlah, setJumlah] = useState<number | null>(null);
  const [kameraSiap, setKameraSiap] = useState(false);

  const q = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await lengkapiWajah(videoRef.current);
      setJumlah(hasil.jumlah_descriptor);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setTakDidukung(true);
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal menambah foto.');
    } finally {
      setSibuk(false);
    }
  };

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Lengkapi wajah</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat data wajah.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const t = q.data;
  if (takDidukung || t.wajahJumlah === undefined || t.wajahJumlah === null) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Lengkapi wajah</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Server belum mendukung lengkapi wajah.</p>
          <p className="mt-1 text-steel">Minta HR mereset bila wajahmu berubah.</p>
          <Button asChild variant="outline" className="mt-3 w-full">
            <Link to="/">Kembali ke beranda</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (!t.wajahTerdaftar) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Lengkapi wajah</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Wajah belum terdaftar.</p>
          <Button asChild className="mt-3 w-full">
            <Link to="/daftar-wajah">Ke Daftar Wajah</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (jumlah !== null || t.wajahJumlah >= 3) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Lengkapi wajah</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Wajah lengkap ({jumlah ?? t.wajahJumlah} dari 3 foto).</p>
          <p className="mt-1 text-steel">Absen wajah siap dipakai.</p>
          <Button asChild variant="outline" className="mt-3 w-full">
            <Link to="/">Kembali ke beranda</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Lengkapi wajah</h1>
      <p role="status" className="rounded-2xl bg-teal-light p-3 text-sm font-medium text-ink">
        {t.wajahJumlah} dari 3 foto. Hadap lurus ke kamera, lalu tambah 1 foto lagi agar absen
        tetap cocok saat rambut berubah.
      </p>
      <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} />
      {!kameraSiap && <p role="status" className="text-sm text-steel">Menyiapkan kamera…</p>}
      {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
      <Button onClick={() => void kirim()} disabled={sibuk || !kameraSiap}>
        {sibuk && <span aria-hidden className="spinner" />}
        {sibuk ? 'Memproses…' : 'Tambah foto'}
      </Button>
    </div>
  );
}
