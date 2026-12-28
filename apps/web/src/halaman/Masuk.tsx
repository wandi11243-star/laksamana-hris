import { useState } from 'react';
import { BookOpenText, CalendarBlank, Clock, Eye, EyeSlash, NoteBlank, SignIn } from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { Link, Navigate, useNavigate } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ApiError, pesanError } from '../lib/api';
import { useAuth } from '../lib/auth';

const FITUR: { ikon: Icon; judul: string; isi: string }[] = [
  { ikon: Clock, judul: 'Absen', isi: 'Masuk dan pulang dengan wajah, di lokasi kerja.' },
  { ikon: CalendarBlank, judul: 'Lihat jadwal', isi: 'Shift dan libur kamu, selalu terbaru.' },
  { ikon: NoteBlank, judul: 'Ajukan izin', isi: 'Cuti, izin, dan koreksi tanpa kertas.' },
];

export function Masuk() {
  const { sesi, masuk } = useAuth();
  const nav = useNavigate();
  const [login, setLogin] = useState('');
  const [pin, setPin] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [lihatPin, setLihatPin] = useState(false);

  if (sesi) {
    return <Navigate to="/" replace state={{ baruMasuk: true }} />;
  }

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (login.trim() === '' || pin.length < 4) {
      setSalah('Isi nama dan PIN (minimal 4 digit).');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await masuk(login, pin);
      nav('/', { replace: true, state: { baruMasuk: true } });
    } catch (err) {
      setSalah(err instanceof ApiError ? pesanError(err.code, err.message) : 'Tidak bisa masuk. Periksa koneksi lalu coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-surface lg:grid lg:grid-cols-[44%_56%]">
      <aside className="relative isolate overflow-hidden px-6 pb-20 pt-12 lg:flex lg:min-h-dvh lg:flex-col lg:px-12 lg:py-12 xl:px-16 xl:py-16">
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-20 -z-10 size-64 rounded-full bg-gold-soft lg:-bottom-32 lg:-left-24 lg:right-auto lg:size-96" />
        <div className="flex items-center justify-center gap-3 lg:justify-start">
          <img src="/ikon-192.png" alt="" width={48} height={48} className="size-12 shrink-0" />
          <p className="font-display text-lg font-bold tracking-tight text-ink">Laksamana HRIS</p>
        </div>
        <div className="hidden flex-1 flex-col justify-center gap-12 py-16 lg:flex">
          <p className="font-display text-[clamp(2.5rem,4.2vw,4.5rem)] font-extrabold leading-[1.1] tracking-tight text-ink">
            Absen.<br />
            Lihat jadwal.<br />
            Ajukan izin.
          </p>
          <ul className="flex max-w-md flex-col gap-4">
            {FITUR.map(({ ikon: Ikon, judul, isi }) => (
              <li key={judul} className="flex items-start gap-4">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-canvas text-gold-deep shadow-panel">
                  <Ikon size={24} weight="duotone" />
                </span>
                <span className="text-sm leading-relaxed text-slate">
                  <strong className="block text-base font-semibold text-ink">{judul}</strong>
                  {isi}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="relative -mt-6 flex min-w-0 flex-1 flex-col rounded-t-panel bg-canvas px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-10 lg:mt-0 lg:min-h-dvh lg:rounded-none lg:px-12 lg:pt-8">
        <div className="flex flex-1 justify-center lg:items-center">
          <div className="w-full max-w-sm lg:py-12">
            <h1 className="judul-halaman text-ink">
              <span className="lg:hidden">Selamat datang kembali</span>
              <span className="hidden lg:inline">Masuk ke akunmu</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate sm:text-base">Masuk dengan nama pengguna dan PIN.</p>

            <form onSubmit={(e) => void kirim(e)} aria-busy={sibuk} className="mt-8 flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <Label htmlFor="masuk-nama">Nama pengguna</Label>
                <Input
                  id="masuk-nama"
                  name="login"
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  placeholder="Masukkan nama akun"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="min-h-12"
                  aria-describedby="masuk-petunjuk"
                />
                <p id="masuk-petunjuk" className="text-sm text-steel">Pekerja harian (DW): nama tanpa spasi atau nomor HP.</p>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="masuk-pin">PIN</Label>
                <div className="relative">
                  <Input
                    id="masuk-pin"
                    name="pin"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    type={lihatPin ? 'text' : 'password'}
                    placeholder="Masukkan PIN"
                    inputMode="numeric"
                    autoComplete="current-password"
                    className="min-h-12 pr-14"
                  />
                  <button
                    type="button"
                    aria-label={lihatPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                    aria-controls="masuk-pin"
                    aria-pressed={lihatPin}
                    onClick={() => setLihatPin((v) => !v)}
                    className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-slate hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {lihatPin ? <EyeSlash size={22} aria-hidden /> : <Eye size={22} aria-hidden />}
                  </button>
                </div>
              </div>

              {salah !== '' && (
                <p role="alert" className="rounded-xl border border-coral-dark/20 bg-coral-light/30 px-4 py-3 text-sm leading-relaxed text-coral-dark">
                  {salah}
                </p>
              )}
              <Button type="submit" variant="kuning" disabled={sibuk} className="min-h-12 w-full text-base">
                <SignIn size={20} aria-hidden />
                {sibuk ? 'Masuk…' : 'Masuk'}
              </Button>
            </form>
            <p className="mt-5 text-center text-sm text-slate">Lupa PIN? Minta bantuan HR.</p>
            <p className="mt-2 text-center">
              <Link
                to="/panduan"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-field px-3 text-sm font-medium text-gold-deep hover:underline"
              >
                <BookOpenText size={18} weight="duotone" aria-hidden />
                Baca panduan penggunaan
              </Link>
            </p>
          </div>
        </div>
        <footer className="mt-12 text-center text-xs text-slate lg:mt-4">Laksamana Muda</footer>
      </main>
    </div>
  );
}
