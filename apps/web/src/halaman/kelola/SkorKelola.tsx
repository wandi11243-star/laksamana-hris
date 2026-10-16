import { useState } from 'react';
import { pesanError, type PeopleScore, type SkorFormula } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// HR People Score: full list, per-person compute, month lock, versioned
// formula. Locked months are immutable server-side.
export function SkorKelola() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const daftar = useQueryAman(['kelola-skor', bulan], () => klien.get<PeopleScore[]>(`/hris/skor?bulan=${bulan}`));
  const formula = useQueryAman(['kelola-formula'], () => klien.get<SkorFormula>('/hris/skor/formula'));
  const [bobot, setBobot] = useState<Record<string, string>>({});
  const [berlaku, setBerlaku] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const simpanFormula = async () => {
    if (berlaku === '') {
      setSalah('Isi tanggal berlaku formula.');
      return;
    }
    const basis = formula.data?.komponen ?? {};
    const komponen: Record<string, number> = {};
    for (const k of Object.keys(basis)) {
      const mentah = bobot[k];
      komponen[k] = mentah === undefined || mentah === '' ? basis[k] ?? 0 : Number(mentah);
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/skor/formula', { komponen, berlaku_dari: berlaku });
      setBobot({});
      setOk('Formula baru tersimpan.');
      void formula.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan formula.');
    } finally {
      setSibuk(false);
    }
  };

  const kunci = async () => {
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/skor/kunci', { bulan });
      setOk(`Bulan ${bulan} dikunci permanen.`);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengunci bulan.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Skor</h1>
      <label className="flex max-w-48 flex-col gap-1 text-sm font-medium">
        Bulan
        <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className="min-h-11 rounded border border-garis bg-white px-2 font-normal" />
      </label>

      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-valid">{ok}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat skor.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">Belum ada skor bulan ini.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((s) => (
            <li key={s.user_id} className="rounded border border-garis bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{s.user_id}: {s.skor}</p>
                <span className="text-xs text-bisik">{s.diranking ? `lengkap ${s.kelengkapan}%` : 'tak diranking'}{s.terkunci ? ' · terkunci' : ''}</span>
              </div>
              <p className="mt-1 text-xs text-bisik">
                {Object.entries(s.komponen).map(([nama, k]) => `${nama} ${k.skor}`).join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      )}

      <button type="button" onClick={() => void kunci()} className="min-h-11 rounded border border-garis bg-white px-4 py-2 text-sm font-semibold text-ditolak">
        Kunci bulan {bulan} permanen
      </button>

      <section aria-label="Formula" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Formula (versi {formula.data?.versi ?? '…'})</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {Object.entries(formula.data?.komponen ?? {}).map(([nama, nilai]) => (
            <label key={nama} className="flex flex-col gap-1 text-sm font-medium">
              <span className="capitalize">{nama}</span>
              <input
                type="number"
                min={0}
                value={bobot[nama] ?? String(nilai)}
                onChange={(e) => setBobot((b) => ({ ...b, [nama]: e.target.value }))}
                className="min-h-11 rounded border border-garis px-3 font-normal"
              />
            </label>
          ))}
        </div>
        <label className="mt-3 flex max-w-48 flex-col gap-1 text-sm font-medium">
          Berlaku dari
          <input type="date" value={berlaku} onChange={(e) => setBerlaku(e.target.value)} className="min-h-11 rounded border border-garis px-2 font-normal" />
        </label>
        <button type="button" onClick={() => void simpanFormula()} disabled={sibuk} className="mt-3 min-h-11 rounded bg-emas px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Simpan formula baru'}
        </button>
      </section>
    </div>
  );
}
