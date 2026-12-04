import { useMemo, useState } from 'react';
import { pesanError, type KalenderHari } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../komponen/LembarBawah';
import { cutiBersama2027, liburNasional2027, type DataLibur } from '../../lib/data/libur-2027';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { buatPratinjau, labelJenisLibur, normalisasiJenis, parseSumber, type BarisImpor } from './kalender-impor';
import './kalender-impor.css';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import { cn } from '@/lib/utils';

// Holiday import (Kelola → Kalender libur): a built-in 2027 list, an
// uploaded file, or pasted rows, always previewed before saving. The
// server skips bad rows silently, so the preview is the only place HR
// sees what will be skipped; saving always sends the previewed rows as
// JSON so what is saved equals what was shown.

const SUMBER_SKB = 'https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027';

type Sumber = 'nasional' | 'berkas' | 'tempel';

const TAB: [Sumber, string][] = [
  ['nasional', 'Libur nasional 2027'],
  ['berkas', 'Unggah berkas'],
  ['tempel', 'Tempel'],
];

function formatTanggal(tanggal: string): string {
  const [tahun, bulan, hari] = tanggal.split('-').map(Number);
  if (!tahun || !bulan || !hari) return tanggal || '—';
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(tahun, bulan - 1, hari)));
}

function teksStatus(r: BarisImpor): string {
  if (r.status === 'Ganti') return `Ganti: ${r.namaLama}`;
  if (r.status === 'Dilewati') return `Dilewati: ${r.alasan}`;
  return 'Baru';
}

type Masukan = { teks: string; format: 'csv' | 'json' } | null;

function susun(sumber: Sumber, ikutCuti: boolean, masukan: Masukan, ada: DataLibur[]): BarisImpor[] {
  if (sumber === 'nasional') return buatPratinjau(ikutCuti ? [...liburNasional2027, ...cutiBersama2027] : liburNasional2027, ada);
  return masukan ? parseSumber(masukan.teks, masukan.format, ada) : [];
}

interface PropsImpor {
  terbuka: boolean;
  tutup: () => void;
  selesai: (hasil: { dibuat: number; diperbarui: number }) => void;
}

export function ImporLibur({ terbuka, tutup, selesai }: PropsImpor) {
  const [sumber, setSumber] = useState<Sumber>('nasional');
  const [ikutCuti, setIkutCuti] = useState(false);
  const [masukan, setMasukan] = useState<Masukan>(null);
  // HR's checkbox changes on top of each row's default (valid rows on).
  const [pilihan, setPilihan] = useState<Record<number, boolean>>({});
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  // "Ganti" must compare against the dates being imported, not the year
  // the page happens to show, so fetch exactly that range.
  const rentang = useMemo(() => {
    const tgl = susun(sumber, ikutCuti, masukan, []).filter((r) => r.status !== 'Dilewati').map((r) => r.tanggal).sort();
    return tgl.length === 0 ? null : { dari: tgl[0]!, sampai: tgl[tgl.length - 1]! };
  }, [sumber, ikutCuti, masukan]);
  const ada = useQueryAman(
    ['kelola-kalender-impor', rentang?.dari ?? '', rentang?.sampai ?? ''],
    () => klien.get<KalenderHari[]>(`/hris/calendar?dari=${rentang!.dari}&sampai=${rentang!.sampai}`),
    { enabled: terbuka && rentang !== null },
  );
  const baris = useMemo(() => {
    const lama: DataLibur[] = (ada.data ?? []).map((h) => ({
      tanggal: h.tanggal, nama: h.nama, jenis: normalisasiJenis(h.jenis),
    }));
    return susun(sumber, ikutCuti, masukan, lama)
      .map((r) => ({ ...r, dipilih: r.status !== 'Dilewati' && (pilihan[r.id] ?? r.dipilih) }));
  }, [sumber, ikutCuti, masukan, ada.data, pilihan]);

  const gantiSumber = (s: Sumber) => {
    setSumber(s);
    setMasukan(null);
    setPilihan({});
    setSalah('');
  };
  const bacaBerkas = async (file?: File) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'csv' && ext !== 'json') {
      setSalah('Pilih berkas .csv atau .json.');
      return;
    }
    setSalah('');
    setPilihan({});
    setMasukan({ teks: await file.text(), format: ext });
  };

  const dikirim = baris.filter((r) => r.dipilih);
  const jumlah = {
    baru: baris.filter((r) => r.status === 'Baru').length,
    ganti: baris.filter((r) => r.status === 'Ganti').length,
    lewat: baris.filter((r) => r.status === 'Dilewati').length,
  };

  const simpan = async () => {
    if (dikirim.length === 0) {
      setSalah('Pilih setidaknya satu baris yang valid.');
      return;
    }
    if (dikirim.length > 500) {
      setSalah('Maksimal 500 baris dalam satu impor.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await klien.post<{ dibuat: number; diperbarui: number }>('/hris/calendar/import', {
        libur: dikirim.map(({ tanggal, nama, jenis }) => ({ tanggal, nama, jenis })),
      });
      selesai(hasil);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengimpor hari libur.');
    } finally {
      setSibuk(false);
    }
  };

  const centang = (r: BarisImpor) => (
    <input
      type="checkbox"
      aria-label={`Pilih ${r.nama || r.tanggal || `baris ${r.id + 1}`}`}
      checked={r.dipilih}
      disabled={r.status === 'Dilewati'}
      onChange={(e) => setPilihan((p) => ({ ...p, [r.id]: e.target.checked }))}
    />
  );

  return (
    <LembarBawah pusat ukuran="lebar" terbuka={terbuka} tutup={tutup} judul="Impor libur" sibuk={sibuk}>
      <div className="flex flex-col gap-4">
        <div role="tablist" aria-label="Sumber impor" className={cn(kelasRel, 'grid grid-cols-3 self-stretch')}>
          {TAB.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={sumber === id}
              onClick={() => gantiSumber(id)}
              className={cn(kelasSegmen(sumber === id), 'px-2 whitespace-normal')}
            >
              {label}
            </button>
          ))}
        </div>

        {sumber === 'nasional' && (
          <div className="rounded-xl border border-hairline bg-surface-soft p-3 text-sm text-steel">
            <p>
              Cek ulang dengan SKB resmi sebelum menyimpan.{' '}
              <a className="font-medium text-gold-deep underline" href={SUMBER_SKB} target="_blank" rel="noreferrer">
                Buka sumber Setneg
              </a>
            </p>
            <label className="mt-3 flex min-h-11 items-center gap-2 text-ink">
              <input
                type="checkbox"
                checked={ikutCuti}
                onChange={(e) => {
                  setIkutCuti(e.target.checked);
                  setPilihan({});
                }}
              />
              Sertakan cuti bersama
            </label>
            <p className="text-xs">Cuti bersama tidak wajib untuk swasta. Centang hanya jika kantor ikut meliburkan.</p>
          </div>
        )}
        {sumber === 'berkas' && (
          <Label>
            Berkas CSV atau JSON
            <Input type="file" accept=".csv,.json,application/json,text/csv" onChange={(e) => void bacaBerkas(e.target.files?.[0])} />
          </Label>
        )}
        {sumber === 'tempel' && (
          <>
            <Label>
              Daftar hari libur
              <Textarea
                placeholder={'2027-01-01,Tahun Baru 2027 Masehi,NASIONAL\n02/01/2027,Libur kantor,PERUSAHAAN'}
                onChange={(e) => {
                  setPilihan({});
                  setMasukan(e.target.value.trim() === '' ? null : { teks: e.target.value, format: 'csv' });
                }}
              />
            </Label>
            <p className="-mt-3 text-xs text-steel">Satu baris per tanggal,nama[,jenis]. Jenis: NASIONAL, PERUSAHAAN, atau CUTI_BERSAMA. Tanggal juga boleh DD/MM/YYYY.</p>
          </>
        )}

        {baris.length > 0 && (
          <>
            <p aria-live="polite" className="text-sm text-steel">
              {jumlah.baru} baru · {jumlah.ganti} diperbarui · {jumlah.lewat} dilewati
            </p>
            <div className="hidden max-h-[42dvh] overflow-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 bg-surface text-xs text-steel">
                  <tr>
                    <th className="p-2">Pilih</th>
                    <th className="p-2">Tanggal</th>
                    <th className="p-2">Nama</th>
                    <th className="p-2">Jenis</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {baris.map((r) => (
                    <tr key={r.id} className="border-t border-hairline-soft">
                      <td className="p-2">{centang(r)}</td>
                      <td className="p-2">{formatTanggal(r.tanggal)}</td>
                      <td className="p-2">{r.nama || '—'}</td>
                      <td className="p-2">{labelJenisLibur(r.jenis)}</td>
                      <td className="p-2">{teksStatus(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex max-h-[45dvh] flex-col gap-2 overflow-auto md:hidden">
              {baris.map((r) => (
                <li key={r.id} className="rounded-xl border border-hairline p-3">
                  <label className="flex min-h-11 items-start gap-3">
                    <span className="mt-1">{centang(r)}</span>
                    <span>
                      <span className="block font-medium">{formatTanggal(r.tanggal)}</span>
                      <span className="block">{r.nama || '—'}</span>
                      <span className="block text-xs text-steel">{labelJenisLibur(r.jenis)} · {teksStatus(r)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-hairline-soft pt-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void simpan()} disabled={sibuk || dikirim.length === 0}>
            {sibuk ? 'Menyimpan…' : `Simpan ${dikirim.length} libur`}
          </Button>
        </div>
      </div>
    </LembarBawah>
  );
}
