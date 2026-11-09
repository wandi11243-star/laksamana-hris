import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Clock,
  UserPlus,
  UsersThree,
} from '@phosphor-icons/react';
import { Navigate } from 'react-router';
import type { PermintaanTenaga as Permintaan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { Textarea } from '@/komponen/ui/textarea';
import { Badge } from '@/komponen/ui/badge';
import { LembarBawah } from '../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import {
  IkonStatusRekrutmen,
  labelStatusRekrutmen,
  statusPermintaan,
  TINT_STATUS_REKRUTMEN,
} from './kelola/rekrutmen-status';

function Rupiah({ nilai }: { nilai: number | null | undefined }) {
  return (
    <>
      {nilai == null
        ? 'Belum diisi'
        : new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
          }).format(nilai)}
    </>
  );
}

function Status({ nilai }: { nilai: string }) {
  return (
    <Badge
      variant="netral"
      className={TINT_STATUS_REKRUTMEN[nilai] ?? 'bg-steel-light text-ink'}
    >
      <IkonStatusRekrutmen status={nilai} />
      {labelStatusRekrutmen(nilai)}
    </Badge>
  );
}

export function StatusPemenuhan({
  nilai,
}: {
  nilai: NonNullable<Permintaan['pemenuhan']>;
}) {
  const label =
    nilai.label === 'SEDANG_DICARI'
      ? 'Sedang dicari'
      : nilai.label === 'TERISI'
        ? `Terisi ${nilai.terisi} dari ${nilai.jumlah}`
        : nilai.label === 'TERPENUHI'
          ? 'Terpenuhi'
          : 'Ditutup';
  const mulai = nilai.mulai_kerja
    ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(`${nilai.mulai_kerja}T00:00:00+07:00`))
    : '';
  return (
    <Badge variant="netral" className="bg-sky-light text-ink">
      {label}{mulai ? ` · Mulai kerja ${mulai}` : ''}
    </Badge>
  );
}

export function PermintaanTenaga() {
  const today = useToday();
  const bolehKepala = today.data?.lingkup === 'divisi';
  const bolehSetuju = today.data?.bolehSetujuRekrutmen === true;
  const pilihanDivisi = useQueryAman(
    ['permintaan-divisi'],
    () => klien.get<{ id: string; nama: string }[]>('/hris/permintaan/divisi'),
    { enabled: bolehKepala },
  );
  const milik = useQueryAman(
    ['permintaan-tenaga-saya'],
    () => klien.get<Permintaan[]>('/hris/permintaan'),
    { enabled: bolehKepala },
  );
  const persetujuan = useQueryAman(
    ['permintaan-tenaga-persetujuan'],
    () => klien.get<Permintaan[]>('/hris/permintaan?sebagai=penyetuju'),
    { enabled: bolehSetuju },
  );
  const sayaId = today.data?.siapa.id;
  const milikSaya = useMemo(
    () => (milik.data ?? []).filter((m) => m.pemohon_id === sayaId),
    [milik.data, sayaId],
  );
  const [formTerbuka, setFormTerbuka] = useState(false);
  const [fokus, setFokus] = useState<Permintaan | null>(null);
  const [posisi, setPosisi] = useState('');
  const [divisiId, setDivisiId] = useState('');
  const [jumlah, setJumlah] = useState('1');
  const [jenisKerja, setJenisKerja] = useState<'KARYAWAN' | 'PEKERJA_HARIAN'>(
    'KARYAWAN',
  );
  const [jenis, setJenis] = useState<'TAMBAHAN' | 'PENGGANTI'>('TAMBAHAN');
  const [tanggal, setTanggal] = useState('');
  const [alasan, setAlasan] = useState('');
  const [kualifikasi, setKualifikasi] = useState('');
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    const satu =
      pilihanDivisi.data?.length === 1 ? pilihanDivisi.data[0] : undefined;
    if (satu) setDivisiId(satu.id);
  }, [pilihanDivisi.data]);

  if (today.isSuccess && !bolehKepala && !bolehSetuju)
    return <Navigate to="/" replace />;

  const reset = () => {
    setPosisi('');
    setDivisiId(
      pilihanDivisi.data?.length === 1 ? (pilihanDivisi.data[0]?.id ?? '') : '',
    );
    setJumlah('1');
    setJenisKerja('KARYAWAN');
    setJenis('TAMBAHAN');
    setTanggal('');
    setAlasan('');
    setKualifikasi('');
    setSalah('');
  };
  const ajukan = async () => {
    if (
      posisi.trim() === '' ||
      alasan.trim() === '' ||
      (pilihanDivisi.data?.length !== 1 && divisiId === '')
    ) {
      setSalah('Pilih divisi, lalu isi posisi dan alasan kebutuhan.');
      return;
    }
    const n = Number(jumlah);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      setSalah('Jumlah harus antara 1 dan 100 orang.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/permintaan', {
        divisi: divisiId,
        posisi: posisi.trim(),
        jumlah: n,
        jenis_kerja: jenisKerja,
        jenis,
        dibutuhkan_tgl: tanggal || null,
        alasan: alasan.trim(),
        kualifikasi: kualifikasi.trim() || null,
      });
      setPesan(
        'Permintaan terkirim ke HR. Anda akan melihat catatan atau perkembangan di daftar ini.',
      );
      setFormTerbuka(false);
      reset();
      void milik.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Permintaan belum terkirim. Coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const bukaLengkapi = (m: Permintaan) => {
    setFokus(m);
    setDivisiId('');
    setPosisi(m.posisi);
    setJumlah(String(m.jumlah));
    setJenisKerja(m.jenis_kerja);
    setJenis(m.jenis === 'PENGGANTI' ? 'PENGGANTI' : 'TAMBAHAN');
    setTanggal(m.dibutuhkan_tgl ?? '');
    setAlasan(m.alasan);
    setKualifikasi(m.kualifikasi ?? '');
    setNota('');
    setSalah('');
  };
  const kirimUlang = async () => {
    if (!fokus) return;
    const n = Number(jumlah);
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n > 100 ||
      posisi.trim() === '' ||
      alasan.trim() === ''
    ) {
      setSalah('Periksa posisi, jumlah, dan alasan sebelum mengirim ulang.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const terbaru = await klien.patch<Permintaan>(
        `/hris/permintaan/${fokus.id}`,
        {
          posisi: posisi.trim(),
          jumlah: n,
          jenis_kerja: jenisKerja,
          jenis,
          dibutuhkan_tgl: tanggal || null,
          alasan: alasan.trim(),
          kualifikasi: kualifikasi.trim() || null,
          berubah: fokus.berubah,
        },
      );
      await klien.post(`/hris/permintaan/${fokus.id}/kirim-ulang`, {
        berubah: terbaru.berubah,
      });
      setPesan('Permintaan dikirim ulang ke HR.');
      setFokus(null);
      void milik.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Permintaan belum terkirim ulang. Coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };
  const putuskan = async (status: 'DISETUJUI' | 'DIKEMBALIKAN' | 'DITOLAK') => {
    if (!fokus) return;
    if (status !== 'DISETUJUI' && nota.trim() === '') {
      setSalah('Catatan wajib diisi saat mengembalikan atau menolak.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/permintaan/${fokus.id}/decision`, {
        status,
        nota: nota.trim(),
        berubah: fokus.berubah,
      });
      setPesan(
        status === 'DISETUJUI'
          ? 'Permintaan disetujui. HR akan melengkapi draf lowongan.'
          : status === 'DIKEMBALIKAN'
            ? 'Permintaan dikembalikan ke pemohon.'
            : 'Permintaan tidak disetujui.',
      );
      setFokus(null);
      void persetujuan.refetch();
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

  const fieldDasar = (
    <>
      {pilihanDivisi.data && pilihanDivisi.data.length > 1 && (
        <Label>
          Divisi
          <NativeSelect
            value={divisiId}
            onChange={(e) => setDivisiId(e.target.value)}
          >
            <option value="">Pilih divisi</option>
            {pilihanDivisi.data.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nama}
              </option>
            ))}
          </NativeSelect>
        </Label>
      )}
      {pilihanDivisi.data?.length === 1 && (
        <p className="rounded-xl bg-surface p-3 text-sm text-steel">
          Divisi:{' '}
          <strong className="text-ink">{pilihanDivisi.data[0]?.nama}</strong>
        </p>
      )}
      <Label>
        Posisi
        <Input
          value={posisi}
          onChange={(e) => setPosisi(e.target.value)}
          placeholder="Contoh: Barista"
        />
      </Label>
      <Label>
        Berapa orang?
        <Input
          type="number"
          min={1}
          max={100}
          value={jumlah}
          onChange={(e) => setJumlah(e.target.value)}
        />
      </Label>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">
          Status kerja
        </legend>
        <ToggleGroup
          aria-label="Status kerja"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[jenisKerja]}
          onSelectionChange={(keys) => {
            const value = [...keys][0];
            if (value === 'KARYAWAN' || value === 'PEKERJA_HARIAN')
              setJenisKerja(value);
          }}
        >
          <ToggleGroupItem id="KARYAWAN" className="flex-1">
            Karyawan
          </ToggleGroupItem>
          <ToggleGroupItem id="PEKERJA_HARIAN" className="flex-1">
            Pekerja Harian
          </ToggleGroupItem>
        </ToggleGroup>
      </fieldset>
      {jenisKerja === 'PEKERJA_HARIAN' && (
        <p className="rounded-xl bg-sky-light p-3 text-sm text-ink">
          Permintaan ini untuk menambah orang baru ke pool Pekerja Harian.
          Kebutuhan orang untuk shift tertentu tetap diajukan lewat modul Daily
          Worker.
        </p>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">
          Kenapa dibutuhkan?
        </legend>
        <ToggleGroup
          aria-label="Alasan kebutuhan"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[jenis]}
          onSelectionChange={(keys) => {
            const value = [...keys][0];
            if (value === 'TAMBAHAN' || value === 'PENGGANTI') setJenis(value);
          }}
        >
          <ToggleGroupItem id="TAMBAHAN" className="flex-1">
            Tambahan
          </ToggleGroupItem>
          <ToggleGroupItem id="PENGGANTI" className="flex-1">
            Pengganti
          </ToggleGroupItem>
        </ToggleGroup>
      </fieldset>
      <Label>
        Kapan dibutuhkan?
        <Input
          type="date"
          value={tanggal}
          onChange={(e) => setTanggal(e.target.value)}
        />
      </Label>
      <Label>
        Ceritakan alasannya
        <Textarea
          value={alasan}
          onChange={(e) => setAlasan(e.target.value)}
          rows={3}
          placeholder="Jelaskan kebutuhan tim"
        />
      </Label>
      <Label>
        Kemampuan yang dicari{' '}
        <span className="text-xs font-normal text-steel">
          Boleh dikosongkan
        </span>
        <Textarea
          value={kualifikasi}
          onChange={(e) => setKualifikasi(e.target.value)}
          rows={3}
          placeholder="Misalnya: bisa manual brew, siap shift malam"
        />
      </Label>
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pb-8 pt-4 sm:px-6">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-11 place-items-center rounded-full bg-yellow-light text-ink"
        >
          <UsersThree size={22} weight="bold" />
        </span>
        <div>
          <p className="text-sm text-steel">Laksamana Muda</p>
          <h1 className="text-xl font-semibold text-ink">Permintaan tenaga</h1>
        </div>
      </div>
      {pesan && (
        <p
          role="status"
          className="rounded-xl bg-mint-light p-3 text-sm text-ink"
        >
          {pesan}
        </p>
      )}

      {bolehKepala && (
        <section className={cardVariants()}>
          <CardTitle>Permintaan saya</CardTitle>
          <p className="mt-1 text-sm text-steel">
            Ajukan kebutuhan tim. HR akan memeriksa jumlah dan menindaklanjuti
            permintaan.
          </p>
          <Button
            onClick={() => {
              reset();
              setFormTerbuka(true);
            }}
            className="mt-4 w-full"
          >
            <UserPlus aria-hidden size={18} />
            Minta tambahan orang
          </Button>
          {milik.isPending ? (
            <p role="status" className="mt-4 text-sm text-steel">
              Memuat permintaan…
            </p>
          ) : milik.isError ? (
            <p role="alert" className="mt-4 text-sm text-coral-dark">
              Permintaan belum bisa dimuat.
            </p>
          ) : milikSaya.length === 0 ? (
            <p className="mt-4 rounded-xl bg-surface p-3 text-sm text-steel">
              Belum ada permintaan dari Anda.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {milikSaya.map((m) => (
                <li
                  key={m.id}
                  className={`${cardVariants()} flex flex-col gap-3`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-ink">{m.posisi}</h2>
                      <p className="flex items-center gap-1 text-sm text-steel">
                        <Briefcase aria-hidden size={14} />
                        {m.divisi_nama ?? m.divisi} · Diminta {m.jumlah} orang ·{' '}
                        {m.jenis_kerja === 'PEKERJA_HARIAN'
                          ? 'Pekerja Harian'
                          : 'Karyawan'}
                        {m.jenis === 'PENGGANTI' ? ' · Pengganti' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Status nilai={statusPermintaan(m)} />
                      {m.status === 'DISETUJUI' && m.pemenuhan && (
                        <StatusPemenuhan nilai={m.pemenuhan} />
                      )}
                    </div>
                  </div>
                  {m.jumlah_final !== null && (
                    <p className="text-sm text-ink">
                      Jumlah akhir: {m.jumlah_final} orang
                      {m.alasan_ubah ? ` · ${m.alasan_ubah}` : ''}
                    </p>
                  )}
                  {m.hr_nota && (
                    <p className="rounded-lg bg-surface p-3 text-sm text-ink">
                      <strong>Catatan HR:</strong> {m.hr_nota}
                    </p>
                  )}
                  {m.penyetuju_nota && (
                    <p className="rounded-lg bg-surface p-3 text-sm text-ink">
                      <strong>Catatan penyetuju:</strong> {m.penyetuju_nota}
                    </p>
                  )}
                  {m.status === 'DISETUJUI' && m.lowongan_status === 'DRAF' && (
                    <p className="text-sm text-steel">
                      HR sedang melengkapi lowongan sebelum diterbitkan.
                    </p>
                  )}
                  {m.status === 'MENUNGGU_HR' && (
                    <p className="flex items-center gap-2 text-sm text-steel">
                      <Clock aria-hidden size={16} />
                      Menunggu pemeriksaan HR.
                    </p>
                  )}
                  {m.status === 'DIKEMBALIKAN' && (
                    <Button
                      variant="outline"
                      onClick={() => bukaLengkapi(m)}
                      className="w-full"
                    >
                      Lengkapi dan kirim ulang
                      <ArrowRight aria-hidden size={16} />
                    </Button>
                  )}
                  {m.status === 'DITOLAK' && (
                    <p className="text-sm text-steel">
                      Permintaan ini tidak dilanjutkan.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {bolehSetuju && (
        <section className={cardVariants()}>
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="grid size-10 shrink-0 place-items-center rounded-full bg-lilac-light text-ink"
            >
              <Check size={20} weight="bold" />
            </span>
            <div>
              <CardTitle>Perlu persetujuan Anda</CardTitle>
              <p className="mt-1 text-sm text-steel">
                HR sudah memeriksa jumlah dan perkiraan biaya. Persetujuan
                membuat draf lowongan, belum menerbitkannya.
              </p>
            </div>
          </div>
          {persetujuan.isPending ? (
            <p role="status" className="mt-4 text-sm text-steel">
              Memuat permintaan…
            </p>
          ) : persetujuan.isError ? (
            <p role="alert" className="mt-4 text-sm text-coral-dark">
              Daftar persetujuan belum bisa dimuat.
            </p>
          ) : (persetujuan.data ?? []).length === 0 ? (
            <p className="mt-4 rounded-xl bg-surface p-3 text-sm text-steel">
              Belum ada permintaan yang menunggu persetujuan.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {(persetujuan.data ?? []).map((m) => (
                <li
                  key={m.id}
                  className={`${cardVariants()} flex flex-col gap-3`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-ink">{m.posisi}</h2>
                      <p className="flex items-center gap-1 text-sm text-steel">
                        <Briefcase aria-hidden size={14} />
                        {m.divisi_nama ?? m.divisi} ·{' '}
                        {m.jenis_kerja === 'PEKERJA_HARIAN'
                          ? 'Pekerja Harian'
                          : 'Karyawan'}{' '}
                        ·{' '}
                        {m.jenis === 'PENGGANTI'
                          ? 'Pengganti'
                          : 'Tambahan orang'}
                      </p>
                    </div>
                    <Status nilai={m.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface p-3 text-sm">
                    <div>
                      <p className="text-xs text-steel">Jumlah akhir</p>
                      <p className="font-semibold text-ink">
                        {m.jumlah_final ?? m.jumlah} orang
                      </p>
                      <p className="text-xs text-steel">Diminta {m.jumlah}</p>
                    </div>
                    <div>
                      <p className="text-xs text-steel">Perkiraan biaya</p>
                      <p className="font-semibold text-ink">
                        <Rupiah nilai={m.biaya_per_orang} />
                      </p>
                      <p className="text-xs text-steel">
                        per{' '}
                        {m.jenis_kerja === 'PEKERJA_HARIAN' ? 'shift' : 'bulan'}{' '}
                        / orang
                      </p>
                    </div>
                  </div>
                  {m.alasan && (
                    <p className="text-sm text-ink">
                      <span className="block text-xs text-steel">
                        Alasan permintaan
                      </span>
                      {m.alasan}
                    </p>
                  )}
                  {m.hr_nota && (
                    <p className="text-sm text-ink">
                      <span className="block text-xs text-steel">
                        Catatan HR
                      </span>
                      {m.hr_nota}
                    </p>
                  )}
                  <Button
                    onClick={() => {
                      setFokus(m);
                      setNota('');
                      setSalah('');
                    }}
                    className="w-full"
                  >
                    Tinjau permintaan
                    <ArrowRight aria-hidden size={16} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <LembarBawah
        pusat
        ukuran="lebar"
        terbuka={formTerbuka || fokus?.status === 'DIKEMBALIKAN'}
        tutup={() => {
          setFormTerbuka(false);
          setFokus(null);
        }}
        judul={
          fokus?.status === 'DIKEMBALIKAN'
            ? 'Lengkapi permintaan'
            : 'Minta tambahan orang'
        }
        sibuk={sibuk}
      >
        <div className="flex flex-col gap-4">
          {fieldDasar}
          {salah && (
            <p role="alert" className="text-sm font-medium text-coral-dark">
              {salah}
            </p>
          )}
          {fokus?.status === 'DIKEMBALIKAN' ? (
            <Button
              onClick={() => void kirimUlang()}
              disabled={sibuk}
              className="w-full"
            >
              <ArrowRight aria-hidden />
              Kirim ulang ke HR
            </Button>
          ) : (
            <Button
              onClick={() => void ajukan()}
              disabled={sibuk}
              className="w-full"
            >
              <ArrowRight aria-hidden />
              Kirim ke HR
            </Button>
          )}
        </div>
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="lebar"
        terbuka={fokus !== null && fokus.status === 'MENUNGGU_SETUJU'}
        tutup={() => setFokus(null)}
        judul="Perlu persetujuan Anda"
        sibuk={sibuk}
      >
        {fokus && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  {fokus.posisi}
                </h2>
                <p className="flex items-center gap-1 text-sm text-steel">
                  <Briefcase aria-hidden size={14} />
                  {fokus.divisi_nama ?? fokus.divisi} ·{' '}
                  {fokus.jenis_kerja === 'PEKERJA_HARIAN'
                    ? 'Pekerja Harian'
                    : 'Karyawan'}{' '}
                  ·{' '}
                  {fokus.jenis === 'PENGGANTI' ? 'Pengganti' : 'Tambahan orang'}
                </p>
              </div>
              <Status nilai={fokus.status} />
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface p-3">
              <div>
                <p className="text-xs text-steel">Jumlah akhir</p>
                <p className="font-semibold">
                  {fokus.jumlah_final ?? fokus.jumlah} orang
                </p>
                <p className="text-xs text-steel">Diminta {fokus.jumlah}</p>
              </div>
              <div>
                <p className="text-xs text-steel">Perkiraan biaya</p>
                <p className="font-semibold">
                  <Rupiah nilai={fokus.biaya_per_orang} />
                </p>
                <p className="text-xs text-steel">
                  per{' '}
                  {fokus.jenis_kerja === 'PEKERJA_HARIAN' ? 'shift' : 'bulan'} /
                  orang
                </p>
              </div>
            </div>
            <p className="text-sm">
              <span className="block text-xs text-steel">
                Alasan permintaan
              </span>
              {fokus.alasan}
            </p>
            {fokus.hr_nota && (
              <p className="text-sm">
                <span className="block text-xs text-steel">Catatan HR</span>
                {fokus.hr_nota}
              </p>
            )}
            <Label>
              Catatan Anda{' '}
              <span className="text-xs font-normal text-steel">
                Wajib jika dikembalikan atau ditolak
              </span>
              <Textarea
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                rows={3}
                placeholder="Tuliskan alasan keputusan"
              />
            </Label>
            {salah && (
              <p role="alert" className="text-sm font-medium text-coral-dark">
                {salah}
              </p>
            )}
            <Button
              onClick={() => void putuskan('DISETUJUI')}
              disabled={sibuk}
              className="w-full"
            >
              <Check aria-hidden />
              Setujui {fokus.jumlah_final ?? fokus.jumlah} orang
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
        )}
      </LembarBawah>
    </div>
  );
}
