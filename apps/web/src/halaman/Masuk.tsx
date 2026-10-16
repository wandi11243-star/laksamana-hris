import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, pesanError } from '../lib/api';
import { useAuth } from '../lib/auth';

export function Masuk() {
  const { sesi, masuk } = useAuth();
  const nav = useNavigate();
  const [login, setLogin] = useState('');
  const [pin, setPin] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  if (sesi) {
    nav('/', { replace: true });
    return null;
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
      nav('/', { replace: true });
    } catch (err) {
      setSalah(err instanceof ApiError ? pesanError(err.code, err.message) : 'Tidak bisa masuk. Periksa koneksi lalu coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-11 w-11 place-items-center rounded bg-emas text-lg font-bold text-white">
          LM
        </span>
        <div>
          <h1 className="text-lg font-bold">HRIS Laksamana Muda</h1>
          <p className="text-sm text-bisik">Masuk dengan nama dan PIN.</p>
        </div>
      </div>
      <form onSubmit={(e) => void kirim(e)} className="mt-6 flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Nama
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoComplete="username"
            className="min-h-11 rounded border border-garis bg-white px-3 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          PIN
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            className="min-h-11 rounded border border-garis bg-white px-3 font-normal"
          />
        </label>
        {salah !== '' && (
          <p role="alert" className="text-sm font-medium text-ditolak">
            {salah}
          </p>
        )}
        <button
          type="submit"
          disabled={sibuk}
          className="min-h-11 rounded bg-emas px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          {sibuk ? 'Masuk…' : 'Masuk'}
        </button>
      </form>
    </div>
  );
}
