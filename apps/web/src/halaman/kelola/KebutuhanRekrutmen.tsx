import { InputUang } from '@/komponen/ui/isian-uang';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  Buildings,
  Check,
} from '@phosphor-icons/react';
import type { LamaranBaris, LevelPermintaan, PermintaanTenaga, Lowongan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { cn } from '@/lib/utils';
import { Textarea } from '@/komponen/ui/textarea';
import { Badge } from '@/komponen/ui/badge';
import { Checkbox } from '@/komponen/ui/checkbox';
import { NativeSelect } from '@/komponen/ui/native-select';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import {
  IkonStatusRekrutmen,
  labelStatusRekrutmen,
  statusPermintaan,
  TINT_STATUS_REKRUTMEN,
} from './rekrutmen-status';
import {
  labelLevel,
  LencanaMendesak,
  LEVEL_REKRUTMEN,
} from './level-rekrutmen';
import { RincianLama, ringkasLama } from './waktu-rekrutmen';
import { PosisiStruktur } from './PosisiStruktur';

/** Status badge plus, for approved requests, the pause flag and the HR clock. */
function KeadaanPermintaan({ m }: { m: PermintaanTenaga }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <StatusKebutuhan status={statusPermintaan(m)} />
      {m.ditunda && <Badge variant="tunggu">Ditunda</Badge>}
      {m.lama && m.status === 'DISETUJUI' && (
        <p
          className={`text-xs ${m.lama.lewat && !m.lama.selesai ? 'font-medium text-coral-dark' : 'text-steel'}`}
        >
          {ringkasLama(m.lama)}
        </p>
      )}
    </div>
  );
}

function StatusKebutuhan({ status }: { status: string }) {
  return (
    <Badge
      variant="netral"
      className={TINT_STATUS_REKRUTMEN[status] ?? 'bg-steel-light text-ink'}
    >
      <IkonStatusRekrutmen status={status} />
      {labelStatusRekrutmen(status)}
    </Badge>
  );
}

function rupiah(nilai: number | null | undefined): string {
  return nilai == null
    ? 'Belum diisi'
    : new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(nilai);
}

type Saringan = 'BELUM' | 'MENUNGGU' | 'BERJALAN' | 'DITUNDA' | 'SELESAI' | 'DITOLAK';

const SARINGAN: ReadonlyArray<{ kode: Saringan; label: string }> = [
  { kode: 'BELUM', label: 'Belum selesai' },
  { kode: 'MENUNGGU', label: 'Menunggu persetujuan' },
  { kode: 'BERJALAN', label: 'Berjalan' },
  { kode: 'DITUNDA', label: 'Ditunda' },
  { kode: 'SELESAI', label: 'Selesai' },
  { kode: 'DITOLAK', label: 'Ditolak / batal' },
];

/** The one group a request belongs to; "Belum selesai" is the union of the three open ones. */
function golongan(m: PermintaanTenaga): Exclude<Saringan, 'BELUM'> {
  if (m.status === 'DITOLAK' || m.status === 'DIBATALKAN') return 'DITOLAK';
  if (m.status === 'MENUNGGU_HR' || m.status === 'MENUNGGU_SETUJU' || m.status === 'DIKEMBALIKAN') return 'MENUNGGU';
  if (m.pemenuhan?.label === 'TERPENUHI' || m.pemenuhan?.label === 'DITUTUP' || m.lowongan_status === 'TUTUP')
    return 'SELESAI';
  return m.ditunda ? 'DITUNDA' : 'BERJALAN';
}

function cocokSaring(m: PermintaanTenaga, saring: Saringan): boolean {
  const g = golongan(m);
  return saring === 'BELUM' ? g === 'MENUNGGU' || g === 'BERJALAN' || g === 'DITUNDA' : g === saring;
}

const AKSEN_GOLONGAN: Record<Exclude<Saringan, 'BELUM'>, string> = {
  MENUNGGU: 'border-l-gold-bright',
  BERJALAN: 'border-l-moss-dark',
  DITUNDA: 'border-l-steel',
  SELESAI: 'border-l-hairline',
  DITOLAK: 'border-l-coral-dark',
};

function tanggalPendek(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(`${iso.slice(0, 10)}T00:00:00`));
}

function tanggalPanjang(ms: number | string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(
    new Date(typeof ms === 'string' ? `${ms.slice(0, 10)}T00:00:00+07:00` : ms),
  );
}

function butirTeks(teks?: string | null): string[] {
  return (teks ?? '').split(/\r?\n/).map((b) => b.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
}

function Kartu({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section aria-label={judul} className={`${cardVariants()} flex flex-col gap-2 p-4`}>
      <h3 className="text-base font-bold text-ink">{judul}</h3>
      {children}
    </section>
  );
}

function DaftarButir({ isi, kosong }: { isi: string[]; kosong: string }) {
  if (isi.length === 0) return <p className="text-sm text-steel">{kosong}</p>;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
      {isi.map((b, i) => (
        <li key={i}>{b}</li>
      ))}
    </ul>
  );
}

function keteranganLama(m: PermintaanTenaga): string {
  if (m.ditunda) return `Sedang ditunda: ${m.ditunda_alasan || 'tanpa alasan'}. Hari tunda tidak dihitung.`;
  if (m.status !== 'DISETUJUI' || !m.lama) return 'Hitungan proses HR dimulai setelah disetujui.';
  return `Proses HR: ${ringkasLama(m.lama).toLowerCase()}.`;
}

/** Read-only summary of a request: time spent, candidates, who asked, what for, and where it sits. */
function RingkasanPermintaan({ m, lowongan, biaya }: { m: PermintaanTenaga; lowongan?: Lowongan; biaya: string | null }) {
  const kandidat = useQueryAman(
    ['kelola-lamaran', lowongan?.id ?? '', '', '1'],
    () => klien.halaman<LamaranBaris[], { total: number }>(`/hris/lamaran?lowongan=${lowongan?.id}&halaman=1`),
    { enabled: Boolean(lowongan?.id) },
  );
  const orang = Array.isArray(kandidat.data?.data) ? kandidat.data.data : [];
  const total = kandidat.data?.meta?.total ?? orang.length;
  const disetujui = m.status === 'DISETUJUI' ? m.penyetuju_at || m.hr_at : 0;
  const butir: Array<[string, string]> = [
    ['Diajukan oleh', m.pemohon_nama || '–'],
    ['Tanggal pengajuan', m.dibuat ? tanggalPanjang(m.dibuat) : '–'],
    ['Disetujui', disetujui ? tanggalPanjang(disetujui) : '–'],
    ['Dibutuhkan mulai', m.dibutuhkan_tgl ? tanggalPanjang(m.dibutuhkan_tgl) : '–'],
    ['Alasan', m.alasan || (m.jenis === 'PENGGANTI' ? 'Pengganti' : 'Tambahan orang')],
    ['Status kerja', [m.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan', labelLevel(m.level)].filter(Boolean).join(' · ')],
    ['Diperiksa HR', m.hr_oleh || '–'],
    ...(biaya ? ([['Biaya per orang', biaya]] as Array<[string, string]>) : []),
  ];
  const keahlian = (lowongan?.kriteria ?? '').split(/[\n,;]+/).map((b) => b.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  return (
    <>
      {m.lama && (
        <Kartu judul={m.lama.selesai ? `Selesai dalam ${m.lama.total} hari` : `Sudah berjalan ${m.lama.total} hari`}>
          <p className={`-mt-1 text-sm ${m.lama.lewat && !m.lama.selesai && !m.ditunda ? 'font-medium text-coral-dark' : 'text-steel'}`}>
            {keteranganLama(m)}
          </p>
          <RincianLama lama={m.lama} />
        </Kartu>
      )}
      <Kartu judul={`Kandidat (${total})`}>
        {lowongan && kandidat.isPending ? (
          <p role="status" className="text-sm text-steel">Memuat kandidat…</p>
        ) : kandidat.isError ? (
          <p role="alert" className="text-sm text-coral-dark">Daftar kandidat belum bisa dimuat.</p>
        ) : orang.length === 0 ? (
          <p className="text-sm text-steel">
            {lowongan?.status === 'BUKA'
              ? 'Belum ada kandidat. Lamaran dari form akan masuk otomatis ke sini.'
              : 'Belum ada kandidat. Lamaran masuk ke sini setelah lowongannya diterbitkan.'}
          </p>
        ) : (
          <>
            <ul className="divide-y divide-hairline-soft">
              {orang.slice(0, 8).map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <Link className="font-semibold text-ink underline-offset-2 hover:underline" to={`/kelola/rekrutmen/lamaran?buka=${encodeURIComponent(k.id)}`}>
                    {k.nama}
                  </Link>
                  <Badge variant="netral" className={TINT_STATUS_REKRUTMEN[k.tahap]}>{labelStatusRekrutmen(k.tahap)}</Badge>
                </li>
              ))}
            </ul>
            {total > 8 && lowongan && (
              <Link className="text-sm font-semibold text-gold-deep hover:underline" to={`/kelola/rekrutmen/lamaran?lowongan=${encodeURIComponent(lowongan.id)}`}>
                Lihat semua di Pipeline
              </Link>
            )}
          </>
        )}
      </Kartu>
      <dl aria-label="Info pengajuan" className={`${cardVariants()} grid grid-cols-2 gap-x-3 gap-y-4 p-4 text-sm md:grid-cols-4`}>
        {butir.map(([label, nilai]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-steel">{label}</dt>
            <dd className="font-semibold break-words text-ink">{nilai}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        <Kartu judul="Job desc">
          <DaftarButir isi={butirTeks(lowongan?.tanggung_jawab || lowongan?.deskripsi)} kosong="Belum diisi. HR mengisinya di lowongan." />
        </Kartu>
        <Kartu judul="Kualifikasi">
          <DaftarButir isi={butirTeks(m.kualifikasi)} kosong="Belum diisi pemohon." />
          {keahlian.length > 0 && (
            <ul aria-label="Kriteria" className="flex flex-wrap gap-1.5">
              {keahlian.map((k) => (
                <li key={k}><Badge variant="netral" className="whitespace-normal">{k}</Badge></li>
              ))}
            </ul>
          )}
        </Kartu>
      </div>
      <PosisiStruktur
        divisi={m.divisi_nama ?? m.divisi}
        posisi={m.posisi}
        jumlah={m.jumlah_final ?? m.jumlah}
        terisi={m.pemenuhan?.label === 'TERPENUHI' || m.status === 'DITOLAK' || m.status === 'DIBATALKAN'}
      />
    </>
  );
}

export function KebutuhanRekrutmen() {
  const permintaan = useQueryAman(['kelola-permintaan'], () =>
    klien.get<PermintaanTenaga[]>('/hris/permintaan'),
  );
  const lowongan = useQueryAman(['kelola-lowongan-semua'], () =>
    klien.get<Lowongan[]>('/hris/lowongan?tutup=1'),
  );
  const settings = useQueryAman(['hris-settings'], () =>
    klien.get<Record<string, unknown>>('/hris/settings'),
  );
  const today = useToday();
  const [fokus, setFokus] = useState<PermintaanTenaga | null>(null);
  const [jumlahFinal, setJumlahFinal] = useState('');
  const [biaya, setBiaya] = useState('');
  const [alasanUbah, setAlasanUbah] = useState('');
  const [nota, setNota] = useState('');
  const [langkah, setLangkah] = useState<'' | 'DISETUJUI' | 'DIKEMBALIKAN' | 'DITOLAK'>('');
  const [params, setParams] = useSearchParams();
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [alasanTunda, setAlasanTunda] = useState('');
  const [levelIsi, setLevelIsi] = useState<LevelPermintaan | ''>('');
  const [mendesakIsi, setMendesakIsi] = useState(false);
  const [saring, setSaring] = useState<Saringan>('BELUM');
  const [unit, setUnit] = useState('');
  const rows = permintaan.data ?? [];
  const hitung = Object.fromEntries(
    SARINGAN.map(({ kode }) => [kode, rows.filter((m) => cocokSaring(m, kode)).length]),
  ) as Record<Saringan, number>;
  const unitAda = [...new Set(rows.map((m) => m.divisi_nama ?? m.divisi))].sort();
  const tampil = rows.filter((m) => cocokSaring(m, saring) && (!unit || (m.divisi_nama ?? m.divisi) === unit));
  const penyetuju = Array.isArray(settings.data?.rekrutmenPenyetuju)
    ? (settings.data.rekrutmenPenyetuju as string[])
    : [];

  const kirimUlang = async (m: PermintaanTenaga) => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/permintaan/${m.id}/kirim-ulang`, {
        berubah: m.berubah,
      });
      setOk('Permintaan dikirim ulang untuk diperiksa.');
      void permintaan.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Permintaan belum bisa dikirim ulang.',
      );
    } finally {
      setSibuk(false);
    }
  };

  // Pause or resume the HR clock. The sheet shows the server's row, never a guess.
  const ubahTunda = async (aksi: 'tunda' | 'lanjut') => {
    if (!fokus) return;
    if (aksi === 'tunda' && alasanTunda.trim() === '') {
      setSalah('Tulis alasan menunda agar tercatat.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const baru = await klien.post<PermintaanTenaga>(
        `/hris/permintaan/${fokus.id}/${aksi}`,
        {
          berubah: fokus.berubah,
          ...(aksi === 'tunda' ? { alasan: alasanTunda.trim() } : {}),
        },
      );
      setFokus(baru);
      setAlasanTunda('');
      setOk(
        aksi === 'tunda'
          ? 'Permintaan ditunda. Jam proses HR berhenti.'
          : 'Permintaan dilanjutkan. Jam proses HR berjalan lagi.',
      );
      void permintaan.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Permintaan belum bisa diubah. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  // Level and the urgent flag can change until the request is closed, even after approval.
  const simpanLevel = async () => {
    if (!fokus) return;
    setSibuk(true);
    setSalah('');
    try {
      const baru = await klien.patch<PermintaanTenaga>(
        `/hris/permintaan/${fokus.id}`,
        { level: levelIsi || null, mendesak: mendesakIsi, berubah: fokus.berubah },
      );
      setFokus(baru);
      setOk('Level dan penanda mendesak tersimpan.');
      void permintaan.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Level belum tersimpan. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const pilih = (m: PermintaanTenaga) => {
    setFokus(m);
    setAlasanTunda('');
    setLevelIsi(m.level ?? '');
    setMendesakIsi(m.mendesak ?? false);
    setJumlahFinal(String(m.jumlah_final ?? m.jumlah));
    setBiaya(m.biaya_per_orang == null ? '' : String(m.biaya_per_orang));
    setAlasanUbah(m.alasan_ubah ?? '');
    setNota('');
    setLangkah('');
    setSalah('');
  };

  // Links from a candidate or a vacancy land here with ?buka=<request id>.
  const bukaId = params.get('buka');
  const daftar = permintaan.data;
  useEffect(() => {
    if (!bukaId || !daftar) return;
    const m = daftar.find((x) => x.id === bukaId);
    if (m) pilih(m);
    else setSalah('Pengajuan ini tidak ditemukan.');
    setParams((p) => {
      const sisa = new URLSearchParams(p);
      sisa.delete('buka');
      return sisa;
    }, { replace: true });
  }, [bukaId, daftar, setParams]);

  const putuskan = async (status: 'DISETUJUI' | 'DIKEMBALIKAN' | 'DITOLAK') => {
    if (!fokus) return;
    if (status !== 'DISETUJUI' && nota.trim() === '') {
      setSalah('Tulis catatan agar pemohon tahu tindak lanjutnya.');
      return;
    }
    const final = Number(jumlahFinal);
    if (
      status === 'DISETUJUI' &&
      (!Number.isInteger(final) || final < 1 || final > 100)
    ) {
      setSalah('Jumlah akhir harus antara 1 dan 100 orang.');
      return;
    }
    if (
      status === 'DISETUJUI' &&
      final !== fokus.jumlah &&
      alasanUbah.trim() === ''
    ) {
      setSalah('Jelaskan alasan perubahan jumlah.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/permintaan/${fokus.id}/decision`, {
        status,
        nota: nota.trim(),
        berubah: fokus.berubah,
        ...(status === 'DISETUJUI' && fokus.status === 'MENUNGGU_HR'
          ? {
              jumlah_final: final,
              alasan_ubah: alasanUbah.trim(),
              biaya_per_orang: biaya === '' ? null : Number(biaya),
            }
          : {}),
      });
      setOk(
        status === 'DISETUJUI'
          ? penyetuju.length
            ? 'Permintaan diteruskan ke penyetuju.'
            : 'Draf lowongan dibuat. Lengkapi lalu terbitkan saat siap.'
          : status === 'DIKEMBALIKAN'
            ? 'Permintaan dikembalikan ke pemohon.'
            : 'Permintaan ditolak.',
      );
      setFokus(null);
      void permintaan.refetch();
      void lowongan.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Keputusan belum tersimpan. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const bisaPutus =
    fokus?.status === 'MENUNGGU_HR' ||
    (fokus?.status === 'MENUNGGU_SETUJU' && Boolean(today.data?.bolehSetujuRekrutmen));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter status" className="flex max-w-full flex-wrap gap-1 rounded-xl bg-surface p-1">
          {SARINGAN.map(({ kode, label }) => (
            <button
              key={kode}
              type="button"
              aria-pressed={saring === kode}
              onClick={() => setSaring(kode)}
              className={cn(
                'min-h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold whitespace-nowrap',
                saring === kode ? 'bg-canvas text-gold-deep shadow-panel' : 'text-slate hover:text-ink',
              )}
            >
              {label} {hitung[kode]}
            </button>
          ))}
        </div>
        {unitAda.length > 1 && (
          <NativeSelect
            aria-label="Pilih unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="max-w-56"
          >
            <option value="">Semua unit</option>
            {unitAda.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </NativeSelect>
        )}
      </div>
      {ok && (
        <p role="status" className="text-sm font-medium text-moss-dark">
          {ok}
        </p>
      )}
      {salah && !fokus && (
        <p role="alert" className="text-sm font-medium text-coral-dark">
          {salah}
        </p>
      )}
      {permintaan.isError && (
        <p role="alert" className="text-sm text-coral-dark">
          Daftar kebutuhan belum bisa dimuat.
        </p>
      )}
      {permintaan.isPending ? (
        <p role="status" className="text-sm text-steel">
          Memuat kebutuhan…
        </p>
      ) : rows.length === 0 ? (
        <section className={cardVariants()}>
          <CardTitle>Belum ada permintaan</CardTitle>
          <p className="mt-2 text-sm text-steel">
            Permintaan tenaga dari kepala divisi akan muncul di sini.
          </p>
        </section>
      ) : (
        <>
          {tampil.length === 0 ? (
            <p className="rounded-panel border border-dashed border-hairline p-6 text-center text-sm text-steel">
              Tidak ada permintaan di filter ini.
            </p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {tampil.map((m) => {
                const orang = m.jumlah_final ?? m.jumlah;
                const terisi = m.pemenuhan?.terisi ?? 0;
                const target = m.pemenuhan?.jumlah ?? orang;
                return (
                  <li
                    key={m.id}
                    className={cn(
                      cardVariants(),
                      'relative flex flex-col gap-3 border-l-4 hover:ring-2 hover:ring-gold-soft',
                      AKSEN_GOLONGAN[golongan(m)],
                    )}
                  >
                    <div className="flex flex-col gap-2">
                      <h2 className="text-lg font-bold text-ink">
                        <button
                          type="button"
                          onClick={() => pilih(m)}
                          className="cursor-pointer text-left after:absolute after:inset-0 after:content-['']"
                        >
                          {m.posisi}
                          {orang > 1 && <span className="font-semibold text-steel"> × {orang}</span>}
                        </button>
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="netral">{m.divisi_nama ?? m.divisi}</Badge>
                        <Badge variant="netral">
                          {m.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan'}
                        </Badge>
                        {labelLevel(m.level) && <Badge variant="netral">{labelLevel(m.level)}</Badge>}
                        <LencanaMendesak mendesak={m.mendesak} />
                        {m.lama?.lewat && !m.lama.selesai && <Badge variant="tolak">Lewat target</Badge>}
                      </div>
                      <KeadaanPermintaan m={m} />
                    </div>
                    {m.dibutuhkan_tgl && (
                      <p className="text-xs text-steel">Dibutuhkan {tanggalPendek(m.dibutuhkan_tgl)}</p>
                    )}
                    {m.jumlah_final != null && m.jumlah_final !== m.jumlah && (
                      <p className="text-xs text-steel">
                        Diminta {m.jumlah}, jumlah akhir {m.jumlah_final} orang
                        {m.alasan_ubah ? ` · ${m.alasan_ubah}` : ''}
                      </p>
                    )}
                    {m.status === 'DIKEMBALIKAN' && (
                      <p className="rounded-lg bg-surface p-3 text-sm text-ink">
                        <strong>Catatan pengembalian:</strong>{' '}
                        {m.penyetuju_nota || m.hr_nota || 'Tidak ada catatan.'}
                      </p>
                    )}
                    {m.status === 'DISETUJUI' && (
                      <div className="flex items-center gap-3">
                        <div
                          role="progressbar"
                          aria-label="Terisi"
                          aria-valuemin={0}
                          aria-valuemax={target}
                          aria-valuenow={terisi}
                          className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface"
                        >
                          <div
                            className="h-full rounded-full bg-moss-dark"
                            style={{ width: `${target > 0 ? Math.min(100, (terisi / target) * 100) : 0}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-slate">
                          {terisi}/{target} terisi
                        </span>
                      </div>
                    )}
                    <div className="relative z-10 mt-auto flex flex-wrap gap-2 self-start">
                      {m.status === 'DIKEMBALIKAN' ? (
                        <Button size="sm" variant="outline" onClick={() => void kirimUlang(m)} disabled={sibuk}>
                          Kirim ulang untuk diperiksa
                        </Button>
                      ) : m.status === 'DISETUJUI' ? (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => pilih(m)}>
                            Lihat detail
                          </Button>
                          <Button asChild size="sm" variant="outline">
                            <Link to="/kelola/rekrutmen/lowongan">
                              {m.lowongan_status === 'DRAF' ? 'Lengkapi lowongan' : 'Lihat lowongan'}
                            </Link>
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant={m.status === 'MENUNGGU_HR' ? 'default' : 'outline'}
                          onClick={() => pilih(m)}
                        >
                          {m.status === 'MENUNGGU_HR' ? 'Periksa' : 'Lihat'}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <LembarBawah
        sisi="kanan"
        ukuran="lebar"
        terbuka={fokus !== null}
        tutup={() => setFokus(null)}
        tutupLuar
        judul={fokus ? `${fokus.posisi}${(fokus.jumlah_final ?? fokus.jumlah) > 1 ? ` × ${fokus.jumlah_final ?? fokus.jumlah}` : ''}` : 'Permintaan tenaga'}
        subjudul={
          fokus && (
            <>
              <StatusKebutuhan status={statusPermintaan(fokus)} />
              {fokus.ditunda && <Badge variant="tunggu">Ditunda</Badge>}
              <Badge variant="netral" className="bg-canvas">
                <Buildings aria-hidden size={14} />
                {fokus.divisi_nama ?? fokus.divisi}
              </Badge>
              <Badge variant="netral" className="bg-canvas">
                {fokus.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan'}
              </Badge>
              <LencanaMendesak mendesak={fokus.mendesak} />
            </>
          )
        }
        sibuk={sibuk}
      >
        {fokus && (
          <div className="flex flex-col gap-4">
            <section aria-label="Keputusan" className="flex flex-col gap-3 rounded-panel bg-gold-soft p-4 empty:hidden">
              {bisaPutus && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="mr-auto text-sm text-ink">
                      {fokus.status === 'MENUNGGU_HR'
                        ? 'Pengajuan ini menunggu diperiksa HR.'
                        : 'Pengajuan ini menunggu persetujuan kamu.'}
                    </p>
                    {langkah === '' && (
                      <>
                        <Button size="sm" variant="bahaya" onClick={() => setLangkah('DITOLAK')}>Tolak</Button>
                        <Button size="sm" variant="outline" onClick={() => setLangkah('DIKEMBALIKAN')}>Kembalikan</Button>
                        <Button size="sm" onClick={() => setLangkah('DISETUJUI')}>
                          <Check aria-hidden />
                          Setujui
                        </Button>
                      </>
                    )}
                  </div>
                  {langkah === 'DISETUJUI' && fokus.status === 'MENUNGGU_HR' && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Label>
                          Jumlah akhir (diminta {fokus.jumlah})
                          <Input
                            type="number"
                            min={1}
                            max={100}
                            value={jumlahFinal}
                            onChange={(e) => setJumlahFinal(e.target.value)}
                          />
                        </Label>
                        <Label>
                          Biaya per orang {fokus.jenis_kerja === 'PEKERJA_HARIAN' ? 'per shift' : 'per bulan'}
                          <InputUang
                            value={biaya}
                            onValueChange={(n) => setBiaya(n === null ? '' : String(n))}
                            placeholder="Boleh dikosongkan"
                          />
                        </Label>
                      </div>
                      {Number(jumlahFinal) !== fokus.jumlah && (
                        <Label>
                          Kenapa jumlahnya diubah?
                          <Textarea
                            value={alasanUbah}
                            onChange={(e) => setAlasanUbah(e.target.value)}
                            rows={2}
                            placeholder="Pemohon akan melihat alasan ini"
                          />
                        </Label>
                      )}
                      <p className="text-sm text-steel">
                        {biaya !== '' && `Perkiraan total ${rupiah(Number(jumlahFinal) * Number(biaya))}. `}
                        {penyetuju.length
                          ? 'Setelah ini pengajuan diteruskan ke penyetuju.'
                          : 'Setelah ini draf lowongan dibuat, lalu HR melengkapi dan menerbitkannya.'}
                      </p>
                    </>
                  )}
                  {langkah !== '' && (
                    <>
                      <Label>
                        {langkah === 'DISETUJUI' ? 'Catatan (boleh kosong)' : 'Catatan untuk pemohon'}
                        <Textarea
                          value={nota}
                          onChange={(e) => setNota(e.target.value)}
                          rows={2}
                          placeholder={langkah === 'DISETUJUI' ? '' : 'Jelaskan alasannya'}
                        />
                      </Label>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={sibuk}
                          onClick={() => {
                            setLangkah('');
                            setSalah('');
                          }}
                        >
                          Batal
                        </Button>
                        <Button
                          size="sm"
                          variant={langkah === 'DITOLAK' ? 'bahaya' : 'default'}
                          memproses={sibuk}
                          onClick={() => void putuskan(langkah)}
                        >
                          {langkah === 'DITOLAK'
                            ? 'Tolak pengajuan'
                            : langkah === 'DIKEMBALIKAN'
                              ? 'Kembalikan ke pemohon'
                              : fokus.status === 'MENUNGGU_SETUJU'
                                ? `Setujui ${jumlahFinal} orang`
                                : penyetuju.length
                                  ? 'Setujui dan teruskan'
                                  : 'Setujui dan buat draf'}
                        </Button>
                      </div>
                    </>
                  )}
                </>
              )}
              {fokus.status === 'MENUNGGU_SETUJU' && !bisaPutus && (
                <p className="text-sm text-ink">
                  Pengajuan ini menunggu salah satu penyetuju yang ditunjuk atau superadmin.
                </p>
              )}
              {fokus.status === 'DIKEMBALIKAN' && (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-sm text-ink">Pengajuan ini dikembalikan ke pemohon.</p>
                  <Button size="sm" memproses={sibuk} onClick={() => void kirimUlang(fokus)}>
                    Kirim ulang untuk diperiksa
                  </Button>
                </div>
              )}
              {fokus.status === 'DISETUJUI' && (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-sm text-ink">
                    {fokus.lowongan_status === 'DRAF'
                      ? 'Disetujui. Lowongannya masih draf dan belum diterbitkan.'
                      : `Terisi ${fokus.pemenuhan?.terisi ?? 0} dari ${fokus.pemenuhan?.jumlah ?? fokus.jumlah_final ?? fokus.jumlah} orang.`}
                  </p>
                  <Button asChild size="sm">
                    <Link to="/kelola/rekrutmen/lowongan">
                      {fokus.lowongan_status === 'DRAF' ? 'Lengkapi lowongan' : 'Lihat lowongan'}
                    </Link>
                  </Button>
                </div>
              )}
              {salah && (
                <p role="alert" className="text-sm font-medium text-coral-dark">
                  {salah}
                </p>
              )}
            </section>
            <RingkasanPermintaan
              m={fokus}
              lowongan={(lowongan.data ?? []).find((l) => l.permintaan_id === fokus.id)}
              biaya={fokus.biaya_per_orang == null ? null : rupiah(fokus.biaya_per_orang)}
            />
            {(fokus.hr_nota || fokus.penyetuju_nota || fokus.alasan_ubah) && (
              <Kartu judul="Catatan">
                {fokus.alasan_ubah && (
                  <p className="text-sm">
                    <span className="text-steel">Jumlah diubah dari {fokus.jumlah}:</span> {fokus.alasan_ubah}
                  </p>
                )}
                {fokus.hr_nota && (
                  <p className="text-sm">
                    <span className="text-steel">HR:</span> {fokus.hr_nota}
                  </p>
                )}
                {fokus.penyetuju_nota && (
                  <p className="text-sm">
                    <span className="text-steel">Penyetuju:</span> {fokus.penyetuju_nota}
                  </p>
                )}
              </Kartu>
            )}
            {['MENUNGGU_HR', 'MENUNGGU_SETUJU', 'DISETUJUI'].includes(fokus.status) && (
              <Kartu judul="Atur pengajuan">
                <div className="flex flex-wrap items-end gap-3">
                  <Label className="min-w-48 flex-1">
                    Level jabatan
                    <NativeSelect value={levelIsi} onChange={(e) => setLevelIsi(e.target.value as LevelPermintaan | '')}>
                      <option value="">Belum ditentukan</option>
                      {LEVEL_REKRUTMEN.map((l) => (
                        <option key={l.kode} value={l.kode}>
                          {l.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Label>
                  <Checkbox isSelected={mendesakIsi} onChange={setMendesakIsi}>
                    Mendesak
                  </Checkbox>
                  <Button
                    variant="outline"
                    memproses={sibuk}
                    disabled={levelIsi === (fokus.level ?? '') && mendesakIsi === (fokus.mendesak ?? false)}
                    onClick={() => void simpanLevel()}
                  >
                    Simpan level
                  </Button>
                </div>
                {fokus.lama && fokus.status === 'DISETUJUI' && fokus.pemenuhan?.label !== 'TERPENUHI' && (
                  <div className="flex flex-wrap items-end gap-3 border-t border-hairline-soft pt-3">
                    {fokus.ditunda ? (
                      <Button variant="outline" memproses={sibuk} onClick={() => void ubahTunda('lanjut')}>
                        Lanjutkan proses
                      </Button>
                    ) : (
                      <>
                        <Label className="min-w-48 flex-1">
                          Alasan menunda
                          <Input
                            value={alasanTunda}
                            maxLength={255}
                            onChange={(e) => setAlasanTunda(e.target.value)}
                            placeholder="Misalnya anggaran belum turun"
                          />
                        </Label>
                        <Button variant="outline" memproses={sibuk} onClick={() => void ubahTunda('tunda')}>
                          Tunda proses
                        </Button>
                      </>
                    )}
                    {(fokus.jeda_hari ?? 0) > 0 && (
                      <p className="w-full text-xs text-steel">Sudah ditunda {fokus.jeda_hari} hari sebelumnya, tidak dihitung.</p>
                    )}
                  </div>
                )}
              </Kartu>
            )}
          </div>
        )}
      </LembarBawah>
    </div>
  );
}
