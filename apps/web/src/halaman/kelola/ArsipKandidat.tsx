import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Lowongan, TahapLamaran } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Pilih } from '@/komponen/Pilih';
import { HpKandidat } from '../../komponen/HpKandidat';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import {
  labelStatusRekrutmen,
  TINT_STATUS_REKRUTMEN,
  IkonTahapLamaran,
  TANPA_LOWONGAN,
} from './rekrutmen-status';
import { DaftarUndanganKarir, useUndanganKarir } from './karir/undangan';

interface Kandidat {
  id: string;
  nama: string;
  hp_samar: string;
  domisili: string | null;
  catatan: string | null;
  tag: string[];
  sumber_awal: string;
  terakhir_aktif_at: number;
  hapus_setelah: string | null;
  berubah: number;
  jumlah_lamaran: number;
  lamaran_terakhir: {
    posisi: string | null;
    tahap: TahapLamaran;
    tanggal: string;
  } | null;
}

interface KandidatDetail extends Kandidat {
  hp: string;
  email: string | null;
  lamaran: Array<{
    id: string;
    lowongan_id: string | null;
    posisi: string | null;
    jenis_kerja: 'KARYAWAN' | 'PEKERJA_HARIAN' | null;
    lowongan_status: string | null;
    tahap: TahapLamaran;
    sumber: string;
    alasan_tolak?: string | null;
    dibuat: number;
    berubah: number;
  }>;
}

interface Settings {
  rekrutmenRetensiBulan: number;
  rekrutmenTag: string[];
}
interface Meta {
  halaman: number;
  per_halaman: number;
  total: number;
}
const HASIL = [
  '',
  'DITERIMA',
  'DITOLAK',
  'MUNDUR',
  'BARU',
  'DISARING',
  'INTERVIEW',
  'DITAWARI',
];

function formatBulan(tanggal: string | number) {
  const date =
    typeof tanggal === 'number'
      ? new Date(tanggal)
      : new Date(`${tanggal}T00:00:00`);
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function ArsipKandidat({ hanyaArsip = false }: { hanyaArsip?: boolean }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [q, setQ] = useState('');
  const [debounce, setDebounce] = useState('');
  const [filterTerbuka, setFilterTerbuka] = useState(false);
  const [jenis, setJenis] = useState('');
  const [hasil, setHasil] = useState('');
  const [tag, setTag] = useState('');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [semuaKandidat, setSemuaKandidat] = useState<Kandidat[]>([]);
  // The Buffer page links here with the candidate to open.
  const [params] = useSearchParams();
  const [kandidatId, setKandidatId] = useState(params.get('kandidat') ?? '');
  const [lowonganUntuk, setLowonganUntuk] = useState<Kandidat | null>(null);
  const undang = useUndanganKarir();
  const settings = useQueryAman(['hris-settings'], () =>
    klien.get<Settings>('/hris/settings'),
  );
  const daftarLowongan = useQueryAman(['kelola-lowongan-semua'], () =>
    klien.get<Lowongan[]>('/hris/lowongan?tutup=1'),
  );
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounce(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);
  const query = useQueryAman(
    [
      'hris-kandidat-arsip',
      hanyaArsip ? 'arsip' : 'semua',
      debounce,
      jenis,
      hasil,
      tag,
      dari,
      sampai,
      String(halaman),
    ],
    () => {
      const params = new URLSearchParams({ halaman: String(halaman) });
      if (hanyaArsip) params.set('arsip', '1');
      if (debounce) params.set('q', debounce);
      if (jenis) params.set('jenis_kerja', jenis);
      if (hasil) params.set('hasil', hasil);
      if (tag) params.set('tag', tag);
      if (dari) params.set('dari', dari);
      if (sampai) params.set('sampai', sampai);
      return klien.halaman<Kandidat[], Meta>(`/hris/kandidat?${params}`);
    },
  );
  useEffect(() => {
    setHalaman(1);
    setSemuaKandidat([]);
  }, [debounce, jenis, hasil, tag, dari, sampai]);
  useEffect(() => {
    if (!query.data) return;
    setSemuaKandidat((sebelumnya) =>
      halaman === 1
        ? query.data.data
        : [
            ...sebelumnya.filter(
              (lama) => !query.data.data.some((baru) => baru.id === lama.id),
            ),
            ...query.data.data,
          ],
    );
  }, [query.data, halaman]);
  const detail = useQueryAman(
    ['hris-kandidat-detail', kandidatId],
    () => klien.get<KandidatDetail>(`/hris/kandidat/${kandidatId}`),
    { enabled: Boolean(kandidatId) },
  );
  const detailUntukTambah = useQueryAman(
    ['hris-kandidat-detail', lowonganUntuk?.id ?? ''],
    () =>
      klien.get<KandidatDetail>(`/hris/kandidat/${lowonganUntuk?.id ?? ''}`),
    { enabled: Boolean(lowonganUntuk) },
  );
  const [salah, setSalah] = useState('');
  const [pesan, setPesan] = useState('');
  const [catatan, setCatatan] = useState('');
  const [tagTerpilih, setTagTerpilih] = useState<string[]>([]);
  const [edit, setEdit] = useState(false);
  const [hapus, setHapus] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [lowonganId, setLowonganId] = useState('');
  const [lamaranAdaId, setLamaranAdaId] = useState('');
  const [form, setForm] = useState({
    nama: '',
    hp: '',
    email: '',
    domisili: '',
  });
  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: ['hris-kandidat-arsip'] });
    await cache.invalidateQueries({
      queryKey: ['hris-kandidat-detail', kandidatId],
    });
  };
  useEffect(() => {
    if (!detail.data) return;
    setCatatan(detail.data.catatan ?? '');
    setTagTerpilih(detail.data.tag ?? []);
    setForm({
      nama: detail.data.nama,
      hp: detail.data.hp,
      email: detail.data.email ?? '',
      domisili: detail.data.domisili ?? '',
    });
  }, [detail.data]);
  const patchKandidat = async (data: Record<string, unknown>) => {
    if (!detail.data) return;
    setSibuk(true);
    setSalah('');
    setPesan('');
    try {
      await klien.patch(`/hris/kandidat/${detail.data.id}`, {
        ...data,
        berubah: detail.data.berubah,
      });
      setPesan('Data kandidat disimpan.');
      await refresh();
      setEdit(false);
    } catch (error) {
      setSalah(
        error instanceof ApiError
          ? pesanError(error.code, error.message)
          : 'Data kandidat belum tersimpan.',
      );
      if (error instanceof ApiError && error.code === 'conflict') {
        await detail.refetch();
        setSalah(
          'Data berubah di tempat lain. Data terbaru sudah dimuat ulang.',
        );
      }
    } finally {
      setSibuk(false);
    }
  };
  const hapusKandidat = async () => {
    if (!detail.data || !alasan.trim() || konfirmasi !== detail.data.nama)
      return;
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/hris/kandidat/${detail.data.id}`, {
        berubah: detail.data.berubah,
        alasan: alasan.trim(),
      });
      setKandidatId('');
      setHapus(false);
      setPesan('Kandidat dihapus.');
      await refresh();
    } catch (error) {
      setSalah(
        error instanceof ApiError
          ? pesanError(error.code, error.message)
          : 'Kandidat belum bisa dihapus.',
      );
      if (error instanceof ApiError && error.code === 'conflict') {
        await detail.refetch();
        setSalah(
          'Data berubah di tempat lain. Data terbaru sudah dimuat ulang.',
        );
      }
    } finally {
      setSibuk(false);
    }
  };
  const tambahKeLowongan = async (kandidat: Kandidat) => {
    if (!lowonganId) return;
    setSibuk(true);
    setSalah('');
    setLamaranAdaId('');
    try {
      const out = await klien.post<{ id: string }>(
        `/hris/lowongan/${lowonganId}/lamaran`,
        { kandidat_id: kandidat.id, sumber: 'ARSIP', pakai_cv_lama: true },
      );
      await cache.invalidateQueries({ queryKey: ['kelola-lamaran'] });
      await cache.invalidateQueries({ queryKey: ['kelola-lowongan-semua'] });
      setLowonganUntuk(null);
      setKandidatId('');
      navigate(`/kelola/rekrutmen/lamaran/${out.id}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'lamaran_sudah_ada') {
        const id = (error.details as { lamaran_id?: string } | undefined)
          ?.lamaran_id;
        if (id) {
          setLamaranAdaId(id);
          setSalah('Kandidat sudah memiliki lamaran di lowongan ini.');
        } else
          setSalah(
            'Lamaran sudah ada pada lowongan ini. Buka Pipeline Kandidat untuk menemukannya.',
          );
      } else
        setSalah(
          error instanceof ApiError
            ? pesanError(error.code, error.message)
            : 'Kandidat belum bisa ditambahkan.',
        );
    } finally {
      setSibuk(false);
    }
  };
  const data = semuaKandidat;
  const meta = query.data?.meta;
  const jumlahAktif = meta?.total ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Cari nama atau nomor HP"
          aria-label="Cari nama atau nomor HP"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => setFilterTerbuka((v) => !v)}
          aria-expanded={filterTerbuka}
          className="sm:w-auto"
        >
          {filterTerbuka ? 'Tutup filter' : 'Filter'}
        </Button>
      </div>
      {filterTerbuka && (
        <section className="grid gap-3 rounded-xl border border-hairline p-3 sm:grid-cols-2 lg:grid-cols-3">
          <Pilih label="Jenis kerja" nilai={jenis} ubah={setJenis} opsi={[{ kunci: '', label: 'Semua' }, { kunci: 'KARYAWAN', label: 'Karyawan' }, { kunci: 'PEKERJA_HARIAN', label: 'Pekerja Harian' }]} />
          <Pilih label="Hasil terakhir" nilai={hasil} ubah={setHasil} opsi={HASIL.map((item) => ({ kunci: item, label: item ? labelStatusRekrutmen(item) : 'Semua hasil' }))} />
          <Pilih label="Tag" nilai={tag} ubah={setTag} opsi={[{ kunci: '', label: 'Semua tag' }, ...(settings.data?.rekrutmenTag ?? []).map((item) => ({ kunci: item, label: item }))]} />
          <Label>
            Dari
            <Input
              type="date"
              value={dari}
              onChange={(event) => setDari(event.target.value)}
            />
          </Label>
          <Label>
            Sampai
            <Input
              type="date"
              value={sampai}
              onChange={(event) => setSampai(event.target.value)}
            />
          </Label>
        </section>
      )}
      <p className="text-sm text-steel">{jumlahAktif} kandidat</p>
      {pesan && (
        <p role="status" className="text-sm text-moss-dark">
          {pesan}
        </p>
      )}
      {query.isPending ? (
        <p role="status" className="text-sm text-steel">
          Memuat arsip kandidat…
        </p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-coral-dark">
          Arsip belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.
        </p>
      ) : data.length === 0 ? (
        <section className="rounded-xl border border-hairline p-5">
          <h2 className="text-ink text-lg font-bold lg:text-xl">
            Belum ada kandidat yang cocok
          </h2>
          <p className="mt-1 text-sm text-steel">
            Kandidat muncul setelah ada lamaran yang selesai. Coba ubah kata
            kunci atau filter.
          </p>
        </section>
      ) : (
        <ul className="grid gap-3">
          {data.map((item) => (
            <li key={item.id} className="rounded-xl border border-hairline p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  className="min-w-0 text-left"
                  onClick={() => {
                    setKandidatId(item.id);
                    setSalah('');
                  }}
                >
                  <strong className="block text-ink">{item.nama}</strong>
                  <span className="mt-1 block text-sm text-steel">
                    {item.lamaran_terakhir
                      ? `${item.lamaran_terakhir.posisi ?? TANPA_LOWONGAN} · ${formatBulan(item.lamaran_terakhir.tanggal)}`
                      : 'Belum ada riwayat lamaran'}
                  </span>
                </button>
                {item.lamaran_terakhir && (
                  <Badge
                    variant="netral"
                    className={
                      TINT_STATUS_REKRUTMEN[item.lamaran_terakhir.tahap]
                    }
                  >
                    <IkonTahapLamaran tahap={item.lamaran_terakhir.tahap} />
                    {labelStatusRekrutmen(item.lamaran_terakhir.tahap)}
                  </Badge>
                )}
              </div>
              <p className="mt-2 text-sm text-steel">
                <HpKandidat id={item.id} nama={item.nama} samar={item.hp_samar} />
              </p>
              {item.tag.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1">
                  {item.tag.map((tagKandidat) => (
                    <li key={tagKandidat}>
                      <Badge variant="netral">{tagKandidat}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setLowonganUntuk(item);
                    setLowonganId('');
                    setSalah('');
                  }}
                >
                  Tambahkan ke lowongan
                </Button>
                <Button variant="ghost" onClick={() => setKandidatId(item.id)}>
                  Lihat kandidat
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {meta && meta.halaman * meta.per_halaman < meta.total && (
        <Button
          variant="outline"
          onClick={() => setHalaman((v) => v + 1)}
          disabled={query.isFetching}
        >
          Muat lagi
        </Button>
      )}
      <p className="text-xs text-steel">
        Data kandidat dihapus otomatis{' '}
        {settings.data?.rekrutmenRetensiBulan ?? 12} bulan setelah lamaran
        terakhirnya selesai.
      </p>
      <LembarBawah
        pusat
        ukuran="lebar"
        // The follow-up dialogs (add to vacancy, invite, delete) take the screen
        // while open; cancelling one brings the candidate detail back.
        terbuka={
          Boolean(kandidatId) && !lowonganUntuk && !hapus && !undang.aktif
        }
        tutup={() => setKandidatId('')}
        judul={detail.data?.nama ?? 'Detail kandidat'}
        sibuk={sibuk}
      >
        {detail.isPending ? (
          <p role="status">Memuat kandidat…</p>
        ) : detail.isError || !detail.data ? (
          <p role="alert">Detail kandidat belum bisa dimuat.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {salah && (
              <p role="alert" className="text-sm text-coral-dark">
                {salah}
              </p>
            )}
            {pesan && (
              <p role="status" className="text-sm text-moss-dark">
                {pesan}
              </p>
            )}
            <div className="rounded-xl bg-surface p-3 text-sm">
              <p>
                HP:{' '}
                <a className="underline" href={`tel:${detail.data.hp}`}>
                  {detail.data.hp}
                </a>
              </p>
              <p>
                Email:{' '}
                {detail.data.email ? (
                  <a className="underline" href={`mailto:${detail.data.email}`}>
                    {detail.data.email}
                  </a>
                ) : (
                  '—'
                )}
              </p>
              <p>Domisili: {detail.data.domisili || '—'}</p>
              <a
                className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-3`}
                href={`https://wa.me/${detail.data.hp.replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
              >
                Hubungi via WA
              </a>
            </div>
            <section>
              <h3 className="font-semibold">Tag kandidat</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {(settings.data?.rekrutmenTag ?? []).map((item) => (
                  <label
                    key={item}
                    className="flex min-h-10 items-center gap-2 rounded-field border border-hairline px-3 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={tagTerpilih.includes(item)}
                      onChange={(event) =>
                        setTagTerpilih((old) =>
                          event.target.checked
                            ? [...old, item]
                            : old.filter((v) => v !== item),
                        )
                      }
                    />
                    {item}
                  </label>
                ))}
              </div>
              <Button
                className="mt-2"
                variant="outline"
                onClick={() => void patchKandidat({ tag: tagTerpilih })}
                disabled={sibuk}
              >
                Simpan tag
              </Button>
            </section>
            <section>
              <Label>
                Catatan
                <Textarea
                  value={catatan}
                  onChange={(event) => setCatatan(event.target.value)}
                  rows={4}
                />
              </Label>
              <Button
                className="mt-2"
                variant="outline"
                onClick={() => void patchKandidat({ catatan })}
                disabled={sibuk}
              >
                Simpan catatan
              </Button>
            </section>
            {edit && (
              <section className="flex flex-col gap-3">
                <Label>
                  Nama
                  <Input
                    value={form.nama}
                    onChange={(event) =>
                      setForm({ ...form, nama: event.target.value })
                    }
                  />
                </Label>
                <Label>
                  HP
                  <Input
                    value={form.hp}
                    onChange={(event) =>
                      setForm({ ...form, hp: event.target.value })
                    }
                  />
                </Label>
                <Label>
                  Email
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(event) =>
                      setForm({ ...form, email: event.target.value })
                    }
                  />
                </Label>
                <Label>
                  Domisili
                  <Input
                    value={form.domisili}
                    onChange={(event) =>
                      setForm({ ...form, domisili: event.target.value })
                    }
                  />
                </Label>
                <Button
                  onClick={() => void patchKandidat(form)}
                  disabled={sibuk}
                >
                  Simpan data
                </Button>
              </section>
            )}
            <Button variant="outline" onClick={() => setEdit((v) => !v)}>
              {edit ? 'Batal ubah data' : 'Ubah data'}
            </Button>
            <section>
              <h3 className="font-semibold">Semua lamaran</h3>
              {detail.data.lamaran.length ? (
                <ul className="mt-2 flex flex-col gap-2">
                  {detail.data.lamaran.map((lamaran) => (
                    <li key={lamaran.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-hairline p-3 text-left"
                        onClick={() =>
                          navigate(`/kelola/rekrutmen/lamaran/${lamaran.id}`)
                        }
                      >
                        <span>
                          {lamaran.posisi ?? TANPA_LOWONGAN} · {formatBulan(lamaran.dibuat)}
                        </span>
                        <Badge
                          variant="netral"
                          className={TINT_STATUS_REKRUTMEN[lamaran.tahap]}
                        >
                          {labelStatusRekrutmen(lamaran.tahap)}
                        </Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-steel">Belum ada lamaran.</p>
              )}
            </section>
            <Button
              variant="outline"
              onClick={() => {
                setLowonganUntuk(detail.data!);
                setLowonganId('');
              }}
            >
              Tambahkan ke lowongan
            </Button>
            <DaftarUndanganKarir
              kandidatId={detail.data.id}
              judul="Undangan melamar"
              aksi={
                <Button
                  variant="outline"
                  onClick={() => {
                    const dia = detail.data!;
                    undang.mulai({
                      tujuan: 'LAMAR',
                      kandidatId: dia.id,
                      nama: dia.nama,
                      lowongan: (daftarLowongan.data ?? []).filter(
                        (l) => !dia.lamaran.some((x) => x.lowongan_id === l.id),
                      ),
                    });
                  }}
                >
                  Undang melamar
                </Button>
              }
            />
            <Button
              variant="bahaya"
              onClick={() => {
                setHapus(true);
                setAlasan('');
                setKonfirmasi('');
              }}
            >
              Hapus kandidat
            </Button>
          </div>
        )}
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={Boolean(lowonganUntuk)}
        tutup={() => setLowonganUntuk(null)}
        judul="Tambahkan ke lowongan"
        sibuk={sibuk}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-steel">
            Pilih lowongan draf atau yang sedang dibuka.
          </p>
          <Label>
            Lowongan
            <NativeSelect
              value={lowonganId}
              onChange={(event) => setLowonganId(event.target.value)}
            >
              <option value="">Pilih lowongan</option>
              {(daftarLowongan.data ?? [])
                .filter(
                  (l) =>
                    ['DRAF', 'BUKA'].includes(l.status) &&
                    !(detailUntukTambah.data?.lamaran ?? []).some(
                      (x) => x.lowongan_id === l.id,
                    ),
                )
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.posisi}
                  </option>
                ))}
            </NativeSelect>
          </Label>
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          {lamaranAdaId && (
            <Button
              variant="outline"
              onClick={() =>
                navigate(`/kelola/rekrutmen/lamaran/${lamaranAdaId}`)
              }
            >
              Buka lamarannya
            </Button>
          )}
          <Button
            disabled={!lowonganId || sibuk || !lowonganUntuk}
            onClick={() =>
              lowonganUntuk && void tambahKeLowongan(lowonganUntuk)
            }
          >
            Tambahkan kandidat
          </Button>
        </div>
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={hapus}
        tutup={() => setHapus(false)}
        judul="Hapus kandidat?"
        sibuk={sibuk}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-coral-dark">
            CV, lamaran, dan riwayatnya ikut terhapus. Tidak bisa dibatalkan.
          </p>
          <Label>
            Alasan
            <Textarea
              value={alasan}
              onChange={(event) => setAlasan(event.target.value)}
            />
          </Label>
          <Label>
            Ketik nama kandidat: {detail.data?.nama}
            <Input
              value={konfirmasi}
              onChange={(event) => setKonfirmasi(event.target.value)}
            />
          </Label>
          <Button
            variant="bahaya"
            disabled={
              sibuk || !alasan.trim() || konfirmasi !== detail.data?.nama
            }
            onClick={() => void hapusKandidat()}
          >
            Hapus kandidat
          </Button>
        </div>
      </LembarBawah>
      {undang.jendela}
    </div>
  );
}
