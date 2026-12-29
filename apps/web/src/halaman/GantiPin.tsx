import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Eye, EyeSlash, LockKey, SignOut } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ApiError, gantiPin, pesanError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { alasanPinDitolak, pesanGantiPin } from '../lib/pin';

// Shown instead of every page while the account is on the default PIN (1111),
// another weak PIN, or a PIN someone else set. The server blocks the rest of the
// API too (403 pin_wajib_ganti), so this is the only way forward.
// `sukarela` is the same form opened from Profil by someone who just wants a new PIN.
// A Pekerja Harian also picks a username here at first login.
export function GantiPin({ sukarela = false }: { sukarela?: boolean }) {
  const navigate = useNavigate();
  const { sesi, keluar, pinSudahGanti } = useAuth();
  const buatUsername = !sukarela && sesi?.usernameDw !== undefined;
  const [username, setUsername] = useState(sesi?.usernameDw ?? '');
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [lihat, setLihat] = useState(false);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    const nama = username.trim().toLowerCase();
    if (buatUsername && !/^(?=.*[a-z])[a-z0-9._-]{3,30}$/.test(nama)) return setSalah(pesanGantiPin('bad_username') ?? '');
    if (lama === '') return setSalah('Isi PIN yang sekarang dipakai.');
    const ditolak = alasanPinDitolak(baru);
    if (ditolak !== '') return setSalah(ditolak);
    if (baru === lama) return setSalah('PIN baru harus berbeda dari PIN lama.');
    if (baru !== ulang) return setSalah('Ulangi PIN baru dengan angka yang sama.');
    setSibuk(true);
    setSalah('');
    try {
      await gantiPin(lama, baru, buatUsername ? nama : undefined);
      pinSudahGanti();
      if (sukarela) navigate('/profil');
    } catch (err) {
      setSalah(err instanceof ApiError ? (pesanGantiPin(err.code) ?? pesanError(err.code, err.message)) : 'PIN belum bisa diganti. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  const tipe = lihat ? 'text' : 'password';

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-6 py-10">
      <div className="w-full max-w-sm">
        <span aria-hidden className="grid size-12 place-items-center rounded-xl bg-yellow-light text-ink">
          <LockKey size={26} weight="duotone" />
        </span>
        <h1 className="judul-halaman mt-5 text-ink">{sukarela ? 'Ganti PIN' : buatUsername ? 'Buat akunmu' : 'Ganti PIN dulu'}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate sm:text-base">
          {sukarela
            ? 'PIN baru langsung berlaku. Perangkat lain yang masih masuk akan keluar.'
            : buatUsername
              ? `${sesi?.nama ? `${sesi.nama}, pilih` : 'Pilih'} username dan PIN baru. Selanjutnya masuk pakai keduanya.`
              : `${sesi?.nama ? `${sesi.nama}, PIN` : 'PIN'} akunmu masih PIN bawaan (1111) atau terlalu mudah ditebak. Pilih PIN baru sebelum memakai HRIS.`}
        </p>

        <form onSubmit={(e) => void kirim(e)} aria-busy={sibuk} className="mt-8 flex flex-col gap-5">
          {buatUsername && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="username">Username</Label>
              <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={30} className="min-h-12" aria-describedby="username-petunjuk" />
              <p id="username-petunjuk" className="text-sm text-steel">Contoh: raniputri. Tanpa spasi.</p>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="pin-lama">PIN sekarang</Label>
            <Input id="pin-lama" value={lama} onChange={(e) => setLama(e.target.value)} type={tipe} inputMode="numeric" autoComplete="current-password" className="min-h-12" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pin-baru">PIN baru</Label>
            <Input id="pin-baru" value={baru} onChange={(e) => setBaru(e.target.value)} type={tipe} inputMode="numeric" autoComplete="new-password" maxLength={8} className="min-h-12" aria-describedby="pin-petunjuk" />
            <p id="pin-petunjuk" className="text-sm text-steel">4 sampai 8 angka. Jangan 1111, angka kembar, atau berurutan seperti 1234.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pin-ulang">Ulangi PIN baru</Label>
            <Input id="pin-ulang" value={ulang} onChange={(e) => setUlang(e.target.value)} type={tipe} inputMode="numeric" autoComplete="new-password" maxLength={8} className="min-h-12" />
          </div>
          <button
            type="button"
            aria-pressed={lihat}
            onClick={() => setLihat((v) => !v)}
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg px-2 text-sm font-medium text-slate hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {lihat ? <EyeSlash size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            {lihat ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
          </button>

          {salah !== '' && (
            <p role="alert" className="rounded-xl border border-coral-dark/20 bg-coral-light/30 px-4 py-3 text-sm leading-relaxed text-coral-dark">
              {salah}
            </p>
          )}
          <Button type="submit" variant="kuning" disabled={sibuk} className="min-h-12 w-full text-base">
            {sibuk ? 'Menyimpan…' : buatUsername ? 'Simpan username dan PIN' : 'Simpan PIN baru'}
          </Button>
        </form>

        {sukarela ? (
          <Button asChild variant="outline" className="mt-4 w-full">
            <Link to="/profil">Kembali ke profil</Link>
          </Button>
        ) : (
          <Button variant="outline" onClick={() => void keluar()} className="mt-4 w-full">
            <SignOut size={18} aria-hidden />
            Keluar
          </Button>
        )}
      </div>
    </main>
  );
}
