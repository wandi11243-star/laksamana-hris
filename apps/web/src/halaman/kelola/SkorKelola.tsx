import { useState } from 'react';
import { pesanError, type PeopleScore, type SkorFormula, type SkorListResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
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
  const daftar = useQueryAman(['kelola-skor', bulan], () => klien.get<SkorListResponse>(`/hris/skor?bulan=${bulan}`));
  const formula = useQueryAman(['kelola-formula'], () => klien.get<SkorFormula>('/hris/skor/formula'));
  const [bobot, setBobot] = useState<Record<string, string>>({});
  const [berlaku, setBerlaku] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [hitungJalan, setHitungJalan] = useState(false);

  // The list endpoint answers one object per month, never a bare list;
  // the array check keeps very old servers rendering instead of crashing.
  const daftarSkor: PeopleScore[] = Array.isArray(daftar.data) ? daftar.data : (daftar.data?.skor ?? []);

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

  const hitung = async () => {
    setHitungJalan(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/skor/hitung', { bulan });
      setOk(`Skor ${bulan} dihitung.`);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghitung skor.');
    } finally {
      setHitungJalan(false);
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
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Skor</h1>
      <Label className="max-w-48">
        Bulan
        <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
      </Label>

      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat skor.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : daftarSkor.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada skor bulan ini. Hitung dulu lewat tombol di bawah.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {daftarSkor.map((s) => (
            <li key={s.user_id} className={cardVariants()}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{s.nama || s.user_id}: {s.skor}</p>
                <span className="text-xs text-steel">{s.diranking ? `lengkap ${s.kelengkapan}%` : 'tak diranking'}{s.terkunci ? ' · terkunci' : ''}</span>
              </div>
              <p className="mt-1 text-xs text-steel">
                {Object.entries(s.komponen).map(([nama, k]) => `${nama} ${k.skor}`).join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2">
        <Button onClick={() => void hitung()} disabled={hitungJalan} className="w-full">
          {hitungJalan && <span aria-hidden className="spinner" />}
          {hitungJalan ? 'Menghitung…' : `Hitung skor ${bulan}`}
        </Button>
        <Button variant="bahaya" onClick={() => void kunci()} className="w-full">
          Kunci bulan {bulan} permanen
        </Button>
      </div>

      <section aria-label="Formula" className={cardVariants()}>
        <CardTitle>Formula (versi {formula.data?.versi ?? '…'})</CardTitle>
        <p className="mt-1 text-sm text-steel">Bobot komponen aktif dinormalisasi saat skor dihitung. Pelatihan tidak termasuk People Score.</p>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Object.entries(formula.data?.komponen ?? {}).map(([nama, nilai]) => (
            <Label key={nama}>
              <span className="capitalize">{nama}</span>
              <Input
                type="number"
                min={0}
                value={bobot[nama] ?? String(nilai)}
                onChange={(e) => setBobot((b) => ({ ...b, [nama]: e.target.value }))}
              />
            </Label>
          ))}
        </CardContent>
        <Label className="mt-3 max-w-48">
          Berlaku dari
          <Input type="date" value={berlaku} onChange={(e) => setBerlaku(e.target.value)} />
        </Label>
        <Button onClick={() => void simpanFormula()} disabled={sibuk} className="mt-3">
          {sibuk ? 'Menyimpan…' : 'Simpan formula baru'}
        </Button>
      </section>
    </div>
  );
}
