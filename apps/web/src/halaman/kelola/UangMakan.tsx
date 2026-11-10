import { useState } from 'react';
import { pesanError, type RekapMeal, type TarifMeal } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ApiError, klien } from '../../lib/api';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';
import { KonfirmasiBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { labelTanggalPanjang } from '@/lib/tanggal-wib';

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
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [tanyaKunci, setTanyaKunci] = useState(false);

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

  const ekspor = async () => {
    const r = rekap.data;
    if (!r || eksporSibuk) return;
    setEksporSibuk(true);
    try {
      const baris = r.baris.map((b) => ({
        user_id: b.user_id,
        nama: b.nama,
        divisi: b.divisi,
        grade: b.grade,
        hari_hadir: b.hari_hadir,
        nominal: b.nominal,
        total: b.total,
      }));
      await eksporXlsx(`uang-makan-${bulan}${r.terkunci ? '' : '-draft'}.xlsx`, [[bulan, baris]]);
    } finally {
      setEksporSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Uang makan</h1>
      <Label className="max-w-48">
        Periode
        <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
      </Label>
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
        <section aria-label="Rekap periode" className={cardVariants()}>
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-ink">Total Rp{(rekap.data?.total ?? 0).toLocaleString('id-ID')}{rekap.data?.terkunci ? '' : ' (draf)'}</p>
            {!rekap.data?.terkunci && <Button onClick={() => setTanyaKunci(true)}>Kunci periode</Button>}
          </div>
          <ul className="mt-3 flex flex-col gap-1">
            {(rekap.data?.baris ?? []).map((b) => (
              <li key={b.user_id} className="flex justify-between text-sm text-ink">
                <span>{b.nama} · {b.hari_hadir} hari</span>
                <span>Rp{b.total.toLocaleString('id-ID')}</span>
              </li>
            ))}
          </ul>
          <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk} className="mt-3 w-full md:w-auto">
            {eksporSibuk ? 'Mengekspor…' : 'Ekspor Excel'}
          </Button>
          <LembarBawah
            pusat
            ukuran="ringkas"
            terbuka={tanyaKunci}
            tutup={() => { if (!sibuk) setTanyaKunci(false); }}
            judul="Kunci periode?"
            sibuk={sibuk}
          >
            <KonfirmasiBuang
              judul={`Kunci periode ${bulan}?`}
              deskripsi="Mengunci periode membekukan Uang makan dan Rekap absensi bulan ini. Perubahan absensi dan persetujuan terkait untuk tanggal di bulan ini akan ditolak."
              teksLanjut="Kembali"
              teksBuang={sibuk ? 'Mengunci…' : 'Kunci periode'}
              lanjut={() => setTanyaKunci(false)}
              buang={() => { setTanyaKunci(false); void kunci(); }}
            />
          </LembarBawah>
        </section>
      )}

      <section aria-label="Tarif" className={cardVariants()}>
        <CardTitle>Tarif</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Divisi (kosong = semua)
            <Input value={divisi} onChange={(e) => setDivisi(e.target.value)} />
          </Label>
          <Label>
            Nominal rupiah
            <Input type="number" min={0} value={nominal} onChange={(e) => setNominal(e.target.value)} />
          </Label>
          <Label>
            Berlaku dari
            <Input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
          </Label>
        </CardContent>
        <Button onClick={() => void simpanTarif()} disabled={sibuk} className="mt-3">
          {sibuk ? 'Menyimpan…' : 'Simpan tarif'}
        </Button>
        <ul className="mt-3 flex flex-col gap-1">
          {(tarifs.data ?? []).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 text-sm text-ink">
              <span>{t.divisi}{t.grade !== '' ? `/${t.grade}` : ''} · Rp {t.nominal.toLocaleString('id-ID')} sejak {labelTanggalPanjang(t.berlaku_dari)}</span>
              <Button variant="ghost" size="sm" onClick={() => void hapusTarif(t.id)} aria-label={`Hapus tarif ${t.divisi}`} className="text-destructive">
                Hapus
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
