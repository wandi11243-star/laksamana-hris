import { useState } from 'react';
import { pesanError, type Tiket } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

const BERIKUTNYA: Record<string, string> = {
  Diminta: 'Diproses',
  Diproses: 'Review',
  Review: 'Selesai',
};

// Kelola tickets: same create form as crew, plus forward-only advance with
// the BD version guard (stale berubah reloads the list).
export function TiketKelola() {
  const daftar = useQueryAman(['kelola-tiket'], () => klien.get<Tiket[]>('/hris/coordination'));
  const [judul, setJudul] = useState('');
  const [tujuan, setTujuan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kirim = async () => {
    if (judul.trim() === '' || tujuan.trim() === '') {
      setSalah('Isi judul dan divisi tujuan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/coordination', { judul: judul.trim(), keDivisi: tujuan.trim() });
      setJudul('');
      setTujuan('');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membuat tiket.');
    } finally {
      setSibuk(false);
    }
  };

  const maju = async (t: Tiket) => {
    const lanjut = BERIKUTNYA[t.status];
    if (!lanjut || t.berubah == null) return;
    setSalah('');
    try {
      await klien.patch(`/hris/coordination/${t.id}`, { status: lanjut, berubah: t.berubah });
      void daftar.refetch();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'already_decided')) {
        setSalah('Tiket sudah berubah. Daftar dimuat ulang.');
        void daftar.refetch();
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memajukan tiket.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Tiket</h1>
      <section aria-label="Buat tiket" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Buat tiket</h2>
        <div className="mt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Judul
            <input value={judul} onChange={(e) => setJudul(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Divisi tujuan
            <input value={tujuan} onChange={(e) => setTujuan(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
          <button type="button" onClick={() => void kirim()} disabled={sibuk} className="min-h-11 rounded bg-emas px-4 py-2 font-semibold text-white disabled:opacity-60">
            {sibuk ? 'Mengirim…' : 'Kirim tiket'}
          </button>
        </div>
      </section>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat tiket.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">Belum ada tiket.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((t) => (
            <li key={t.id} className="rounded border border-garis bg-white p-3">
              <p className="text-sm font-semibold">{t.judul}</p>
              <p className="text-xs text-bisik">{t.dariDivisi} ke {t.keDivisi} · {t.status}</p>
              {t.detail !== '' && <p className="mt-1 text-sm">{t.detail}</p>}
              {BERIKUTNYA[t.status] && (
                <button
                  type="button"
                  onClick={() => void maju(t)}
                  className="mt-2 min-h-11 w-full rounded bg-emas px-3 text-sm font-semibold text-white md:w-auto"
                >
                  Maju ke {BERIKUTNYA[t.status]}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
