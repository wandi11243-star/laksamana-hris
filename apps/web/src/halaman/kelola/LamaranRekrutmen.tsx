import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type {
  LamaranBaris,
  Lowongan,
  RingkasanLamaran,
  TahapLamaran,
  JadwalBaris,
} from '@laksamana/api';
import {
  ArrowRight,
  ArrowUUpLeft,
  CheckCircle,
  Clock,
  Gift,
  Kanban,
  Table,
  UsersThree,
  XCircle,
} from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import {
  labelSumberLamaran,
  labelStatusRekrutmen,
  TINT_STATUS_REKRUTMEN,
  LABEL_AKSI_REKRUTMEN,
} from './rekrutmen-status';
import { LencanaCocok } from './cocok-cv';
import { LencanaSla } from './waktu-rekrutmen';
import { DetailLamaran } from './DetailLamaran';
import { TambahLamaran } from './TambahLamaran';
import { pindahTahapLamaran } from './rekrutmen-aksi';
import { LembarBawah } from '../../komponen/LembarBawah';
import { PanggilLamaran } from './PanggilLamaran';
import { PapanLamaran, type TahapPapan } from './PapanLamaran';

interface MetaLamaran {
  total: number;
  halaman: number;
  ringkasan: RingkasanLamaran;
}

const PIL_TAHAP: { nilai: string; label: string }[] = [
  { nilai: '', label: 'Semua' },
  { nilai: 'BARU', label: 'Baru' },
  { nilai: 'DISARING', label: 'Disaring' },
  { nilai: 'INTERVIEW', label: 'Wawancara' },
  { nilai: 'DITAWARI', label: 'Ditawari' },
  { nilai: 'SELESAI', label: 'Selesai' },
];

function tanggal(waktu: number): string {
  if (!waktu) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(waktu));
}

function relatif(waktu: number): string {
  const hari = Math.max(0, Math.floor((Date.now() - waktu) / 86400000));
  return hari === 0 ? 'hari ini' : `${hari} hari lalu`;
}

function IkonTahap({ tahap }: { tahap: TahapLamaran }) {
  const Ikon =
    tahap === 'BARU'
      ? UsersThree
      : tahap === 'DISARING'
        ? CheckCircle
        : tahap === 'INTERVIEW'
          ? Clock
          : tahap === 'DITAWARI'
            ? Gift
            : tahap === 'DITERIMA'
              ? CheckCircle
              : tahap === 'MUNDUR'
                ? ArrowUUpLeft
                : XCircle;
  return <Ikon aria-hidden size={14} weight="bold" />;
}

export function LamaranRekrutmen() {
  const [params, setParams] = useSearchParams();
  const lowonganId = params.get('lowongan') ?? '';
  const tahap = params.get('tahap') ?? '';
  const bukaId = params.get('buka');
  // The board is the default; the table stays for long lists and filtering by stage.
  const tampil: 'papan' | 'tabel' = params.get('tampil') === 'tabel' ? 'tabel' : 'papan';
  const [tahapPapan, setTahapPapan] = useState<TahapPapan>('BARU');
  const qc = useQueryClient();
  const segarkanPapan = () => void qc.invalidateQueries({ queryKey: ['kelola-lamaran-papan'] });
  const pengaturan = useQueryAman(['hris-settings'], () =>
    klien.get<{ rekrutmenBatasHari?: Record<string, number> }>('/hris/settings'),
  );
  const halaman = Math.max(1, Number(params.get('halaman')) || 1);
  const daftarLowongan = useQueryAman(['kelola-lowongan-semua'], () =>
    klien.get<Lowongan[]>('/hris/lowongan?tutup=1'),
  );
  const query = useQueryAman(
    ['kelola-lamaran', lowonganId, tahap, String(halaman)],
    () => {
      const q = new URLSearchParams();
      if (lowonganId) q.set('lowongan', lowonganId);
      if (tahap) q.set('tahap', tahap);
      q.set('halaman', String(halaman));
      return klien.halaman<LamaranBaris[], MetaLamaran>(`/hris/lamaran?${q}`);
    },
  );
  const [baris, setBaris] = useState<LamaranBaris[]>([]);
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [kuotaPenuh, setKuotaPenuh] = useState<{
    lamaran: LamaranBaris;
    terisi: number;
    jumlah: number;
  } | null>(null);
  const [panggil, setPanggil] = useState<LamaranBaris | null>(null);
  const [mingguTerbuka, setMingguTerbuka] = useState(false);
  const jadwalHariIni = useQueryAman(['rekrutmen-jadwal', 'hari_ini'], () =>
    klien.get<JadwalBaris[]>('/hris/rekrutmen/jadwal?rentang=hari_ini'),
  );

  useEffect(() => {
    setBaris([]);
  }, [lowonganId, tahap]);
  useEffect(() => {
    if (!query.data) return;
    setBaris((sebelumnya) =>
      halaman === 1
        ? query.data.data
        : [
            ...sebelumnya.filter(
              (x) => !query.data.data.some((y) => y.id === x.id),
            ),
            ...query.data.data,
          ],
    );
  }, [query.data, halaman]);

  const ringkasan = query.data?.meta.ringkasan;
  const lowonganTerpilih = useMemo(
    () => (daftarLowongan.data ?? []).find((l) => l.id === lowonganId),
    [daftarLowongan.data, lowonganId],
  );
  const lowonganTampil = (daftarLowongan.data ?? []).filter(
    (l) => l.status === 'DRAF' || l.status === 'BUKA',
  );
  const pilih = (kunci: string, nilai: string) => {
    const berikut = new URLSearchParams(params);
    if (nilai) berikut.set(kunci, nilai);
    else berikut.delete(kunci);
    if (kunci !== 'halaman') berikut.delete('halaman');
    setParams(berikut);
  };
  const bukaLamaran = (e: MouseEvent, id: string) => {
    if (!window.matchMedia('(min-width: 1024px)').matches) return;
    e.preventDefault();
    const next = new URLSearchParams(params);
    next.set('buka', id);
    setParams(next);
  };
  const ubahTahap = async (lamaran: LamaranBaris) => {
    const aksi = lamaran.aksi;
    if (!aksi) return;
    if (aksi === 'PANGGIL') {
      setPanggil(lamaran);
      return;
    }
    if (aksi === 'TAWARKAN' || aksi === 'CATAT_JAWABAN') {
      const next = new URLSearchParams(params);
      next.set('aksi', aksi);
      if (window.matchMedia('(min-width: 1024px)').matches) {
        next.set('buka', lamaran.id);
        setParams(next);
      } else {
        window.location.assign(`/kelola/rekrutmen/lamaran/${lamaran.id}?aksi=${aksi}`);
      }
      return;
    }
    if (aksi === 'JADIKAN_KARYAWAN' || aksi === 'MASUKKAN_POOL' || aksi === 'LANJUTKAN_KONVERSI') {
      const next = new URLSearchParams(params);
      next.set('aksi', aksi);
      if (window.matchMedia('(min-width: 1024px)').matches) {
        next.set('buka', lamaran.id);
        setParams(next);
      } else {
        window.location.assign(`/kelola/rekrutmen/lamaran/${lamaran.id}?aksi=${aksi}`);
      }
      return;
    }
    if (aksi !== 'SARING') {
      if (window.matchMedia('(min-width: 1024px)').matches) {
        const next = new URLSearchParams(params);
        next.set('buka', lamaran.id);
        setParams(next);
      } else {
        window.location.assign(`/kelola/rekrutmen/lamaran/${lamaran.id}`);
      }
      return;
    }
    setSibuk(lamaran.id);
    setPesan('');
    try {
      await pindahTahapLamaran(lamaran.id, 'DISARING', lamaran.berubah);
      segarkanPapan();
      const refreshed = await query.refetch();
      const rows = refreshed.data?.data ?? [];
      setBaris((old) =>
        halaman === 1
          ? rows
          : [...old.filter((x) => !rows.some((y) => y.id === x.id)), ...rows],
      );
    } catch (e) {
      if (e instanceof ApiError && e.code === 'kuota_penuh') {
        const d = e.details as { terisi?: number; jumlah?: number } | undefined;
        setKuotaPenuh({
          lamaran,
          terisi: d?.terisi ?? 0,
          jumlah: d?.jumlah ?? 0,
        });
      } else {
        setPesan(
          e instanceof ApiError
            ? pesanError(e.code, e.message)
            : 'Tahap lamaran belum bisa diperbarui. Coba lagi.',
        );
        if (e instanceof ApiError && e.code === 'conflict') {
          segarkanPapan();
          const latest = await query.refetch();
          setBaris(latest.data?.data ?? []);
        }
      }
    } finally {
      setSibuk(null);
    }
  };
  const tahapCounts = ringkasan?.per_tahap;
  const kartu = [
    {
      tahap: 'BARU',
      n: tahapCounts?.BARU ?? 0,
      teks: 'lamaran baru belum dicek',
      aksi: 'Cek sekarang',
      ikon: UsersThree,
    },
    {
      tahap: 'DISARING',
      n: tahapCounts?.DISARING ?? 0,
      teks: 'perlu diajak wawancara',
      aksi: 'Lihat',
      ikon: Clock,
    },
    {
      tahap: 'DITAWARI',
      n: tahapCounts?.DITAWARI ?? 0,
      teks: 'menunggu jawaban tawaran',
      aksi: 'Lihat',
      ikon: CheckCircle,
    },
  ];

  return (
    <div className="relative flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Tampilan" className={kelasRel}>
          <button
            type="button"
            aria-pressed={tampil === 'papan'}
            onClick={() => pilih('tampil', '')}
            className={kelasSegmen(tampil === 'papan')}
          >
            <Kanban aria-hidden size={16} />
            Papan
          </button>
          <button
            type="button"
            aria-pressed={tampil === 'tabel'}
            onClick={() => pilih('tampil', 'tabel')}
            className={kelasSegmen(tampil === 'tabel')}
          >
            <Table aria-hidden size={16} />
            Tabel
          </button>
        </div>
        {lowonganTampil.length > 0 && (
          <NativeSelect
            aria-label="Pilih lowongan"
            value={lowonganId}
            onChange={(e) => pilih('lowongan', e.target.value)}
            className="w-full sm:w-72"
          >
            <option value="">Semua lowongan</option>
            {lowonganTampil.map((l) => (
              <option key={l.id} value={l.id}>
                {l.posisi}
              </option>
            ))}
          </NativeSelect>
        )}
      </div>
      {lowonganTerpilih && (
        <p className="rounded-xl bg-sky-light px-4 py-3 text-sm text-ink">
          Diterima {ringkasan?.diterima ?? lowonganTerpilih.diterima ?? 0} dari{' '}
          {ringkasan?.jumlah ?? lowonganTerpilih.jumlah ?? 0}
        </p>
      )}
      {(jadwalHariIni.data?.length ?? 0) > 0 && (
        <section className={cardVariants()} aria-label="Wawancara hari ini">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold lg:text-xl">Wawancara hari ini · {jadwalHariIni.data?.length ?? 0}</h2>
            <Button size="sm" variant="outline" onClick={() => setMingguTerbuka(true)}>Lihat minggu ini</Button>
          </div>
          <ul className="mt-3 flex flex-col divide-y divide-hairline-soft">
            {jadwalHariIni.data?.slice(0, 3).map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-sm">{new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(item.mulai_at)} {item.nama} · {item.posisi} · {item.jenis === 'WAWANCARA' ? 'Wawancara' : 'Coba kerja'}</span>
                {item.lewat && <Button size="sm" variant="outline" onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set('buka', item.lamaran_id);
                  next.set('hasil', item.id);
                  if (window.matchMedia('(min-width: 1024px)').matches) setParams(next);
                  else window.location.assign(`/kelola/rekrutmen/lamaran/${item.lamaran_id}?hasil=${encodeURIComponent(item.id)}`);
                }}>Catat hasil</Button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-3 empty:hidden md:grid-cols-3">
        {kartu
          .filter((k) => tampil === 'tabel' && k.n > 0)
          .map((k) => {
            const Icon = k.ikon;
            return (
              <section
                key={k.tahap}
                className={`${cardVariants()} flex items-center justify-between gap-3`}
              >
                <div className="flex items-start gap-3">
                  <Icon
                    aria-hidden
                    size={20}
                    className="mt-0.5 text-gold-deep"
                  />
                  <p className="text-sm text-ink">
                    <strong>{k.n}</strong> {k.teks}
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => pilih('tahap', k.tahap)}
                >
                  {k.aksi}
                </Button>
              </section>
            );
          })}
      </div>
      <div
        className="flex gap-2 overflow-x-auto pb-1 empty:hidden"
        aria-label="Filter tahap"
      >
        {(tampil === 'tabel' ? PIL_TAHAP : []).map((p) => {
          const n =
            p.nilai === ''
              ? ((ringkasan?.aktif ?? 0) + (ringkasan?.selesai ?? 0))
              : p.nilai === 'SELESAI'
                ? (ringkasan?.selesai ?? 0)
                : (tahapCounts?.[p.nilai as TahapLamaran] ?? 0);
          return (
            <button
              key={p.nilai || 'semua'}
              type="button"
              onClick={() => pilih('tahap', p.nilai)}
              aria-pressed={tahap === p.nilai}
              className={`min-h-11 shrink-0 rounded-field px-4 text-sm ${tahap === p.nilai ? 'bg-primary text-on-primary' : 'bg-surface text-steel'}`}
            >
              {p.label} <span className="ml-1 tabular-nums">{n}</span>
            </button>
          );
        })}
      </div>
      {pesan && (
        <p role="alert" className="text-sm font-medium text-coral-dark">
          {pesan}
        </p>
      )}
      {tampil === 'papan' ? (
        <>
          <PapanLamaran
            lowonganId={lowonganId}
            batasHari={pengaturan.data?.rekrutmenBatasHari}
            sibuk={sibuk}
            aksi={(l) => void ubahTahap(l)}
            buka={bukaLamaran}
            pesan={setPesan}
            tahapAktif={tahapPapan}
            gantiTahap={setTahapPapan}
          />
          {bukaId && (
            <aside className="fixed inset-y-0 right-0 z-30 hidden w-[420px] max-w-full flex-col overflow-y-auto border-l border-hairline bg-canvas shadow-lg lg:flex">
              <div className="flex justify-end p-2">
                <Button
                  variant="ghost"
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    next.delete('buka');
                    setParams(next);
                  }}
                >
                  Tutup
                </Button>
              </div>
              <DetailLamaran
                id={bukaId}
                setelahAksi={() => {
                  void query.refetch();
                  segarkanPapan();
                }}
              />
            </aside>
          )}
        </>
      ) : query.isPending ? (
        <p role="status" className="text-sm text-steel">
          Memuat lamaran…
        </p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-coral-dark">
          Daftar lamaran belum bisa dimuat.
        </p>
      ) : baris.length === 0 ? (
        <section className={cardVariants()}>
          <p className="text-sm text-steel">
            Belum ada lamaran. Tekan Tambah lamaran untuk mencatat pelamar dari
            WhatsApp atau yang datang langsung.
          </p>
        </section>
      ) : (
        <>
          <div className={bukaId ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]' : ''}>
          <div className="hidden overflow-x-auto rounded-panel border border-hairline-soft bg-canvas shadow-panel sm:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-hairline text-xs text-steel">
                <tr>
                  <th className="px-4 py-3 font-medium">Nama</th>
                  <th className="px-4 py-3 font-medium">Posisi</th>
                  <th className="px-4 py-3 font-medium">Tahap</th>
                  <th className={`px-4 py-3 font-medium ${bukaId ? 'lg:hidden' : ''}`}>Masuk</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {baris.map((l) => (
                  <tr
                    key={l.id}
                    className="border-b border-hairline last:border-0"
                  >
                    <td className="px-4 py-3">
                      <Link
                        onClick={(e) => bukaLamaran(e, l.id)}
                        className="font-medium text-ink hover:underline"
                        to={`/kelola/rekrutmen/lamaran/${l.id}`}
                      >
                        {l.nama}
                      </Link>
                      <p className="mt-1 text-xs text-steel">
                        {labelSumberLamaran(l.sumber)} · {relatif(l.dibuat)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {l.posisi}
                      <p className="mt-1 text-xs text-steel">
                        {l.jenis_kerja === 'PEKERJA_HARIAN'
                          ? 'Pekerja Harian'
                          : 'Karyawan'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge
                          variant="netral"
                          className={TINT_STATUS_REKRUTMEN[l.tahap]}
                        >
                          <IkonTahap tahap={l.tahap} />
                          {labelStatusRekrutmen(l.tahap)}
                        </Badge>
                        <LencanaSla sla={l} />
                        <LencanaCocok persen={l.cocok} />
                      </div>
                    </td>
                    <td className={`px-4 py-3 ${bukaId ? 'lg:hidden' : ''}`}>{tanggal(l.dibuat)}</td>
                    <td className="px-4 py-3 text-right">
                      {l.aksi && (
                        <Button
                          variant="outline"
                          disabled={sibuk === l.id}
                          onClick={() => void ubahTahap(l)}
                        >
                          {LABEL_AKSI_REKRUTMEN[l.aksi]}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {bukaId && (
            <aside className="sticky top-0 hidden max-h-[calc(100vh-1rem)] flex-col overflow-y-auto border border-hairline bg-canvas shadow-lg lg:flex">
              <div className="flex justify-end p-2">
                <Button
                  variant="ghost"
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    next.delete('buka');
                    setParams(next);
                  }}
                >
                  Tutup
                </Button>
              </div>
              <DetailLamaran
                id={bukaId}
                setelahAksi={() => {
                  void query.refetch();
                  segarkanPapan();
                }}
              />
            </aside>
          )}
          </div>
          <ul className="flex flex-col gap-3 sm:hidden">
            {baris.map((l) => (
              <li
                key={l.id}
                className={`${cardVariants()} flex flex-col gap-3`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      className="font-semibold text-ink"
                      to={`/kelola/rekrutmen/lamaran/${l.id}`}
                    >
                      {l.nama}
                    </Link>
                    <p className="mt-1 text-xs text-steel">
                      {labelSumberLamaran(l.sumber)} · {relatif(l.dibuat)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge
                      variant="netral"
                      className={TINT_STATUS_REKRUTMEN[l.tahap]}
                    >
                      <IkonTahap tahap={l.tahap} />
                      {labelStatusRekrutmen(l.tahap)}
                    </Badge>
                    <LencanaSla sla={l} />
                  </div>
                </div>
                <div>
                  <p className="font-medium text-ink">{l.posisi}</p>
                  <p className="text-sm text-steel">
                    {l.jenis_kerja === 'PEKERJA_HARIAN'
                      ? 'Pekerja Harian'
                      : 'Karyawan'}{' '}
                    · Masuk {tanggal(l.dibuat)}
                  </p>
                </div>
                {l.aksi && (
                  <Button
                    variant="outline"
                    disabled={sibuk === l.id}
                    onClick={() => void ubahTahap(l)}
                    className="w-full"
                  >
                    {LABEL_AKSI_REKRUTMEN[l.aksi]}
                    <ArrowRight aria-hidden size={16} />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {baris.length < (query.data?.meta.total ?? baris.length) && (
            <Button
              variant="outline"
              onClick={() => pilih('halaman', String(halaman + 1))}
            >
              Muat lagi
            </Button>
          )}

        </>
      )}
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={kuotaPenuh !== null}
        tutup={() => setKuotaPenuh(null)}
        judul="Kuota lowongan penuh"
      >
        {kuotaPenuh && (
          <div className="flex flex-col gap-3">
            <p>
              {kuotaPenuh.lamaran.posisi} sudah terisi {kuotaPenuh.terisi} dari{' '}
              {kuotaPenuh.jumlah}. Tetap terima {kuotaPenuh.lamaran.nama}?
            </p>
            <Button
              onClick={() => {
                const l = kuotaPenuh.lamaran;
                setSibuk(l.id);
                void pindahTahapLamaran(l.id, 'DITERIMA', l.berubah, {
                  lewat_kuota: true,
                })
                  .then(async () => {
                    setKuotaPenuh(null);
                    segarkanPapan();
                    const fresh = await query.refetch();
                    setBaris(fresh.data?.data ?? []);
                  })
                  .catch((e) =>
                    setPesan(
                      e instanceof ApiError
                        ? pesanError(e.code, e.message)
                        : 'Tahap lamaran belum bisa diperbarui.',
                    ),
                  )
                  .finally(() => setSibuk(null));
              }}
            >
              Tetap terima
            </Button>
            <Button variant="outline" onClick={() => setKuotaPenuh(null)}>
              Batal
            </Button>
          </div>
        )}
      </LembarBawah>
      <TambahLamaran
        terbuka={params.get('tambah') === '1'}
        lowonganId={lowonganId}
        lowonganPilihan={lowonganTampil}
        tutup={() => {
          const next = new URLSearchParams(params);
          next.delete('tambah');
          setParams(next);
        }}
        selesai={(id) => {
          const next = new URLSearchParams(params);
          next.delete('tambah');
          if (window.matchMedia('(min-width: 1024px)').matches) {
            next.set('buka', id);
            setParams(next);
          } else {
            window.location.assign(`/kelola/rekrutmen/lamaran/${id}`);
          }
        }}
      />
      {panggil && (
        <PanggilLamaran
          id={panggil.id}
          nama={panggil.nama}
          posisi={panggil.posisi}
          jenisKerja={panggil.jenis_kerja}
          berubah={panggil.berubah}
          terbuka
          tutup={() => setPanggil(null)}
          tersimpan={() => {
            void query.refetch();
            segarkanPapan();
            void jadwalHariIni.refetch();
          }}
        />
      )}
      <LembarBawah
        terbuka={mingguTerbuka}
        tutup={() => setMingguTerbuka(false)}
        judul="Jadwal minggu ini"
        pusat
        ukuran="lebar"
      >
        <JadwalMinggu
          pilihLamaran={(id) => {
            setMingguTerbuka(false);
            const next = new URLSearchParams(params);
            next.set('buka', id);
            setParams(next);
          }}
        />
      </LembarBawah>
    </div>
  );
}

function JadwalMinggu({ pilihLamaran }: { pilihLamaran: (id: string) => void }) {
  const minggu = useQueryAman(['rekrutmen-jadwal', 'minggu_ini'], () =>
    klien.get<JadwalBaris[]>('/hris/rekrutmen/jadwal?rentang=minggu_ini'),
  );
  if (minggu.isPending) return <p role="status" className="p-4">Memuat jadwal…</p>;
  if (minggu.isError) return <p role="alert" className="p-4">Jadwal minggu ini belum bisa dimuat.</p>;
  if (!minggu.data?.length) return <p className="p-4 text-sm text-steel">Belum ada jadwal minggu ini.</p>;
  const perHari = new Map<string, JadwalBaris[]>();
  for (const item of minggu.data) {
    const hari = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'Asia/Jakarta',
    }).format(item.mulai_at);
    perHari.set(hari, [...(perHari.get(hari) ?? []), item]);
  }
  return <div className="flex flex-col gap-4 p-4">{[...perHari].map(([hari, items]) => <section key={hari}><h3 className="font-semibold">{hari}</h3><ul className="divide-y divide-hairline-soft">{items.map((item) => <li key={item.id} className="flex items-center justify-between gap-2 py-2"><span className="text-sm">{new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(item.mulai_at)} · {item.nama} · {item.posisi}</span><Button size="sm" variant="outline" onClick={() => pilihLamaran(item.lamaran_id)}>Lihat</Button></li>)}</ul></section>)}</div>;
}
