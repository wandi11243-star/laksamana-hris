import { useState } from 'react';
import { pesanError, type MutasiItem, type SaldoRow } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

// HR balances: per-user list, manual adjust (reason required), ledger history.
export function Saldo() {
  const [cari, setCari] = useState('');
  const daftar = useQueryAman(['kelola-saldo', cari], () =>
    klien.get<SaldoRow[]>(`/hris/balances${cari.trim() === '' ? '' : `?user=${encodeURIComponent(cari.trim())}`}`),
  );
  const [user, setUser] = useState('');
  const [jenis, setJenis] = useState('CUTI');
  const [delta, setDelta] = useState('');
  const [catatan, setCatatan] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [riwayatUser, setRiwayatUser] = useState<string | null>(null);
  const riwayat = useQueryAman(['kelola-mutasi', riwayatUser ?? ''], () =>
    klien.get<MutasiItem[]>(`/hris/balances/mutations?user=${encodeURIComponent(riwayatUser ?? '')}`),
    { enabled: riwayatUser !== null });

  const sesuaikan = async () => {
    if (user.trim() === '' || delta.trim() === '' || catatan.trim() === '') {
      setSalah('Isi user, delta, dan catatan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/balances/adjust', {
        user: user.trim(), jenis, delta: Number(delta), catatan: catatan.trim(),
      });
      setUser('');
      setDelta('');
      setCatatan('');
      setOk('Saldo disesuaikan.');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyesuaikan saldo.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Saldo cuti dan PH</h1>
      <input
        value={cari}
        onChange={(e) => setCari(e.target.value)}
        placeholder="Cari id user (kosong = lingkup sendiri)"
        aria-label="Cari user"
        className="input-teks max-w-md text-sm"
      />

      <section aria-label="Penyesuaian manual" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">Penyesuaian manual</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            ID user
            <input value={user} onChange={(e) => setUser(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Jenis
            <select value={jenis} onChange={(e) => setJenis(e.target.value)} className="input-teks">
              <option value="CUTI">Cuti</option>
              <option value="PH">PH</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Delta (+/- hari)
            <input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Catatan (wajib)
            <input value={catatan} onChange={(e) => setCatatan(e.target.value)} className="input-teks" />
          </label>
        </div>
        {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
        {ok !== '' && <p role="status" className="mt-2 text-sm font-medium text-moss-dark">{ok}</p>}
        <button type="button" onClick={() => void sesuaikan()} disabled={sibuk} className="btn btn-primer mt-3 disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Simpan penyesuaian'}
        </button>
      </section>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat saldo.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((r) => (
            <li key={r.user_id} className="kartu">
              <p className="text-sm font-semibold text-ink">{r.nama}</p>
              <p className="text-xs text-steel">PH {r.PH.saldo} · Cuti {r.CUTI.saldo}</p>
              <button type="button" onClick={() => setRiwayatUser(riwayatUser === r.user_id ? null : r.user_id)} className="btn btn-sekunder mt-2">
                {riwayatUser === r.user_id ? 'Tutup riwayat' : 'Lihat riwayat'}
              </button>
              {riwayatUser === r.user_id && (
                <div className="mt-2">
                  {riwayat.isPending || riwayat.isError ? (
                    <p className="text-sm text-steel">{riwayat.isPending ? 'Memuat…' : 'Gagal memuat riwayat.'}</p>
                  ) : (riwayat.data ?? []).length === 0 ? (
                    <p className="text-sm text-steel">Belum ada mutasi.</p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {(riwayat.data ?? []).map((m) => (
                        <li key={m.id} className="text-xs text-steel">
                          {m.tanggal} · {m.jenis} {m.delta > 0 ? '+' : ''}{m.delta} · {m.sumber}{m.catatan !== '' ? ` · ${m.catatan}` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
