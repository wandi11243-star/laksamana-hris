import { useMemo, useState } from 'react';
import { DownloadSimple, FileCsv, ShieldCheck } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import {
  BATAS_SELISIH,
  bandingCsv,
  buatCsvHasil,
  cariNamaKembar,
  labelStatusParalel,
  periksaCsv,
  ringkasBanding,
  statusBaris,
  type HasilBaris,
  type StatusParalel,
} from '../../../lib/payroll/paralel-check';
import type { BarisRun } from '../../../lib/payroll-api';

export interface BandingTalentaProps {
  bulan: string;
  baris: BarisRun[];
}

type Saring = 'semua' | StatusParalel;

const CHIP: { kunci: Saring; label: string }[] = [
  { kunci: 'semua', label: 'Semua' },
  { kunci: 'cocok', label: 'Cocok' },
  { kunci: 'selisih', label: 'Selisih' },
  { kunci: 'tanpa-run', label: 'Hanya di Talenta' },
  { kunci: 'tanpa-talenta', label: 'Hanya di run' },
];

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

function bacaTeks(berkas: File): Promise<string> {
  return new Promise((selesai, gagal) => {
    const baca = new FileReader();
    baca.onload = () => selesai(typeof baca.result === 'string' ? baca.result : '');
    baca.onerror = () => gagal(new Error('Berkas tidak bisa dibaca.'));
    baca.readAsText(berkas);
  });
}

interface Hasil {
  nama: string;
  hasil: HasilBaris[];
  lolosSemua: boolean;
  dilewati: number;
  kembar: string[];
}

// Parallel check against a Talenta export for a locked month. The CSV is read
// and compared inside the browser; nothing is sent to any server.
export function BandingTalenta({ bulan, baris }: BandingTalentaProps) {
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [galat, setGalat] = useState('');
  const [saring, setSaring] = useState<Saring>('semua');

  const run = useMemo(() => baris.map((b) => ({ nama: b.nama, thp: b.slip.thp })), [baris]);

  const pilihBerkas = async (berkas: File | undefined) => {
    setHasil(null);
    setGalat('');
    setSaring('semua');
    if (!berkas) return;
    let isi: string;
    try {
      isi = await bacaTeks(berkas); // FileReader's UTF-8 decode already drops a BOM
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Berkas tidak bisa dibaca.');
      return;
    }
    const cek = periksaCsv(isi);
    if (cek.kosong) {
      setGalat('Berkas kosong. Pilih CSV ekspor Talenta yang berisi nama dan THP.');
      return;
    }
    if (cek.titikKoma) {
      setGalat(
        'Berkas ini memakai titik koma (;) sebagai pemisah, jadi tidak terbaca. Buka di Excel, simpan ulang sebagai CSV dengan pemisah koma, lalu pilih lagi.',
      );
      return;
    }
    if (cek.baris.length === 0) {
      setGalat(
        'Tidak ada baris yang terbaca. Pastikan kolom pertama nama, kolom kedua THP dalam rupiah bulat, dipisah koma.',
      );
      return;
    }
    const banding = bandingCsv(isi, run);
    setHasil({
      nama: berkas.name,
      hasil: banding.hasil,
      lolosSemua: banding.lolosSemua,
      dilewati: cek.dilewati,
      kembar: cariNamaKembar(cek.baris, run),
    });
  };

  const unduh = () => {
    if (!hasil) return;
    const blob = new Blob([buatCsvHasil(hasil.hasil)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `banding-talenta-${bulan}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const ringkas = hasil ? ringkasBanding(hasil.hasil) : null;
  const tampil = hasil ? hasil.hasil.filter((h) => saring === 'semua' || statusBaris(h) === saring) : [];
  const hitungChip = (k: Saring): number =>
    !hasil ? 0 : k === 'semua' ? hasil.hasil.length : hasil.hasil.filter((h) => statusBaris(h) === k).length;

  return (
    <section aria-label="Bandingkan dengan Talenta" className={`${cardVariants()} flex flex-col gap-4`}>
      <div>
        <CardTitle className="text-xl">Bandingkan dengan Talenta</CardTitle>
        <p className="mt-1 text-sm text-steel">
          Cocokkan THP gaji {bulan} yang sudah terkunci dengan ekspor CSV Talenta, orang per orang.
        </p>
      </div>

      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <ShieldCheck size={18} weight="bold" className="shrink-0 text-moss-dark" aria-hidden />
        Berkas dibaca dan dibandingkan di browser ini saja, tidak dikirim ke server.
      </p>

      <div className="flex flex-col gap-1.5">
        <Label>
          Berkas CSV Talenta
          <Input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void pilihBerkas(e.target.files?.[0])}
          />
        </Label>
        <p className="text-xs text-steel">
          Format: pemisah koma, kolom <span className="font-mono">nama,thp</span>, THP rupiah bulat tanpa desimal
          (titik ribuan boleh). Baris pertama dilewati bila memuat kata &quot;nama&quot;. File Excel dengan titik koma
          perlu disimpan ulang sebagai CSV koma. Selisih Rp{BATAS_SELISIH} atau lebih dihitung gagal.
        </p>
      </div>

      {galat !== '' && (
        <p role="alert" className="rounded-xl border border-coral-light bg-coral-light/30 p-3.5 text-sm font-medium text-coral-dark">
          {galat}
        </p>
      )}

      {hasil && ringkas && (
        <div className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-xs text-steel">
            <FileCsv size={16} aria-hidden />
            <span className="min-w-0 break-all">{hasil.nama}</span>
          </p>

          {hasil.dilewati > 0 && (
            <p role="status" className="text-xs font-medium text-coral-dark">
              {hasil.dilewati} baris dilewati karena nominalnya tidak terbaca (misalnya judul kolom berbahasa Inggris).
            </p>
          )}
          {hasil.kembar.length > 0 && (
            <p role="alert" className="text-xs font-medium text-coral-dark">
              Nama kembar dibaca sebagai satu orang, jadi periksa manual: {hasil.kembar.join(', ')}.
            </p>
          )}

          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            {hasil.lolosSemua ? (
              <Badge variant="sukses">Semua cocok</Badge>
            ) : (
              <Badge variant="tolak">Ada yang tidak cocok</Badge>
            )}
          </p>

          <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[
              ['Cocok', ringkas.cocok],
              ['Selisih', ringkas.selisih],
              ['Ada di Talenta saja', ringkas.tanpaRun],
              ['Ada di run saja', ringkas.tanpaTalenta],
            ].map(([label, n]) => (
              <div key={label} className="rounded-xl border border-hairline bg-surface p-3">
                <dt className="text-xs text-steel">{label}</dt>
                <dd className="mt-0.5 text-xl font-semibold tracking-tight text-ink">{n}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Saring hasil">
            {CHIP.map((c) => (
              <Button
                key={c.kunci}
                size="sm"
                variant={saring === c.kunci ? 'default' : 'outline'}
                aria-pressed={saring === c.kunci}
                onClick={() => setSaring(c.kunci)}
              >
                {c.label} ({hitungChip(c.kunci)})
              </Button>
            ))}
            <Button size="sm" variant="outline" onClick={unduh} className="sm:ml-auto">
              <DownloadSimple size={16} aria-hidden />
              Unduh hasil CSV
            </Button>
          </div>

          {tampil.length === 0 ? (
            <p className="text-sm text-steel">Tidak ada baris pada saringan ini.</p>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-hairline text-xs text-steel">
                      <th scope="col" className="py-2 pr-3 font-semibold">Nama</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">THP HRIS</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">THP Talenta</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">Selisih</th>
                      <th scope="col" className="py-2 pl-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tampil.map((h, i) => {
                      const st = statusBaris(h);
                      return (
                        <tr
                          key={`${h.kunci}-${i}`}
                          className={`border-b border-hairline-soft ${st === 'cocok' ? '' : 'bg-coral-light/30'}`}
                        >
                          <th scope="row" className="py-2 pr-3 font-medium text-ink">{h.kunci}</th>
                          <td className="px-3 py-2 text-right tabular-nums">{st === 'tanpa-run' ? '-' : rp(h.hris)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{st === 'tanpa-talenta' ? '-' : rp(h.talenta)}</td>
                          <td className={`px-3 py-2 text-right tabular-nums ${st === 'cocok' ? '' : 'font-semibold text-coral-dark'}`}>
                            {rp(h.selisih)}
                          </td>
                          <td className="py-2 pl-3">
                            <Badge variant={st === 'cocok' ? 'sukses' : 'tolak'}>{labelStatusParalel(st)}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul aria-label="Hasil per orang" className="flex flex-col gap-2 md:hidden">
                {tampil.map((h, i) => {
                  const st = statusBaris(h);
                  return (
                    <li
                      key={`${h.kunci}-${i}`}
                      className={`flex flex-col gap-1.5 rounded-xl border p-3 ${
                        st === 'cocok' ? 'border-hairline bg-surface' : 'border-coral-light bg-coral-light/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-sm font-semibold text-ink">{h.kunci}</span>
                        <Badge variant={st === 'cocok' ? 'sukses' : 'tolak'}>{labelStatusParalel(st)}</Badge>
                      </div>
                      <dl className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <dt className="text-steel">HRIS</dt>
                          <dd className="tabular-nums text-ink">{st === 'tanpa-run' ? '-' : rp(h.hris)}</dd>
                        </div>
                        <div>
                          <dt className="text-steel">Talenta</dt>
                          <dd className="tabular-nums text-ink">{st === 'tanpa-talenta' ? '-' : rp(h.talenta)}</dd>
                        </div>
                        <div>
                          <dt className="text-steel">Selisih</dt>
                          <dd className={`tabular-nums ${st === 'cocok' ? 'text-ink' : 'font-semibold text-coral-dark'}`}>
                            {rp(h.selisih)}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
