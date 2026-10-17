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
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Tiket</h1>
      <section aria-label="Buat tiket" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">Buat tiket</h2>
        <div className="mt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Judul
            <input value={judul} onChange={(e) => setJudul(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Divisi tujuan
            <input value={tujuan} onChange={(e) => setTujuan(e.target.value)} className="input-teks" />
          </label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          <button type="button" onClick={() => void kirim()} disabled={sibuk} className="btn btn-primer disabled:opacity-60">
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
        <p role="status" className="kartu text-sm text-steel">Belum ada tiket.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((t) => (
            <li key={t.id} className="kartu">
              <p className="text-sm font-semibold text-ink">{t.judul}</p>
              <p className="text-xs text-steel">{t.dariDivisi} ke {t.keDivisi} · {t.status}</p>
              {t.detail !== '' && <p className="mt-1 text-sm text-ink">{t.detail}</p>}
              {BERIKUTNYA[t.status] && (
                <button
                  type="button"
                  onClick={() => void maju(t)}
                  className="btn btn-primer mt-2 w-full md:w-auto"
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
