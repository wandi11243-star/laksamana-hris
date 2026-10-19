import { useState } from 'react';
import { pesanError, type KpiDivisi } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

// Team KPI is read-first (phase 1 shows). Template + realisation writes
// stay behind kpiInputAktif; the server answers 403 fitur_nonaktif while
// the mentor items (per-Divisi list) are undecided.
export function Kpi() {
  const kini = new Date();
  const [divisi, setDivisi] = useState('bar');
  const [bulan, setBulan] = useState(`${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}`);
  const lihat = useQueryAman(['kelola-kpi', divisi, bulan], () =>
    klien.get<KpiDivisi>(`/hris/kpi?divisi=${encodeURIComponent(divisi)}&bulan=${bulan}`),
  );
  const [nilai, setNilai] = useState<Record<string, string>>({});
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');

  const simpan = async (itemId: string) => {
    const mentah = nilai[itemId] ?? '';
    if (mentah.trim() === '' || !Number.isFinite(Number(mentah))) {
      setSalah('Isi realisasi berupa angka.');
      return;
    }
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/kpi/realisasi', { item_id: itemId, bulan, nilai: Number(mentah) });
      setOk('Realisasi tersimpan.');
      void lihat.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan realisasi.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">KPI tim</h1>
      <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Divisi
          <input value={divisi} onChange={(e) => setDivisi(e.target.value)} className="input-teks" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Bulan
          <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className="input-teks" />
        </label>
      </div>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      {lihat.isPending || lihat.isError ? (
        <StatusAsync
          status={lihat.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={lihat.error ? pesanError((lihat.error as { code?: string }).code ?? '', 'Gagal memuat KPI.') : ''}
          cobaLagi={() => lihat.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (
        <div className="kartu">
          <p className="font-semibold text-ink">{lihat.data.divisi}: {lihat.data.skor ?? '–'}% (lengkap {lihat.data.kelengkapan}%)</p>
          {(lihat.data.item ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-steel">Daftar item per divisi menunggu keputusan.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {lihat.data.item.map((it) => (
                <li key={it.id} className="rounded-xl bg-surface p-3">
                  <p className="text-sm font-semibold text-ink">{it.nama}</p>
                  <p className="text-xs text-steel">Target {it.target} · realisasi {it.nilai ?? '–'} · capaian {it.capaian ?? '–'}% · bobot {it.bobot}</p>
                  <div className="mt-2 flex gap-2">
                    <input
                      value={nilai[it.id] ?? ''}
                      onChange={(e) => setNilai((s) => ({ ...s, [it.id]: e.target.value }))}
                      inputMode="decimal"
                      aria-label={`Realisasi ${it.nama}`}
                      placeholder="Realisasi"
                      className="input-teks min-w-0 flex-1 text-sm"
                    />
                    <button type="button" onClick={() => void simpan(it.id)} className="btn btn-primer">
                      Simpan
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
