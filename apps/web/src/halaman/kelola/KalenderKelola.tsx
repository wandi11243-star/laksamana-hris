import { useMemo, useState } from 'react';
import { pesanError, type KalenderHari } from '@laksamana/api';
import { useQueryClient } from '@tanstack/react-query';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { cn } from '@/lib/utils';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { LembarBawah } from '../../komponen/LembarBawah';
import { labelJenisKalender } from '../../lib/delegasi';
import { ImporLibur } from './ImporLibur';
import { KalenderTahun, dariIso, isoLokal, tanggalPanjang, warnaJenis } from './KalenderTahun';

// Effects per type, worded from docs/api/hris.md ("Calendar jenis effects").
const JENIS: { kunci: string; penjelasan: string }[] = [
  { kunci: 'NASIONAL', penjelasan: 'Tanggal merah untuk semua. Kru shift yang masuk dapat +1 PH; staf kantor libur tanpa memotong saldo.' },
  { kunci: 'CUTI_BERSAMA', penjelasan: 'Staf kantor libur tanpa memotong saldo cuti; kru shift tetap hari kerja biasa, tanpa PH.' },
  { kunci: 'PERUSAHAAN', penjelasan: 'Libur khusus Laksamana, berlaku seperti libur nasional untuk kru shift dan staf kantor.' },
];
const penjelasan = (jenis: string) => JENIS.find((j) => j.kunci === jenis)?.penjelasan ?? '';

const fmtBulan = new Intl.DateTimeFormat('id-ID', { month: 'long' });
const fmtHari = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });

const PENDEK: Record<string, string> = { NASIONAL: 'Nasional', CUTI_BERSAMA: 'Cuti bersama', PERUSAHAAN: 'Perusahaan' };

// `pendek` drops the "Libur" prefix in the narrow list, where the heading
// already says these are holidays and the name needs the width.
function Chip({ jenis, pendek = false }: { jenis: string; pendek?: boolean }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${warnaJenis(jenis)}`}>{pendek ? PENDEK[jenis] ?? labelJenisKalender(jenis) : labelJenisKalender(jenis)}</span>;
}

// HR holiday calendar: a year at a glance (laptop first). Clicking a free
// date adds a holiday there; clicking a holiday shows its effect and the
// delete action. Bulk entry stays in ImporLibur.
export function KalenderKelola() {
  const queryClient = useQueryClient();
  const daring = useDaring();
  const today = useToday();
  const hariIni = isoLokal(new Date());
  const [tahun, setTahun] = useState(new Date().getFullYear());
  const [aktif, setAktif] = useState(hariIni);
  const daftar = useQueryAman(['kelola-kalender', String(tahun)], () =>
    klien.get<KalenderHari[]>(`/hris/calendar?dari=${tahun}-01-01&sampai=${tahun}-12-31`),
  );
  const [tambahDi, setTambahDi] = useState('');
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('NASIONAL');
  const [detail, setDetail] = useState<KalenderHari | null>(null);
  const [konfirmHapus, setKonfirmHapus] = useState(false);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [impor, setImpor] = useState(false);
  const [hasil, setHasil] = useState('');

  const libur = useMemo(() => new Map((daftar.data ?? []).map((h) => [h.tanggal, h])), [daftar.data]);
  const urut = useMemo(() => [...(daftar.data ?? [])].sort((a, b) => a.tanggal.localeCompare(b.tanggal)), [daftar.data]);
  const perBulan = useMemo(() => {
    const kelompok = new Map<number, KalenderHari[]>();
    for (const h of urut) {
      const b = dariIso(h.tanggal).getMonth();
      kelompok.set(b, [...(kelompok.get(b) ?? []), h]);
    }
    return [...kelompok.entries()];
  }, [urut]);
  const ringkasan = [
    `${urut.length} libur`,
    ...JENIS.map(({ kunci }) => {
      const n = urut.filter((h) => h.jenis === kunci).length;
      return n > 0 ? `${n} ${labelJenisKalender(kunci).replace(/^Libur /, '').toLowerCase()}` : '';
    }).filter(Boolean),
  ].join(' · ');

  const gantiTahun = (arah: number) => {
    const baru = tahun + arah;
    setTahun(baru);
    setAktif(hariIni.startsWith(`${baru}-`) ? hariIni : `${baru}-01-01`);
  };

  const pilih = (iso: string) => {
    setSalah('');
    const ada = libur.get(iso);
    if (ada) {
      setKonfirmHapus(false);
      setDetail(ada);
    } else {
      setNama('');
      setJenis('NASIONAL');
      setTambahDi(iso);
    }
  };

  const simpan = async () => {
    if (nama.trim() === '') {
      setSalah('Isi nama hari libur.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/calendar', { tanggal: tambahDi, nama: nama.trim(), jenis });
      setTambahDi('');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menambah hari libur.');
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async () => {
    if (!detail) return;
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/hris/calendar/${detail.id}`);
      setDetail(null);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus.');
    } finally {
      setSibuk(false);
    }
  };

  const bolehImpor = today.data?.lingkup === 'semua';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-medium tracking-tight text-ink">Kalender libur</h1>
          {daftar.isSuccess && <p className="mt-1 text-sm text-slate">{ringkasan}</p>}
        </div>
        <div className="flex items-center gap-3">
          <div role="group" aria-label="Tahun" className="flex items-center gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label="Tahun sebelumnya" onClick={() => gantiTahun(-1)}>
              <CaretLeft size={20} aria-hidden />
            </Button>
            <span aria-live="polite" className="min-w-14 text-center text-lg font-semibold tabular-nums text-ink">{tahun}</span>
            <Button type="button" size="icon" variant="ghost" aria-label="Tahun berikutnya" onClick={() => gantiTahun(1)}>
              <CaretRight size={20} aria-hidden />
            </Button>
          </div>
          {bolehImpor && (
            <Button variant="outline" onClick={() => { setHasil(''); setImpor(true); }}>Impor libur</Button>
          )}
        </div>
      </div>
      {hasil && <p role="status" className="text-sm font-medium text-moss-dark">{hasil}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat kalender.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-label={`Kalender ${tahun}`} className={cn(cardVariants(), 'flex flex-col gap-5')}>
            <p className="text-sm text-slate">Klik tanggal untuk menambah libur, atau klik tanggal berwarna untuk melihat detailnya.</p>
            <KalenderTahun tahun={tahun} libur={libur} hariIni={hariIni} aktif={aktif} setAktif={setAktif} pilih={pilih} />
            <dl aria-label="Keterangan jenis libur" className="grid gap-3 border-t border-hairline-soft pt-4 md:grid-cols-3">
              {JENIS.map((j) => (
                <div key={j.kunci} className="flex gap-2">
                  <dt><span aria-hidden className={`mt-0.5 block size-4 rounded ${warnaJenis(j.kunci)}`} /><span className="sr-only">{labelJenisKalender(j.kunci)}</span></dt>
                  <dd className="text-xs text-slate"><span className="font-semibold text-ink">{labelJenisKalender(j.kunci)}.</span> {j.penjelasan}</dd>
                </div>
              ))}
            </dl>
          </section>

          <aside aria-label={`Daftar libur ${tahun}`} className={cn(cardVariants(), 'flex flex-col gap-3 lg:sticky lg:top-4')}>
            <h2 className="font-semibold text-ink">Daftar libur {tahun}</h2>
            {urut.length === 0 ? (
              <p role="status" className="text-sm text-slate">
                Belum ada libur untuk {tahun}.{' '}
                {bolehImpor ? 'Pakai Impor libur untuk daftar resmi, lalu klik tanggal untuk libur perusahaan.' : 'Klik tanggal di kalender untuk menambah.'}
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {perBulan.map(([bulan, isi]) => (
                  <div key={bulan}>
                    <h3 className="mb-1 text-xs font-semibold capitalize text-slate">{fmtBulan.format(new Date(tahun, bulan, 1))}</h3>
                    <ul className="flex flex-col">
                      {isi.map((h) => {
                        const d = dariIso(h.tanggal);
                        return (
                          <li key={h.id}>
                            <button type="button" onClick={() => pilih(h.tanggal)}
                              className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-surface">
                              <span className="w-12 shrink-0 text-xs text-slate"><span className="capitalize">{fmtHari.format(d)}</span> <span className="text-sm font-semibold tabular-nums text-ink">{d.getDate()}</span></span>
                              <span className="min-w-0 flex-1 text-sm text-ink">{h.nama}</span>
                              <Chip jenis={h.jenis} pendek />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={tambahDi !== ''}
        tutup={() => { if (!sibuk) setTambahDi(''); }}
        judul="Tambah hari libur"
        sibuk={sibuk}
        kaki={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setTambahDi('')} disabled={sibuk}>Batal</Button>
            <Button onClick={() => void simpan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan libur'}</Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="font-semibold text-ink">{tambahDi && tanggalPanjang(tambahDi)}</p>
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama hari libur" />
          </Label>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium text-ink">Jenis</legend>
            {JENIS.map((j) => (
              <label key={j.kunci} className={cn('flex cursor-pointer gap-3 rounded-xl border p-3',
                jenis === j.kunci ? 'border-ink bg-surface' : 'border-hairline')}>
                <input type="radio" name="jenis-libur" value={j.kunci} checked={jenis === j.kunci}
                  onChange={() => setJenis(j.kunci)} className="mt-1 size-4 accent-ink" />
                <span>
                  <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <span aria-hidden className={`size-3 rounded ${warnaJenis(j.kunci)}`} />{labelJenisKalender(j.kunci)}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate">{j.penjelasan}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        </div>
      </LembarBawah>

      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={detail !== null}
        tutup={() => { if (!sibuk) setDetail(null); }}
        judul={konfirmHapus ? 'Hapus hari libur?' : 'Detail hari libur'}
        sibuk={sibuk}
        kaki={konfirmHapus ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setKonfirmHapus(false)} disabled={sibuk}>Batal</Button>
            <Button variant="bahaya" onClick={() => void hapus()} disabled={sibuk}>{sibuk ? 'Menghapus…' : 'Ya, hapus'}</Button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="bahaya" onClick={() => setKonfirmHapus(true)}>Hapus libur</Button>
          </div>
        )}
      >
        {detail && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-slate">{tanggalPanjang(detail.tanggal)}</p>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-lg font-semibold text-ink">{detail.nama}</p>
              <Chip jenis={detail.jenis} />
            </div>
            <p className="text-sm text-slate">{penjelasan(detail.jenis)}</p>
            {konfirmHapus && (
              <p className="text-sm text-coral-dark">{detail.nama} dihapus dari kalender dan tanggal ini kembali jadi hari kerja biasa.</p>
            )}
            {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          </div>
        )}
      </LembarBawah>

      <ImporLibur
        terbuka={impor}
        tutup={() => setImpor(false)}
        selesai={(h) => {
          setHasil(`${h.dibuat} libur baru, ${h.diperbarui} diperbarui`);
          setImpor(false);
          void queryClient.invalidateQueries({ queryKey: ['kelola-kalender'] });
          void queryClient.invalidateQueries({ queryKey: ['kelola-kalender-impor'] });
        }}
      />
    </div>
  );
}
