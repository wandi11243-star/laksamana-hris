import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  ArrowRight,
  Check,
  Clock,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import type { LevelPermintaan, PermintaanTenaga, Lowongan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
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
  const navigate = useNavigate();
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
  const rows = permintaan.data ?? [];
  const menungguHr = useMemo(
    () => rows.filter((m) => m.status === 'MENUNGGU_HR'),
    [rows],
  );
  const menungguSetuju = rows.filter((m) => m.status === 'MENUNGGU_SETUJU');
  const draft = (lowongan.data ?? []).filter((l) => l.status === 'DRAF');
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

  const ringkasan = [
    {
      jumlah: menungguHr.length,
      teks: 'permintaan baru',
      Ikon: Clock,
      tint: 'bg-yellow-light',
    },
    {
      jumlah: menungguSetuju.length,
      teks: 'menunggu persetujuan',
      Ikon: UsersThree,
      tint: 'bg-lilac-light',
    },
    {
      jumlah: draft.length,
      teks: 'draf belum terbit',
      Ikon: ArrowRight,
      tint: 'bg-sky-light',
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Perlu ditindak"
        className="grid gap-3 sm:grid-cols-3"
      >
        {ringkasan.map(({ jumlah, teks, Ikon, tint }) => (
          <div
            key={teks}
            className={`${cardVariants()} flex flex-col items-start gap-3`}
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className={`grid size-10 shrink-0 place-items-center rounded-full ${tint}`}
              >
                <Ikon size={20} weight="bold" />
              </span>
              <p className="min-w-0 text-sm text-steel">
                <strong className="mr-1 text-xl text-ink">{jumlah}</strong>
                {teks}
              </p>
            </div>
            {teks === 'draf belum terbit' && draft.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/kelola/rekrutmen/lowongan')}
              >
                Lengkapi draf
              </Button>
            )}
            {teks === 'permintaan baru' && menungguHr.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const first = menungguHr[0];
                  if (first) pilih(first);
                }}
              >
                Periksa permintaan
              </Button>
            )}
          </div>
        ))}
      </section>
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
          <div className="hidden overflow-hidden rounded-panel border border-hairline-soft bg-canvas shadow-panel md:block">
            <div className="grid grid-cols-[minmax(12rem,1fr)_4rem_4rem_8rem_12rem_15rem] gap-3 border-b border-hairline bg-surface px-4 py-3 text-xs font-semibold text-slate">
              <span>Posisi</span>
              <span className="text-right">Diminta</span>
              <span className="text-right">Final</span>
              <span className="text-right">Biaya / orang</span>
              <span>Keadaan</span>
              <span />
            </div>
            {rows.map((m) => (
              <div
                key={m.id}
                className="grid grid-cols-[minmax(12rem,1fr)_4rem_4rem_8rem_12rem_15rem] items-center gap-3 border-b border-hairline-soft [&>*:last-child]:justify-self-end px-4 py-3 last:border-0"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <span className="truncate">{m.posisi}</span>
                    <LencanaMendesak mendesak={m.mendesak} />
                  </p>
                  <p className="text-xs text-steel">
                    {m.divisi_nama ?? m.divisi} ·{' '}
                    {m.jenis_kerja === 'PEKERJA_HARIAN'
                      ? 'Pekerja Harian'
                      : 'Karyawan'}
                    {labelLevel(m.level) ? ` · ${labelLevel(m.level)}` : ''}
                  </p>
                  {m.status === 'DIKEMBALIKAN' && (
                    <p className="mt-1 truncate text-xs text-steel">
                      Catatan:{' '}
                      {m.penyetuju_nota || m.hr_nota || 'Tidak ada catatan.'}
                    </p>
                  )}
                </div>
                <span className="text-right text-sm">{m.jumlah}</span>
                <span className="text-right text-sm">
                  {m.jumlah_final ?? '—'}
                </span>
                <span className="text-right text-sm">
                  {rupiah(m.biaya_per_orang)}
                </span>
                <KeadaanPermintaan m={m} />
                {m.status === 'DIKEMBALIKAN' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void kirimUlang(m)}
                    disabled={sibuk}
                  >
                    Kirim ulang untuk diperiksa
                  </Button>
                ) : m.status === 'DISETUJUI' ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => pilih(m)}>
                      Lama proses
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link to="/kelola/rekrutmen/lowongan">
                        {m.lowongan_status === 'DRAF'
                          ? 'Lengkapi lowongan'
                          : 'Lihat lowongan'}
                      </Link>
                    </Button>
                  </div>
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
            ))}
          </div>
          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((m) => (
              <li
                key={m.id}
                className={`${cardVariants()} flex flex-col gap-3`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="flex flex-wrap items-center gap-2 text-ink text-lg font-bold lg:text-xl">
                      {m.posisi}
                      <LencanaMendesak mendesak={m.mendesak} />
                    </h2>
                    <p className="text-sm text-steel">
                      {m.divisi_nama ?? m.divisi} ·{' '}
                      {m.jenis_kerja === 'PEKERJA_HARIAN'
                        ? 'Pekerja Harian'
                        : 'Karyawan'}
                      {labelLevel(m.level) ? ` · ${labelLevel(m.level)}` : ''}{' '}
                      · {m.jumlah} orang
                    </p>
                  </div>
                  <KeadaanPermintaan m={m} />
                </div>
                {m.jumlah_final != null && (
                  <p className="text-sm text-steel">
                    Jumlah akhir {m.jumlah_final} orang
                    {m.alasan_ubah ? ` · ${m.alasan_ubah}` : ''}
                  </p>
                )}
                {m.status === 'DIKEMBALIKAN' && (
                  <p className="rounded-lg bg-surface p-3 text-sm text-ink">
                    <strong>Catatan pengembalian:</strong>{' '}
                    {m.penyetuju_nota || m.hr_nota || 'Tidak ada catatan.'}
                  </p>
                )}
                {m.status === 'DIKEMBALIKAN' ? (
                  <Button
                    className="w-full"
                    variant="outline"
                    onClick={() => void kirimUlang(m)}
                    disabled={sibuk}
                  >
                    Kirim ulang untuk diperiksa
                  </Button>
                ) : m.status === 'DISETUJUI' ? (
                  <div className="flex flex-col gap-2">
                    <Button
                      className="w-full"
                      variant="ghost"
                      onClick={() => pilih(m)}
                    >
                      Lama proses
                    </Button>
                    <Button asChild className="w-full" variant="outline">
                      <Link to="/kelola/rekrutmen/lowongan">
                        {m.lowongan_status === 'DRAF'
                          ? 'Lengkapi lowongan'
                          : 'Lihat lowongan'}
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <Button
                    className="w-full"
                    variant={m.status === 'MENUNGGU_HR' ? 'default' : 'outline'}
                    onClick={() => pilih(m)}
                  >
                    {m.status === 'MENUNGGU_HR' ? 'Periksa' : 'Lihat'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <LembarBawah
        pusat
        ukuran="lebar"
        terbuka={fokus !== null}
        tutup={() => setFokus(null)}
        judul="Periksa permintaan tenaga"
        sibuk={sibuk}
      >
        {fokus && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="flex flex-wrap items-center gap-2 text-ink text-lg font-bold lg:text-xl">
                  {fokus.posisi}
                  <LencanaMendesak mendesak={fokus.mendesak} />
                </h2>
                <p className="text-sm text-steel">
                  {fokus.divisi_nama ?? fokus.divisi} ·{' '}
                  {fokus.jenis_kerja === 'PEKERJA_HARIAN'
                    ? 'Pekerja Harian'
                    : 'Karyawan'}{' '}
                  ·{' '}
                  {fokus.jenis === 'PENGGANTI' ? 'Pengganti' : 'Tambahan orang'}
                </p>
              </div>
              <StatusKebutuhan status={statusPermintaan(fokus)} />
            </div>
            <div>
              <p className="text-xs font-medium text-steel">
                Alasan dari pemohon
              </p>
              <p className="mt-1 text-sm text-ink">
                {fokus.alasan || 'Belum ada alasan.'}
              </p>
            </div>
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
              <Input
                type="number"
                min={0}
                value={biaya}
                onChange={(e) => setBiaya(e.target.value)}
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
                <p className="text-xs font-medium text-steel">Lama proses</p>
                <RincianLama lama={fokus.lama} />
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
              <div className="flex flex-col gap-2 border-t border-hairline pt-3">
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
                <div className="flex flex-col gap-2 border-t border-hairline pt-3">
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
          </div>
        )}
      </LembarBawah>
    </div>
  );
}
