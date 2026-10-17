import { useState } from 'react';
import * as XLSX from 'xlsx';
import { pesanError, type RekapMeal, type TarifMeal } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// Meal allowance: rates, live preview vs locked snapshot, period lock
// (refused on non-empty queue), Excel export via SheetJS (tarball, no CVE).
export function UangMakan() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const tarifs = useQueryAman(['kelola-tarif'], () => klien.get<TarifMeal[]>('/hris/meal/tarifs'));
  const rekap = useQueryAman(['kelola-meal', bulan], () => klien.get<RekapMeal>(`/hris/meal?bulan=${bulan}`));
  const [divisi, setDivisi] = useState('');
  const [nominal, setNominal] = useState('');
  const [dari, setDari] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const simpanTarif = async () => {
    if (nominal.trim() === '' || dari === '') {
      setSalah('Isi nominal dan berlaku-dari.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/meal/tarifs', {
        ...(divisi.trim() === '' ? {} : { divisi: divisi.trim() }),
        nominal: Number(nominal),
        berlaku_dari: dari,
      });
      setDivisi('');
      setNominal('');
      setOk('Tarif tersimpan.');
      void tarifs.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan tarif.');
    } finally {
      setSibuk(false);
    }
  };

  const hapusTarif = async (id: string) => {
    setSalah('');
    try {
      await klien.del(`/hris/meal/tarifs/${id}`);
      void tarifs.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus tarif.');
    }
  };

  const kunci = async () => {
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/meal/lock', { bulan });
      setOk(`Periode ${bulan} dikunci.`);
      void rekap.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengunci periode.');
    }
  };

  const ekspor = () => {
    const r = rekap.data;
    if (!r) return;
    const baris = r.baris.map((b) => ({
      user_id: b.user_id,
      nama: b.nama,
      divisi: b.divisi,
      grade: b.grade,
      hari_hadir: b.hari_hadir,
      nominal: b.nominal,
      total: b.total,
    }));
    const lembar = XLSX.utils.json_to_sheet(baris);
    const buku = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(buku, lembar, bulan);
    XLSX.writeFile(buku, `uang-makan-${bulan}${r.terkunci ? '' : '-draft'}.xlsx`);
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Uang makan</h1>
      <label className="flex max-w-48 flex-col gap-1 text-sm font-medium text-ink">
        Periode
        <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className="input-teks" />
      </label>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      {rekap.isPending || rekap.isError ? (
        <StatusAsync
          status={rekap.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={rekap.error ? pesanError((rekap.error as { code?: string }).code ?? '', 'Gagal memuat rekap.') : ''}
          cobaLagi={() => rekap.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (
        <section aria-label="Rekap periode" className="kartu">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-ink">Total Rp{(rekap.data?.total ?? 0).toLocaleString('id-ID')}{rekap.data?.terkunci ? '' : ' (draf)'}</p>
            {!rekap.data?.terkunci && (
              <button type="button" onClick={() => void kunci()} className="btn btn-primer">
                Kunci periode
              </button>
            )}
          </div>
          <ul className="mt-3 flex flex-col gap-1">
            {(rekap.data?.baris ?? []).map((b) => (
              <li key={b.user_id} className="flex justify-between text-sm text-ink">
                <span>{b.nama} · {b.hari_hadir} hari</span>
                <span>Rp{b.total.toLocaleString('id-ID')}</span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={ekspor} className="btn btn-sekunder mt-3 w-full md:w-auto">
            Ekspor Excel
          </button>
        </section>
      )}

      <section aria-label="Tarif" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">Tarif</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Divisi (kosong = semua)
            <input value={divisi} onChange={(e) => setDivisi(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Nominal rupiah
            <input type="number" min={0} value={nominal} onChange={(e) => setNominal(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Berlaku dari
            <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} className="input-teks" />
          </label>
        </div>
        <button type="button" onClick={() => void simpanTarif()} disabled={sibuk} className="btn btn-primer mt-3 disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Simpan tarif'}
        </button>
        <ul className="mt-3 flex flex-col gap-1">
          {(tarifs.data ?? []).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 text-sm text-ink">
              <span>{t.divisi}{t.grade !== '' ? `/${t.grade}` : ''} · Rp{t.nominal.toLocaleString('id-ID')} sejak {t.berlaku_dari}</span>
              <button type="button" onClick={() => void hapusTarif(t.id)} aria-label={`Hapus tarif ${t.divisi}`} className="min-h-11 px-2 text-sm text-coral-dark">
                Hapus
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
