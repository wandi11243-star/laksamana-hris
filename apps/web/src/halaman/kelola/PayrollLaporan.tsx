import { useState } from 'react';
import { ChartBar, Download, UploadSimple } from '@phosphor-icons/react';
import type { Divisi } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Pilih } from '@/komponen/Pilih';
import { useSaklarNominal } from '../../komponen/SaklarNominal';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { klien } from '../../lib/api';
import { muatLaporan } from '../../lib/payroll-api';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { namaBulan } from '../../lib/payroll/persetujuan';
import { ImporGajiTalenta } from './ImporGajiTalenta';

// Payroll cost report (Task 7): month + division filter over the frozen
// snapshot, xlsx export. The server audits every view and answers nothing for
// a month that is not locked yet.

// Gajian tanggal 5 mengerjakan bulan lalu, so the report opens there too.
function bulanLalu(): string {
  const k = new Date();
  k.setDate(1);
  k.setMonth(k.getMonth() - 1);
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

export function PayrollLaporan() {
  const [bulan, setBulan] = useState(bulanLalu());
  const [divisi, setDivisi] = useState('');
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [impor, setImpor] = useState(false);
  const [kabar, setKabar] = useState('');
  const daring = useDaring();
  const bolehImpor = useToday().data?.lingkup === 'semua';
  const { rp, tombol: tombolMata } = useSaklarNominal('nominal laporan gaji');

  const divisiQ = useQueryAman(['laporan-divisi'], async (): Promise<Divisi[]> => {
    try {
      const jawab = await klien.get<Divisi[]>('/hris/kelola/divisi');
      return Array.isArray(jawab) ? jawab : [];
    } catch {
      return [];
    }
  });
  const laporanQ = useQueryAman(['laporan-payroll', bulan, divisi], () => muatLaporan(bulan, divisi === '' ? undefined : divisi));
  const laporan = laporanQ.data ?? null;

  const ekspor = async () => {
    if (eksporSibuk || !laporan || laporan.baris.length === 0) return;
    setEksporSibuk(true);
    setSalah('');
    try {
      const lembar = laporan.baris.map((b) => ({ kru: b.user_id, nama: b.nama, divisi: b.divisi, total: b.total }));
      await eksporXlsx(`laporan-payroll-${bulan}${divisi === '' ? '' : `-${divisi}`}.xlsx`, [[bulan, lembar]]);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengekspor laporan.');
    } finally {
      setEksporSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Laporan payroll" className={cardVariants({ variant: 'teal' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <ChartBar size={18} aria-hidden /> Biaya perusahaan bulan {bulan}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="judul-halaman text-ink">Laporan payroll</h1>
          {tombolMata}
          <Badge variant="netral">{bulan}</Badge>
          {laporan ? <Badge variant="sukses">Terkunci</Badge> : <Badge variant="tunggu">Belum terkunci</Badge>}
        </div>
        <p className="mt-3 text-sm text-steel">
          Total biaya{' '}
          <span className="text-[24px] font-semibold tracking-tight text-ink">{rp(laporan?.total ?? 0)}</span>
          <span> · {laporan?.jumlah_orang ?? 0} orang{divisi !== '' ? ` · ${divisi}` : ''}</span>
        </p>
      </section>
      {bolehImpor && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => { setKabar(''); setImpor(true); }}>
            <UploadSimple size={18} aria-hidden /> Impor dari Talenta
          </Button>
          {kabar !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{kabar}</p>}
        </div>
      )}
      {impor && (
        <ImporGajiTalenta
          tutup={() => setImpor(false)}
          selesai={(h) => {
            setImpor(false);
            setBulan(h.bulan);
            setDivisi('');
            setKabar(`Gaji ${namaBulan(h.bulan)} tersimpan untuk ${h.jumlah_orang} orang.`);
          }}
        />
      )}
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      <section aria-label="Filter" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Bulan
            <Input ukuran="filter" type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
          </Label>
          <Pilih label="Divisi" nilai={divisi} ubah={setDivisi} opsi={[{ kunci: '', label: 'Semua divisi' }, ...(divisiQ.data ?? []).map((d) => ({ kunci: d.nama, label: d.nama }))]} />
        </CardContent>
      </section>

      <section aria-label="Rincian divisi" className={cardVariants()}>
        <CardTitle>Rincian · {divisi === '' ? 'semua divisi' : divisi}</CardTitle>
        <StatusAsync
          status={laporanQ.isPending ? 'memuat' : laporanQ.isError ? 'gagal' : 'siap'}
          kosong={false}
          salah="Gagal memuat laporan payroll."
          cobaLagi={() => laporanQ.refetch()}
          offline={!daring}
        >
          {() => (
            !laporan || laporan.baris.length === 0 ? (
              <p className="mt-2 text-sm text-steel">
                {laporan ? 'Tidak ada baris untuk filter ini.' : `Laporan ${bulan} muncul setelah gaji bulan ini dikunci di layar Gaji Bulanan.`}
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-steel">
                      <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                      <th scope="col" className="py-1 pr-2 font-medium">Divisi</th>
                      <th scope="col" className="py-1 pr-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {laporan.baris.map((b) => (
                      <tr key={b.user_id} className="border-t border-hairline-soft text-ink">
                        <td className="py-1 pr-2">{b.nama}</td>
                        <td className="py-1 pr-2">{b.divisi}</td>
                        <td className="py-1 pr-2 text-right">{rp(b.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </StatusAsync>
        <div className="mt-3">
          <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk || !laporan || laporan.baris.length === 0}>
            <Download size={18} aria-hidden /> {eksporSibuk ? 'Mengekspor…' : 'Ekspor xlsx'}
          </Button>
        </div>
      </section>
    </div>
  );
}
