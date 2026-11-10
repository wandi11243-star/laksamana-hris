import { useState } from 'react';
import type { DasborTim, JenisDasborTim, KelompokDasborTim } from '@laksamana/api';
import { Link } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { useQueryAman } from '@/lib/query-aman';
import { useToday } from '@/lib/today';
import { muatDasborTim } from '@/lib/kelola-tim-api';

const polaKosong: React.CSSProperties = {
  backgroundImage: 'repeating-linear-gradient(45deg, var(--color-hairline-strong) 0 3px, var(--color-hairline-soft) 3px 6px)',
};

const warnaGender = ['bg-brand-blue', 'bg-brand-coral'];
const warnaStatus = ['bg-moss-dark', 'bg-brand-blue', 'bg-brand-yellow', 'bg-brand-coral', 'bg-stone'];
const formatJumlah = new Intl.NumberFormat('id-ID');
const formatPersen = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function kosong(item: KelompokDasborTim): boolean {
  return item.kunci === 'KOSONG' || item.kunci === 'BELUM_KERJA';
}

function tambahkanBucketKosong(grup: KelompokDasborTim[], wajib: Array<{ kunci: string; label: string }>): KelompokDasborTim[] {
  return [...grup, ...wajib.filter((bucket) => !grup.some((item) => item.kunci === bucket.kunci)).map((bucket) => ({ ...bucket, jumlah: 0 }))];
}

function persen(jumlah: number, total: number): string {
  return total > 0 ? `${formatPersen.format((jumlah / total) * 100)}%` : '0,0%';
}

function warna(item: KelompokDasborTim, index: number, jenis: 'gender' | 'status'): string {
  if (kosong(item)) return '';
  const palet = jenis === 'gender' ? warnaGender : warnaStatus;
  return palet[index % palet.length] ?? 'bg-stone';
}

function Legenda({ kelompok, total, jenis }: { kelompok: KelompokDasborTim[]; total: number; jenis: 'gender' | 'status' }) {
  return (
    <ul className={`grid gap-x-5 gap-y-1.5 ${jenis === 'status' ? 'grid-cols-1 sm:grid-cols-2' : ''}`}>
      {kelompok.map((item, index) => (
        <li key={item.kunci} className="grid min-h-7 grid-cols-[12px_minmax(0,1fr)_auto_auto] items-center gap-2 text-[13px]">
          <span className={`size-3 rounded-sm ${warna(item, index, jenis)}`} style={kosong(item) ? polaKosong : undefined} aria-hidden />
          <span className={`min-w-0 ${kosong(item) ? 'italic text-steel' : 'text-slate'}`}>{item.label}</span>
          <span className="font-medium tabular-nums text-ink">{formatJumlah.format(item.jumlah)}</span>
          <span className="min-w-12 text-right tabular-nums text-steel">{persen(item.jumlah, total)}</span>
        </li>
      ))}
    </ul>
  );
}

function BatangTumpuk({ kelompok, total, jenis }: { kelompok: KelompokDasborTim[]; total: number; jenis: 'gender' | 'status' }) {
  const label = kelompok.map((item) => `${item.label} ${formatJumlah.format(item.jumlah)}`).join(', ');
  return (
    <div role="img" aria-label={label} className="flex h-3 overflow-hidden rounded-sm bg-surface">
      {kelompok.map((item, index) => (
        <span
          key={item.kunci}
          className={`h-full ${warna(item, index, jenis)}`}
          style={{ width: `${total > 0 ? (item.jumlah / total) * 100 : 0}%`, ...(kosong(item) ? polaKosong : {}) }}
          aria-hidden
        />
      ))}
    </div>
  );
}

function BarisBatang({ kelompok, warnaAksen }: { kelompok: KelompokDasborTim[]; warnaAksen: string }) {
  const terbesar = Math.max(0, ...kelompok.map((item) => item.jumlah));
  return (
    <ul className="flex flex-col gap-2">
      {kelompok.map((item) => (
        <li key={item.kunci} className="grid grid-cols-[8.5rem_minmax(24px,1fr)_36px] items-center gap-x-2 text-[13px]">
          <span className={`truncate ${kosong(item) ? 'italic text-steel' : 'text-slate'}`}>{item.label}</span>
          <span className="h-3 overflow-hidden rounded-sm bg-surface">
            <span
              className={`block h-full ${kosong(item) ? '' : item.kunci === 'PEKERJA_HARIAN' ? 'bg-stone' : warnaAksen}`}
              style={{ width: `${terbesar > 0 ? (item.jumlah / terbesar) * 100 : 0}%`, ...(kosong(item) ? polaKosong : {}) }}
              aria-hidden
            />
          </span>
          <span className="text-right tabular-nums text-ink">{formatJumlah.format(item.jumlah)}</span>
        </li>
      ))}
    </ul>
  );
}

function SkeletonTim() {
  return (
    <section aria-label="Memuat data Tim" aria-busy="true" className="flex flex-col gap-4">
      <div className="h-8 w-32 animate-pulse rounded-lg bg-surface" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1100px]:grid-cols-3">
        {['orang', 'gender', 'lama', 'level', 'status'].map((id) => (
          <Card key={id} className={`flex min-h-56 flex-col gap-4 p-5 ${id === 'status' ? 'min-[1100px]:col-span-2' : ''}`}>
            <div className="h-5 w-28 animate-pulse rounded bg-surface" />
            <div className="h-9 w-20 animate-pulse rounded bg-surface" />
            <div className="h-3 w-full animate-pulse rounded bg-surface" />
            <div className="h-20 w-full animate-pulse rounded bg-surface" />
          </Card>
        ))}
      </div>
    </section>
  );
}

function KartuOrang({ data }: { data: DasborTim }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h3 className="text-base font-semibold text-ink">Orang aktif</h3>
      <p className="text-[40px] font-semibold leading-none tracking-tight text-ink">{formatJumlah.format(data.aktif.total)}</p>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-slate">
        <span><strong className="block text-xl text-ink">{formatJumlah.format(data.aktif.karyawan)}</strong>Karyawan</span>
        <span><strong className="block text-xl text-ink">{formatJumlah.format(data.aktif.pekerja_harian)}</strong>Pekerja Harian</span>
      </div>
      <p className="mt-auto border-t border-hairline-soft pt-2 text-xs text-steel">Karyawan: belum punya tanggal keluar. Pekerja Harian: status Aktif di pool DW.</p>
    </Card>
  );
}

function KartuGender({ data, kelompok }: { data: DasborTim; kelompok: KelompokDasborTim[] }) {
  const belum = kelompok.find((item) => item.kunci === 'KOSONG')?.jumlah ?? 0;
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-baseline justify-between gap-2"><h3 className="text-base font-semibold text-ink">Gender</h3><span className="text-xs text-steel">{formatJumlah.format(data.aktif.total)} orang</span></div>
      <BatangTumpuk kelompok={kelompok} total={data.aktif.total} jenis="gender" />
      <Legenda kelompok={kelompok} total={data.aktif.total} jenis="gender" />
      {belum > 0 && <Link to="/kelola/karyawan" className="min-h-11 self-start pt-2 text-[13px] text-brand-blue underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Lengkapi {formatJumlah.format(belum)} data</Link>}
    </Card>
  );
}

function KartuLamaKerja({ data, kelompok }: { data: DasborTim; kelompok: KelompokDasborTim[] }) {
  const bulan = data.lama_kerja.rata_rata_bulan;
  const rata = bulan === null ? null : `Rata-rata ${Math.floor(bulan / 12)} tahun ${bulan % 12} bulan`;
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-baseline justify-between gap-2"><h3 className="text-base font-semibold text-ink">Lama kerja</h3><span className="text-xs text-steel">{formatJumlah.format(data.aktif.total)} orang</span></div>
      <BarisBatang kelompok={kelompok} warnaAksen="bg-brand-teal" />
      <p className="mt-auto border-t border-hairline-soft pt-2 text-xs text-steel">{rata ?? 'Rata-rata belum tersedia'}. Karyawan dari tanggal gabung, Pekerja Harian dari hari pertama kerja.</p>
    </Card>
  );
}

function KartuLevel({ data, kelompok }: { data: DasborTim; kelompok: KelompokDasborTim[] }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-baseline justify-between gap-2"><h3 className="text-base font-semibold text-ink">Job level</h3><span className="text-xs text-steel">{formatJumlah.format(data.aktif.total)} orang</span></div>
      <BarisBatang kelompok={kelompok} warnaAksen="bg-blue-450" />
      <p className="mt-auto border-t border-hairline-soft pt-2 text-xs text-steel">Level diambil dari Jabatan di Organisasi. Nama level mengikuti data jabatan.</p>
    </Card>
  );
}

function KartuStatus({ data, kelompok }: { data: DasborTim; kelompok: KelompokDasborTim[] }) {
  return (
    <Card className="flex flex-col gap-3 p-5 min-[1100px]:col-span-2">
      <div className="flex items-baseline justify-between gap-2"><h3 className="text-base font-semibold text-ink">Status kerja</h3><span className="text-xs text-steel">{formatJumlah.format(data.aktif.total)} orang</span></div>
      <BatangTumpuk kelompok={kelompok} total={data.aktif.total} jenis="status" />
      <Legenda kelompok={kelompok} total={data.aktif.total} jenis="status" />
      <p className="mt-auto border-t border-hairline-soft pt-2 text-xs text-steel">Peringatan masa kontrak dan probation tersedia di bagian Perlu perhatian di atas.</p>
    </Card>
  );
}

export function BagianTim() {
  const today = useToday();
  const bolehLihat = today.data?.lingkup === 'semua';
  const [divisi, setDivisi] = useState('');
  const [jenis, setJenis] = useState<JenisDasborTim>('SEMUA');
  const query = useQueryAman(['dasbor-tim', divisi, jenis], () => muatDasborTim(divisi, jenis), { enabled: bolehLihat });

  if (!bolehLihat) return null;
  if (query.isLoading) return <SkeletonTim />;
  if (query.isError) {
    return (
      <section aria-labelledby="judul-tim" className="flex flex-col gap-3">
        <h2 id="judul-tim" className="text-[22px] font-medium tracking-tight text-ink">Tim</h2>
        <Card role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-coral-dark">Data Tim gagal dimuat.</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>Coba lagi</Button>
        </Card>
      </section>
    );
  }

  const data = query.data;
  if (!data) return null;
  if (!Array.isArray(data.pilihan_divisi) || !Array.isArray(data.gender) || !Array.isArray(data.job_level) || !Array.isArray(data.status_kerja) || !Array.isArray(data.lama_kerja?.kelompok)) {
    return (
      <section aria-labelledby="judul-tim" className="flex flex-col gap-3">
        <h2 id="judul-tim" className="text-[22px] font-medium tracking-tight text-ink">Tim</h2>
        <Card role="alert" className="p-4 text-sm text-coral-dark">Data Tim gagal dimuat.</Card>
      </section>
    );
  }

  const gender = tambahkanBucketKosong(data.gender, [{ kunci: 'KOSONG', label: 'Belum diisi' }]);
  const lamaKerja = tambahkanBucketKosong(data.lama_kerja.kelompok, [
    { kunci: 'BELUM_KERJA', label: 'Belum pernah kerja' },
    { kunci: 'KOSONG', label: 'Belum diisi' },
  ]);
  const jobLevel = tambahkanBucketKosong(data.job_level, [{ kunci: 'KOSONG', label: 'Tanpa jabatan' }]);
  const statusKerja = tambahkanBucketKosong(data.status_kerja, [{ kunci: 'KOSONG', label: 'Belum diisi' }]);

  return (
    <section aria-labelledby="judul-tim" className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="judul-tim" className="text-[22px] font-medium leading-tight tracking-tight text-ink">Tim</h2>
            <p className="text-[13px] text-steel">Orang aktif per hari ini. Angka mengikuti saringan yang dipilih.</p>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-[13px] font-medium text-slate">
            <span className="sr-only">Jenis orang</span>
            <select value={jenis} onChange={(event) => setJenis(event.target.value as JenisDasborTim)} className="min-h-11 max-w-full rounded-full border border-input bg-canvas px-4 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <option value="SEMUA">Karyawan + Pekerja Harian</option>
              <option value="KARYAWAN">Karyawan saja</option>
              <option value="PEKERJA_HARIAN">Pekerja Harian saja</option>
            </select>
          </label>
        </div>
        <div className="flex min-w-0">
          <div aria-label="Saring divisi" className="flex max-w-full gap-2 overflow-x-auto pb-1">
            {[{ kode: '', nama: 'Semua divisi' }, ...data.pilihan_divisi].map((opsi) => (
              <button
                key={opsi.kode || 'semua'}
                type="button"
                aria-pressed={divisi === opsi.kode}
                onClick={() => setDivisi(opsi.kode)}
                className={`min-h-11 shrink-0 rounded-full border px-4 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${divisi === opsi.kode ? 'border-ink bg-ink text-on-dark' : 'border-hairline-strong bg-canvas text-slate hover:bg-surface'}`}
              >{opsi.nama}</button>
            ))}
          </div>
        </div>
      </div>

      {data.peringatan.length > 0 && <div role="status" className="rounded-xl border border-hairline bg-surface px-4 py-3 text-[13px] text-slate">{data.peringatan.map((pesan) => <p key={pesan}>{pesan}</p>)}</div>}
      {data.aktif.total === 0 ? (
        <Card role="status" className="p-5 text-sm text-steel">Belum ada orang aktif di saringan ini.</Card>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 min-[1100px]:grid-cols-3">
          <KartuOrang data={data} />
          <KartuGender data={data} kelompok={gender} />
          <KartuLamaKerja data={data} kelompok={lamaKerja} />
          <KartuLevel data={data} kelompok={jobLevel} />
          <KartuStatus data={data} kelompok={statusKerja} />
        </div>
      )}
    </section>
  );
}
