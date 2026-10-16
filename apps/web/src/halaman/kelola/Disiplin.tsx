import { useState } from 'react';
import { pesanError, type Pelanggaran } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

function bulanIni(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// HR discipline: violation records + void. Never hard-deleted server-side.
export function Disiplin() {
  const [bulan, setBulan] = useState(bulanIni());
  const daftar = useQueryAman(['kelola-disiplin', bulan], () =>
    klien.get<Pelanggaran[]>(`/hris/pelanggaran?dari=${bulan}-01&sampai=${bulan}-31`),
  );
  const [user, setUser] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [tingkat, setTingkat] = useState('RINGAN');
  const [keterangan, setKeterangan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const simpan = async () => {
    if (user.trim() === '' || tanggal === '') {
      setSalah('Isi id user dan tanggal.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/pelanggaran', {
        user: user.trim(), tanggal, tingkat, keterangan: keterangan.trim(),
      });
      setUser('');
      setTanggal('');
      setKeterangan('');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan pelanggaran.');
    } finally {
      setSibuk(false);
    }
  };

  const batal = async (id: string) => {
    setSalah('');
    try {
      await klien.post(`/hris/pelanggaran/${id}/batal`, {});
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Disiplin</h1>
      <label className="flex max-w-48 flex-col gap-1 text-sm font-medium">
        Bulan
        <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className="min-h-11 rounded border border-garis bg-white px-2 font-normal" />
      </label>

      <section aria-label="Catat pelanggaran" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Catat pelanggaran</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            ID user
            <input value={user} onChange={(e) => setUser(e.target.value)} placeholder="u-dwipa" className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Tanggal
            <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="min-h-11 rounded border border-garis px-2 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Tingkat
            <select value={tingkat} onChange={(e) => setTingkat(e.target.value)} className="min-h-11 rounded border border-garis bg-white px-2 font-normal">
              <option value="RINGAN">Ringan</option>
              <option value="SEDANG">Sedang</option>
              <option value="BERAT">Berat</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Keterangan
            <input value={keterangan} onChange={(e) => setKeterangan(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
        </div>
        {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-ditolak">{salah}</p>}
        <button type="button" onClick={() => void simpan()} disabled={sibuk} className="mt-3 min-h-11 rounded bg-emas px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Simpan pelanggaran'}
        </button>
      </section>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat pelanggaran.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">Tidak ada pelanggaran bulan ini.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((p) => (
            <li key={p.id} className="rounded border border-garis bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{p.nama} · {p.tingkat}</p>
                <span className="text-xs text-bisik">{p.status}</span>
              </div>
              <p className="text-xs text-bisik">{p.tanggal}{p.keterangan !== '' ? ` · ${p.keterangan}` : ''}</p>
              {p.status === 'AKTIF' && (
                <button type="button" onClick={() => void batal(p.id)} className="mt-2 min-h-11 rounded border border-garis px-3 text-sm font-medium text-ditolak">
                  Batalkan
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
