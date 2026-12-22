import { InputUang } from '@/komponen/ui/isian-uang';
import { useState } from 'react';
import { Link } from 'react-router';
import {
  Check,
  WarningCircle,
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

/** Read-only summary of a request: time spent, candidates, who asked, and what for. */
function RingkasanPermintaan({ m, lowongan }: { m: PermintaanTenaga; lowongan?: Lowongan }) {
  const kandidat = useQueryAman(
    ['kelola-lamaran', lowongan?.id ?? '', '', '1'],
    () => klien.get<LamaranBaris[]>(`/hris/lamaran?lowongan=${lowongan?.id}`),
    { enabled: Boolean(lowongan?.id) },
  );
  const orang = Array.isArray(kandidat.data) ? kandidat.data : [];
  const butir: Array<[string, string]> = [
    ['Diajukan oleh', m.pemohon_nama || '–'],
    ['Tanggal pengajuan', m.dibuat ? tanggalPanjang(m.dibuat) : '–'],
    ['Dibutuhkan mulai', m.dibutuhkan_tgl ? tanggalPanjang(m.dibutuhkan_tgl) : '–'],
    ['Jenis', m.jenis === 'PENGGANTI' ? 'Pengganti' : 'Tambahan orang'],
    ['Status kerja', [m.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan', labelLevel(m.level)].filter(Boolean).join(' · ')],
    ['Alasan', m.alasan || 'Belum ada alasan.'],
  ];
  const kualifikasi = butirTeks(m.kualifikasi);
  const tugas = butirTeks(lowongan?.deskripsi);
  return (
    <>
      {m.lama && (
        <section aria-label="Lama proses" className="flex flex-col gap-2 rounded-xl border border-hairline-soft bg-canvas p-4 shadow-panel">
          <h3 className="text-base font-bold text-ink">Sudah berjalan {m.lama.total} hari</h3>
          <RincianLama lama={m.lama} />
        </section>
      )}
      <section aria-label="Kandidat" className="flex flex-col gap-2 rounded-xl border border-hairline-soft bg-canvas p-4 shadow-panel">
        <h3 className="text-base font-bold text-ink">Kandidat ({orang.length})</h3>
        {orang.length === 0 ? (
          <p className="text-sm text-steel">Belum ada kandidat. Lamaran akan muncul di sini setelah lowongan menerimanya.</p>
        ) : (
          <ul className="divide-y divide-hairline-soft">
            {orang.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link className="font-semibold text-ink underline-offset-2 hover:underline" to={`/kelola/rekrutmen/lamaran/${k.id}`}>
                  {k.nama}
                </Link>
                <Badge variant="netral">{labelStatusRekrutmen(k.tahap)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-hairline-soft bg-canvas p-4 text-sm shadow-panel md:grid-cols-4">
        {butir.map(([label, nilai]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-steel">{label}</dt>
            <dd className="font-semibold break-words text-ink">{nilai}</dd>
          </div>
        ))}
      </dl>
      {(tugas.length > 0 || kualifikasi.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {([['Job desc', tugas], ['Kualifikasi', kualifikasi]] as const).map(([judul, isi]) =>
            isi.length > 0 ? (
              <section key={judul} aria-label={judul} className="rounded-xl border border-hairline-soft bg-canvas p-4 shadow-panel">
                <h3 className="text-base font-bold text-ink">{judul}</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
                  {isi.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </section>
            ) : null,
          )}
        </div>
      )}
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
    setSalah('');
  };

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
                      'flex flex-col gap-3 border-l-4',
                      AKSEN_GOLONGAN[golongan(m)],
                    )}
                  >
                    <div className="flex flex-col gap-2">
                      <h2 className="text-lg font-bold text-ink">
                        {m.posisi}
                        {orang > 1 && <span className="font-semibold text-steel"> × {orang}</span>}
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
                    <div className="mt-auto flex flex-wrap gap-2">
                      {m.status === 'DIKEMBALIKAN' ? (
                        <Button size="sm" variant="outline" onClick={() => void kirimUlang(m)} disabled={sibuk}>
                          Kirim ulang untuk diperiksa
                        </Button>
                      ) : m.status === 'DISETUJUI' ? (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => pilih(m)}>
                            Lama proses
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
        judul={fokus ? `${fokus.posisi}${(fokus.jumlah_final ?? fokus.jumlah) > 1 ? ` × ${fokus.jumlah_final ?? fokus.jumlah}` : ''}` : 'Permintaan tenaga'}
        sibuk={sibuk}
      >
        {fokus && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusKebutuhan status={statusPermintaan(fokus)} />
              <Badge variant="netral">{fokus.divisi_nama ?? fokus.divisi}</Badge>
              <LencanaMendesak mendesak={fokus.mendesak} />
            </div>
            {(fokus.status === 'MENUNGGU_HR' || fokus.status === 'MENUNGGU_SETUJU' || fokus.status === 'DIKEMBALIKAN' || fokus.status === 'DISETUJUI' || salah) && (
              <section aria-label="Keputusan" className="flex flex-col gap-3 rounded-xl bg-yellow-light p-4">
            {(fokus.status === 'MENUNGGU_HR' ||
              fokus.status === 'MENUNGGU_SETUJU') && (
              <Label>
                Catatan keputusan
                <Textarea
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                  rows={2}
                  placeholder="Wajib saat mengembalikan atau menolak"
                />
              </Label>
            )}
            {salah && (
              <p role="alert" className="text-sm font-medium text-coral-dark">
                {salah}
              </p>
            )}
            {fokus.status === 'DIKEMBALIKAN' && (
              <Button
                onClick={() => void kirimUlang(fokus)}
                disabled={sibuk}
                className="w-full"
              >
                Kirim ulang untuk diperiksa
              </Button>
            )}
            {fokus.status === 'DISETUJUI' && (
              <Button asChild className="w-full">
                <Link to="/kelola/rekrutmen/lowongan">
                  {fokus.lowongan_status === 'DRAF'
                    ? 'Lengkapi lowongan'
                    : 'Lihat lowongan'}
                </Link>
              </Button>
            )}
            {fokus.status === 'MENUNGGU_HR' && (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-steel">
                  {penyetuju.length
                    ? 'Setelah diperiksa, permintaan diteruskan ke salah satu penyetuju.'
                    : 'Setelah diperiksa, draf lowongan dibuat dan perlu diterbitkan HR.'}
                </p>
                <Button
                  onClick={() => void putuskan('DISETUJUI')}
                  disabled={sibuk}
                  className="w-full"
                >
                  <Check aria-hidden />
                  {penyetuju.length
                    ? 'Setujui dan teruskan'
                    : 'Setujui dan buat draf'}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    onClick={() => void putuskan('DIKEMBALIKAN')}
                    disabled={sibuk}
                    className="whitespace-normal"
                  >
                    Kembalikan
                  </Button>
                  <Button
                    variant="bahaya"
                    onClick={() => void putuskan('DITOLAK')}
                    disabled={sibuk}
                    className="whitespace-normal"
                  >
                    Tolak
                  </Button>
                </div>
              </div>
            )}
            {fokus.status === 'MENUNGGU_SETUJU' &&
              (today.data?.bolehSetujuRekrutmen ? (
                <div className="flex flex-col gap-2">
                  <Button
                    onClick={() => void putuskan('DISETUJUI')}
                    disabled={sibuk}
                    className="w-full"
                  >
                    <Check aria-hidden />
                    Setujui {jumlahFinal} orang
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      onClick={() => void putuskan('DIKEMBALIKAN')}
                      disabled={sibuk}
                    >
                      Kembalikan
                    </Button>
                    <Button
                      variant="bahaya"
                      onClick={() => void putuskan('DITOLAK')}
                      disabled={sibuk}
                    >
                      Tolak
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-lilac-light p-3 text-sm text-ink">
                  Permintaan ini menunggu salah satu penyetuju yang ditunjuk
                  atau superadmin.
                </p>
              ))}
              </section>
            )}
            <RingkasanPermintaan
              m={fokus}
              lowongan={(lowongan.data ?? []).find((l) => l.permintaan_id === fokus.id)}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Label>
                Jumlah diminta
                <Input value={`${fokus.jumlah} orang`} readOnly />
              </Label>
              <Label>
                Jumlah akhir
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={jumlahFinal}
                  onChange={(e) => setJumlahFinal(e.target.value)}
                  disabled={fokus.status !== 'MENUNGGU_HR'}
                />
              </Label>
            </div>
            {Number(jumlahFinal) !== fokus.jumlah &&
              fokus.status === 'MENUNGGU_HR' && (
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
            <Label>
              Perkiraan biaya per orang{' '}
              {fokus.jenis_kerja === 'PEKERJA_HARIAN'
                ? 'per shift'
                : 'per bulan'}
              <InputUang
                value={biaya}
                onValueChange={(n) => setBiaya(n === null ? '' : String(n))}
                disabled={fokus.status !== 'MENUNGGU_HR'}
                placeholder="Boleh dikosongkan"
              />
            </Label>
            {biaya !== '' && (
              <p className="rounded-xl bg-surface p-3 text-sm text-ink">
                Perkiraan total: {rupiah(Number(jumlahFinal) * Number(biaya))}
              </p>
            )}
            {biaya === '' && fokus.status === 'MENUNGGU_HR' && (
              <p className="flex items-start gap-2 rounded-xl bg-yellow-light p-3 text-sm text-ink">
                <WarningCircle aria-hidden size={18} />
                Biaya belum diisi. Anda tetap bisa meneruskan permintaan.
              </p>
            )}
            {['MENUNGGU_HR', 'MENUNGGU_SETUJU', 'DISETUJUI'].includes(
              fokus.status,
            ) && (
              <div className="flex flex-col gap-2 rounded-xl bg-surface p-3">
                <Label>
                  Level jabatan
                  <NativeSelect
                    value={levelIsi}
                    onChange={(e) =>
                      setLevelIsi(e.target.value as LevelPermintaan | '')
                    }
                  >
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
                  disabled={
                    levelIsi === (fokus.level ?? '') &&
                    mendesakIsi === (fokus.mendesak ?? false)
                  }
                  onClick={() => void simpanLevel()}
                  className="w-full"
                >
                  Simpan level
                </Button>
              </div>
            )}
            {fokus.lama && (
              <div className="flex flex-col gap-2 rounded-xl bg-surface p-3">
                <p className="text-xs font-medium text-steel">Jeda proses</p>
                {fokus.ditunda && (
                  <p className="text-sm text-ink">
                    <strong>Ditunda:</strong> {fokus.ditunda_alasan || 'Tanpa alasan.'}
                  </p>
                )}
                {(fokus.jeda_hari ?? 0) > 0 && (
                  <p className="text-xs text-steel">
                    Sudah ditunda {fokus.jeda_hari} hari sebelumnya, tidak dihitung.
                  </p>
                )}
                {fokus.status === 'DISETUJUI' &&
                  fokus.pemenuhan?.label !== 'TERPENUHI' &&
                  (fokus.ditunda ? (
                    <Button
                      variant="outline"
                      memproses={sibuk}
                      onClick={() => void ubahTunda('lanjut')}
                      className="w-full"
                    >
                      Lanjutkan proses
                    </Button>
                  ) : (
                    <div className="flex flex-col gap-2 border-t border-hairline pt-3">
                      <Label>
                        Alasan menunda
                        <Input
                          value={alasanTunda}
                          maxLength={255}
                          onChange={(e) => setAlasanTunda(e.target.value)}
                          placeholder="Misalnya anggaran belum turun"
                        />
                      </Label>
                      <Button
                        variant="outline"
                        memproses={sibuk}
                        onClick={() => void ubahTunda('tunda')}
                        className="w-full"
                      >
                        Tunda proses
                      </Button>
                    </div>
                  ))}
              </div>
            )}
            {fokus.hr_nota && (
              <div>
                <p className="text-xs font-medium text-steel">Catatan HR</p>
                <p className="text-sm">{fokus.hr_nota}</p>
              </div>
            )}
            {fokus.status === 'DIKEMBALIKAN' &&
              (fokus.penyetuju_nota || fokus.hr_nota) && (
                <div>
                  <p className="text-xs font-medium text-steel">
                    Catatan pengembalian
                  </p>
                  <p className="text-sm">
                    {fokus.penyetuju_nota || fokus.hr_nota}
                  </p>
                </div>
              )}
            {fokus.penyetuju_nota && (
              <div>
                <p className="text-xs font-medium text-steel">
                  Catatan penyetuju
                </p>
                <p className="text-sm">{fokus.penyetuju_nota}</p>
              </div>
            )}
            {fokus.status === 'MENUNGGU_SETUJU' && (
              <p className="rounded-xl bg-lilac-light p-3 text-sm text-ink">
                Jumlah dan biaya sudah diperiksa. Perubahan perlu dikembalikan
                dulu.
              </p>
            )}
            {fokus.status === 'MENUNGGU_HR' && (
              <p className="text-sm text-steel">
                Berikutnya:{' '}
                {penyetuju.length
                  ? 'permintaan diteruskan ke penyetuju'
                  : 'HR melengkapi lalu menerbitkan draf lowongan'}
                .
              </p>
            )}
            {fokus.status === 'MENUNGGU_SETUJU' && (
              <p className="text-sm text-steel">
                Berikutnya: penyetuju memberi keputusan.
              </p>
            )}
          </div>
        )}
      </LembarBawah>
    </div>
  );
}
