import { useState } from 'react';
import { pesanError, type KalenderHari } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

// HR holiday calendar: add/remove days. National import lives server-side.
export function KalenderKelola() {
  const [tahun, setTahun] = useState(String(new Date().getFullYear()));
  const daftar = useQueryAman(['kelola-kalender', tahun], () =>
    klien.get<KalenderHari[]>(`/hris/calendar?dari=${tahun}-01-01&sampai=${tahun}-12-31`),
  );
  const [tanggal, setTanggal] = useState('');
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('NASIONAL');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const tambah = async () => {
    if (tanggal === '' || nama.trim() === '') {
      setSalah('Isi tanggal dan nama hari libur.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/calendar', { tanggal, nama: nama.trim(), jenis });
      setTanggal('');
      setNama('');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menambah hari libur.');
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async (id: string) => {
    setSalah('');
    try {
      await klien.del(`/hris/calendar/${id}`);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Kalender libur</h1>
      <label className="flex max-w-48 flex-col gap-1 text-sm font-medium text-ink">
        Tahun
        <input type="number" value={tahun} onChange={(e) => setTahun(e.target.value)} className="input-teks" />
      </label>

      <section aria-label="Tambah hari libur" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">Tambah hari libur</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Tanggal
            <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Nama
            <input value={nama} onChange={(e) => setNama(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Jenis
            <select value={jenis} onChange={(e) => setJenis(e.target.value)} className="input-teks">
              <option value="NASIONAL">Nasional</option>
              <option value="PERUSAHAAN">Perusahaan</option>
            </select>
          </label>
        </div>
        {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
        <button type="button" onClick={() => void tambah()} disabled={sibuk} className="btn btn-primer mt-3 disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Tambah hari libur'}
        </button>
      </section>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat kalender.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="kartu text-sm text-steel">Belum ada hari libur tahun ini.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((h) => (
            <li key={h.id} className="kartu flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">{h.tanggal} · {h.nama}</p>
                <p className="text-xs text-steel">{h.jenis === 'NASIONAL' ? 'Libur nasional' : 'Libur perusahaan'}</p>
              </div>
              <button type="button" onClick={() => void hapus(h.id)} aria-label={`Hapus ${h.nama}`} className="btn btn-sekunder text-coral-dark">
                Hapus
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
