import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, DotsThree, DownloadSimple, Warning } from '@phosphor-icons/react';
import { labelAsalKarir, labelKesiapanKarir, labelPengalamanKarir, type AksiLamaran, type LamaranDetail, type TahapLamaran } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { bukaTerlindungi, unduhTerlindungi } from '../../lib/unduh';
import {
  labelSumberLamaran,
  labelStatusRekrutmen,
  TINT_STATUS_REKRUTMEN,
  tindakanBerikutnya,
  LABEL_AKSI_REKRUTMEN,
} from './rekrutmen-status';
import { LencanaSla } from './waktu-rekrutmen';
import { pindahTahapLamaran } from './rekrutmen-aksi';
import { formatHpIndonesia } from './format-hp';
import { PanggilLamaran } from './PanggilLamaran';
import { CatatHasil } from './CatatHasil';
import { TawarkanLamaran, labelSatuan } from './TawarkanLamaran';
import { CatatJawaban } from './CatatJawaban';
import { KelolaJadwal } from './KelolaJadwal';
import { JadikanKaryawan } from './JadikanKaryawan';
import { MasukkanPool } from './MasukkanPool';
import { DaftarUndanganKarir, useUndanganKarir } from './karir/undangan';
import { KisiKetersediaan } from './karir/KisiKetersediaan';

const TAHAP: TahapLamaran[] = [
  'BARU',
  'DISARING',
  'INTERVIEW',
  'DITAWARI',
  'DITERIMA',
];
type Dialog = '' | 'tolak' | 'mundur' | 'pindah' | 'batalkan';

export function DetailLamaran({
  id,
  kembali,
  setelahAksi,
}: {
  id: string;
  kembali?: () => void;
  setelahAksi?: () => void;
}) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const detail = useQueryAman(['lamaran', id], () =>
    klien.get<LamaranDetail>(`/hris/lamaran/${id}`),
  );
  const settings = useQueryAman(['hris-settings'], () =>
    klien.get<{ rekrutmenAlasanTolak?: string[] }>('/hris/settings'),
  );
  const [dialog, setDialog] = useState<Dialog>('');
  const [alasan, setAlasan] = useState('');
  const [catatan, setCatatan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [menu, setMenu] = useState(false);
  const [salah, setSalah] = useState('');
  const [kuota, setKuota] = useState<{ terisi: number; jumlah: number } | null>(
    null,
  );
  const [panggilTerbuka, setPanggilTerbuka] = useState(false);
  const [hasilId, setHasilId] = useState('');
  const [tawarkanTerbuka, setTawarkanTerbuka] = useState(false);
  const [jawabanTerbuka, setJawabanTerbuka] = useState(false);
  const [versiTerbuka, setVersiTerbuka] = useState(false);
  const [konversiTerbuka, setKonversiTerbuka] = useState(false);
  const jadwalRef = useRef<HTMLElement>(null);
  const undang = useUndanganKarir();
  const data = detail.data;
  useEffect(() => {
    if (!data) return;
    const requested = searchParams.get('aksi');
    if (requested === 'TAWARKAN') setTawarkanTerbuka(true);
    if (requested === 'CATAT_JAWABAN') setJawabanTerbuka(true);
    if (requested === 'JADIKAN_KARYAWAN' || requested === 'MASUKKAN_POOL' || requested === 'LANJUTKAN_KONVERSI') setKonversiTerbuka(true);
    const hasil = searchParams.get('hasil');
    if (hasil) setHasilId(hasil);
    if (requested || hasil) {
      const next = new URLSearchParams(searchParams);
      next.delete('aksi');
      next.delete('hasil');
      setSearchParams(next, { replace: true });
    }
  }, [data, searchParams, setSearchParams]);
  const muat = () =>
    queryClient.invalidateQueries({ queryKey: ['lamaran', id] });
  const selesaiAksi = async () => {
    await muat();
    await queryClient.invalidateQueries({ queryKey: ['kelola-lamaran'] });
    setelahAksi?.();
  };
  const kirimTahap = async (
    tahap: TahapLamaran,
    extra: Record<string, unknown> = {},
  ) => {
    if (!data) return;
    setSibuk(true);
    setSalah('');
    try {
      await pindahTahapLamaran(id, tahap, data.berubah, extra);
      setDialog('');
      setKuota(null);
      await selesaiAksi();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'kuota_penuh') {
        const d = error.details as
          | { terisi?: number; jumlah?: number }
          | undefined;
        setKuota({ terisi: d?.terisi ?? 0, jumlah: d?.jumlah ?? 0 });
      } else {
        setSalah(
          error instanceof ApiError
            ? pesanError(error.code, error.message)
            : 'Tahap lamaran belum bisa diperbarui.',
        );
        if (error instanceof ApiError && error.code === 'conflict')
          await muat();
      }
    } finally {
      setSibuk(false);
    }
  };
  const simpanPatch = async (body: Record<string, unknown>) => {
    if (!data) return;
    setSibuk(true);
    try {
      await klien.patch(`/hris/lamaran/${id}`, {
        ...body,
        berubah: data.berubah,
      });
      await selesaiAksi();
    } catch (error) {
      setSalah(
        error instanceof ApiError
          ? pesanError(error.code, error.message)
          : 'Perubahan belum tersimpan.',
      );
      if (error instanceof ApiError && error.code === 'conflict') await muat();
    } finally {
      setSibuk(false);
    }
  };
  const batalkanKeputusan = async (alasanBatal: string) => {
    setSibuk(true);
    try {
      await klien.post(`/hris/lamaran/${id}/batalkan`, {
        alasan: alasanBatal,
        berubah: data?.berubah,
      });
      setDialog('');
      await selesaiAksi();
    } catch (error) {
      setSalah(
        error instanceof ApiError
          ? pesanError(error.code, error.message)
          : 'Keputusan belum bisa dibatalkan.',
      );
      if (error instanceof ApiError && error.code === 'conflict') await muat();
    } finally {
      setSibuk(false);
    }
  };
  if (detail.isPending)
    return (
      <p role="status" className="p-4">
        Memuat lamaran…
      </p>
    );
  if (!data)
    return (
      <p role="alert" className="p-4">
        {detail.isError ? 'Detail lamaran belum bisa dimuat.' : salah}
      </p>
    );
  const kandidat = data.kandidat;
  const aksiLama = tindakanBerikutnya(data.tahap);
  const aksi: AksiLamaran | TahapLamaran = data.aksi ?? aksiLama?.ke ?? null;
  const jadwalHasil = data.wawancara?.find((item) => item.id === hasilId);
  const penawaranMenunggu = data.penawaran?.find((item) => item.jawaban === 'MENUNGGU');
  const penawaranTerbaru = data.penawaran?.[0];
  const selesai = ['DITERIMA', 'DITOLAK', 'MUNDUR'].includes(data.tahap);
  const tahapLebihTinggi = TAHAP.filter(
    (t) => TAHAP.indexOf(t) > TAHAP.indexOf(data.tahap),
  );
  const tanggal = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(data.dibuat));
  const wa = `https://wa.me/${kandidat.hp.replace(/\D/g, '')}`;
  return (
    <article className="flex h-full flex-col gap-5 overflow-y-auto p-4 sm:p-5">
      {kembali && (
        <button
          className="self-start text-sm text-steel lg:hidden"
          onClick={kembali}
        >
          <ArrowLeft size={16} className="mr-1 inline" />
          Rekrutmen
        </button>
      )}
      <KepalaDetail
        data={data}
        tanggal={tanggal}
        wa={wa}
        aksi={aksi}
        aksiLabel={data.aksi ? LABEL_AKSI_REKRUTMEN[data.aksi] : aksiLama?.label}
        selesai={selesai}
        sibuk={sibuk}
        menu={menu}
        setMenu={setMenu}
        tahapLebihTinggi={tahapLebihTinggi}
        setDialog={setDialog}
        kirimTahap={kirimTahap}
        jalankanAksi={() => {
          if (!data.aksi && aksiLama) void kirimTahap(aksiLama.ke);
          if (aksi === 'SARING') void kirimTahap('DISARING');
          if (aksi === 'PANGGIL') setPanggilTerbuka(true);
          if (aksi === 'CATAT_HASIL' && data.wawancara?.[0]) {
            setHasilId(data.wawancara[0].id);
          }
          if (aksi === 'TAWARKAN') setTawarkanTerbuka(true);
          if (aksi === 'CATAT_JAWABAN') setJawabanTerbuka(true);
          if (aksi === 'LIHAT_JADWAL') {
            jadwalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            jadwalRef.current?.focus();
          }
          if (aksi === 'JADIKAN_KARYAWAN' || aksi === 'MASUKKAN_POOL' || aksi === 'LANJUTKAN_KONVERSI') setKonversiTerbuka(true);
        }}
      />
      {data.nomor_sama && <PeringatanNomorSama />}
      {salah && (
        <p role="alert" className="text-sm text-coral-dark">
          {salah}
        </p>
      )}
      {data.konversi && data.konversi.status !== 'BELUM' && <Bagian judul="BERGABUNG">
        <p className="text-sm">{{ SELESAI: 'Sudah bergabung', PERLU_DILANJUTKAN: 'Belum selesai, perlu dilanjutkan' }[data.konversi.status] ?? data.konversi.status}</p>
        {Object.entries(data.konversi.langkah ?? {}).map(([k,v]) => <p key={k} className="text-sm">{v.status === 'ok' ? '✓' : '×'} {v.pesan}</p>)}
        {data.konversi.user_id && <Link className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} to={`/kelola/karyawan/${data.konversi.user_id}`}>Lihat profil karyawan</Link>}
        {data.konversi.onboarding_id && <Link className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} to="/kelola/onboarding">Lihat onboarding</Link>}
        {data.konversi.dw_pekerja_id && <p className="text-sm">Terdaftar di pool DW</p>}
      </Bagian>}
      {konversiTerbuka && <section className="rounded-2xl border border-hairline p-4">{data.jenis_kerja === 'KARYAWAN' ? <JadikanKaryawan id={id} selesai={() => { setKonversiTerbuka(false); void selesaiAksi(); }} /> : <MasukkanPool id={id} selesai={() => { setKonversiTerbuka(false); void selesaiAksi(); }} />}<Button variant="outline" className="mt-3 w-full" onClick={() => setKonversiTerbuka(false)}>Kembali ke lamaran</Button></section>}
      <BagianLamaran data={data} id={id} simpanPatch={simpanPatch} />
      {(data.sumber === 'WEBSITE' ||
        data.formulir ||
        data.nomor_bukti ||
        (data.persetujuan?.length ?? 0) > 0) && <BagianWebsite data={data} />}
      <Bagian judul="UNDANGAN">
        <DaftarUndanganKarir
          lamaranId={id}
          tanpaJudul
          aksi={
            <Button
              variant="outline"
              onClick={() =>
                undang.mulai({
                  tujuan: 'LENGKAPI',
                  kandidatId: data.kandidat_id,
                  nama: data.kandidat.nama,
                  lamaranId: id,
                })
              }
            >
              Minta lengkapi CV & persetujuan
            </Button>
          }
        />
      </Bagian>
      {data.wawancara && data.wawancara.length > 0 && (
        <section ref={jadwalRef} tabIndex={-1} aria-label="Jadwal wawancara" className="flex flex-col gap-3 focus:outline-none">
          <h3 className="text-xs font-semibold tracking-wide text-steel">JADWAL</h3>
          {data.wawancara.map((item) => (
            <article key={item.id} className="rounded-xl border border-hairline p-3 text-sm">
              <p className="font-medium">
                {item.jenis === 'WAWANCARA' ? 'Wawancara' : 'Coba kerja'} ·{' '}
                {new Intl.DateTimeFormat('id-ID', {
                  dateStyle: 'full',
                  timeStyle: 'short',
                  timeZone: 'Asia/Jakarta',
                }).format(item.mulai_at)} WIB
              </p>
              <p className="mt-1">{item.lokasi}</p>
              <p className="mt-1 text-steel">
                {{ TERJADWAL: 'Terjadwal', HADIR: 'Hadir', TIDAK_DATANG: 'Tidak datang', DIBATALKAN: 'Dibatalkan' }[item.status]}
              </p>
              {item.kesimpulan && <p className="mt-1">Kesimpulan: {item.kesimpulan}</p>}
              {item.status === 'TERJADWAL' && (
                <>
                  <Button className="mt-2" variant="outline" onClick={() => setHasilId(item.id)}>Catat hasil</Button>
                  <KelolaJadwal jadwal={item} muatUlang={() => void selesaiAksi()} />
                </>
              )}
            </article>
          ))}
        </section>
      )}
      {penawaranTerbaru && <section aria-label="Penawaran" className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold tracking-wide text-steel">PENAWARAN</h3>
        <RincianPenawaran item={penawaranTerbaru} />
        {data.jenis_kerja === 'KARYAWAN' && <Button variant="outline" onClick={() => void unduhTerlindungi(`/hris/penawaran/${penawaranTerbaru.id}/surat`, `surat-penawaran-${penawaranTerbaru.id}.pdf`)}>Unduh surat</Button>}
        {(data.penawaran?.length ?? 0) > 1 && <>
          <button type="button" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} aria-expanded={versiTerbuka} onClick={() => setVersiTerbuka(!versiTerbuka)}>Versi sebelumnya ({data.penawaran.length - 1})</button>
          {versiTerbuka && data.penawaran?.slice(1).map((item) => <RincianPenawaran key={item.id} item={item} />)}
        </>}
      </section>}
      <BagianKandidat kandidat={kandidat} />
      <BagianLamaranLain data={data} />
      <BagianRiwayat data={data} />
      <DialogLamaran
        data={data}
        dialog={dialog}
        setDialog={setDialog}
        alasan={alasan}
        setAlasan={setAlasan}
        catatan={catatan}
        setCatatan={setCatatan}
        alasanTolak={settings.data?.rekrutmenAlasanTolak ?? []}
        sibuk={sibuk}
        kuota={kuota}
        setKuota={setKuota}
        kirimTahap={kirimTahap}
        batalkanKeputusan={batalkanKeputusan}
      />
      <PanggilLamaran
        id={id}
        nama={data.kandidat.nama}
        posisi={data.posisi}
        jenisKerja={data.jenis_kerja}
        berubah={data.berubah}
        terbuka={panggilTerbuka}
        tutup={() => setPanggilTerbuka(false)}
        tersimpan={() => void selesaiAksi()}
      />
      <TawarkanLamaran id={id} nama={data.kandidat.nama} posisi={data.posisi} jenisKerja={data.jenis_kerja} berubah={data.berubah} penawaran={data.penawaran ?? []} terbuka={tawarkanTerbuka} tutup={() => setTawarkanTerbuka(false)} tersimpan={() => void selesaiAksi()} />
      {(penawaranMenunggu || (jawabanTerbuka && penawaranTerbaru)) && <CatatJawaban nama={data.kandidat.nama} jenisKerja={data.jenis_kerja} penawaran={penawaranMenunggu ?? penawaranTerbaru!} terbuka={jawabanTerbuka} tutup={() => setJawabanTerbuka(false)} tersimpan={() => void selesaiAksi()} onJadikan={() => { setJawabanTerbuka(false); setKonversiTerbuka(true); }} onMintaUbah={() => setTawarkanTerbuka(true)} />}
      {undang.jendela}
      {jadwalHasil && (
        <CatatHasil
          jadwal={jadwalHasil}
          nama={data.kandidat.nama}
          terbuka
          tutup={() => setHasilId('')}
          tersimpan={() => void selesaiAksi()}
          jadwalkanUlang={() => setPanggilTerbuka(true)}
          tolak={(alasanAwal) => {
            setAlasan(alasanAwal);
            setDialog('tolak');
          }}
          tawarkan={() => setTawarkanTerbuka(true)}
        />
      )}
    </article>
  );
}

function RincianPenawaran({ item }: { item: import('@laksamana/api').Penawaran }) {
  const jawaban: Record<string, string> = { MENUNGGU: 'Menunggu', DITERIMA: 'Diterima', DITOLAK: 'Ditolak', DIUBAH: 'Diubah' };
  const mulai = item.tanggal_mulai ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(new Date(`${item.tanggal_mulai}T00:00:00+07:00`)) : '—';
  return <article className="rounded-xl border border-hairline p-3 text-sm"><p className="font-medium">{item.posisi}</p><p className="mt-1">Rp {new Intl.NumberFormat('id-ID').format(item.nominal)} {labelSatuan(item.satuan)}</p><p className="mt-1 text-steel">Mulai {mulai}</p><Badge variant="netral" className="mt-2 bg-surface-yellow text-ink">{jawaban[item.jawaban] ?? item.jawaban}</Badge></article>;
}

function KepalaDetail({
  data,
  tanggal,
  wa,
  aksi,
  aksiLabel,
  selesai,
  sibuk,
  menu,
  setMenu,
  tahapLebihTinggi,
  setDialog,
  kirimTahap,
  jalankanAksi,
}: {
  data: LamaranDetail;
  tanggal: string;
  wa: string;
  aksi?: AksiLamaran | TahapLamaran;
  aksiLabel?: string;
  selesai: boolean;
  sibuk: boolean;
  menu: boolean;
  setMenu: (v: boolean) => void;
  tahapLebihTinggi: TahapLamaran[];
  setDialog: (v: Dialog) => void;
  kirimTahap: (t: TahapLamaran) => void;
  jalankanAksi: () => void;
}) {
  return (
    <header>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-ink text-lg font-bold lg:text-xl">
            {data.kandidat.nama}
          </h2>
          <p className="mt-1 text-sm text-steel">
            {data.posisi} · melamar {tanggal} lewat{' '}
            {labelSumberLamaran(data.sumber)}
          </p>
          {data.sumber === 'WEBSITE' && (
            <Badge variant="info" className="mt-2">
              Website
              {data.asal ? ` · dari ${labelAsalKarir(data.asal)}` : ''}
            </Badge>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge variant="netral" className={TINT_STATUS_REKRUTMEN[data.tahap]}>
            {labelStatusRekrutmen(data.tahap)}
          </Badge>
          <LencanaSla sla={data} />
        </div>
      </div>
      {selesai ? (
        <div className="mt-4 rounded-xl bg-surface p-3 text-sm">
          {data.tahap === 'DITERIMA' && (aksi === 'JADIKAN_KARYAWAN' || aksi === 'MASUKKAN_POOL' || aksi === 'LANJUTKAN_KONVERSI') && (
            <Button disabled={sibuk} className="mb-3 w-full" onClick={jalankanAksi}>{aksiLabel ?? 'Lanjutkan'}</Button>
          )}
          Hasil: <strong>{labelStatusRekrutmen(data.tahap)}</strong>
          {data.tahap === 'DITOLAK' && data.alasan_tolak && (
            <p>
              {data.alasan_tolak}
              {data.alasan_catatan ? ` · ${data.alasan_catatan}` : ''}
            </p>
          )}
          {data.konversi?.status !== 'SELESAI' && (
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => setDialog('batalkan')}
            >
              Batalkan keputusan
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-2">
          <Button asChild className="bg-mint-light text-ink hover:bg-mint">
            <a href={wa} target="_blank" rel="noopener">
              Hubungi via WA
            </a>
          </Button>
          {aksi && (
            <Button disabled={sibuk} onClick={jalankanAksi}>
              {aksiLabel}
            </Button>
          )}
          <Button variant="bahaya" onClick={() => setDialog('tolak')}>
            Tolak lamaran
          </Button>
          <div className="relative">
            <Button variant="ghost" onClick={() => setMenu(!menu)}>
              <DotsThree size={20} />
              Lainnya
            </Button>
            {menu && (
              <div className="absolute z-10 rounded-xl border bg-canvas p-2 shadow-lg">
                {tahapLebihTinggi.map((t) => (
                  <button
                    key={t}
                    className="block min-h-10 w-full px-3 text-left text-sm"
                    onClick={() => {
                      setMenu(false);
                      void kirimTahap(t);
                    }}
                  >
                    {labelStatusRekrutmen(t)}
                  </button>
                ))}
                <button
                  className="block min-h-10 w-full px-3 text-left text-sm"
                  onClick={() => {
                    setMenu(false);
                    setDialog('mundur');
                  }}
                >
                  Kandidat mundur
                </button>
                <button
                  className="block min-h-10 w-full px-3 text-left text-sm"
                  onClick={() => setDialog('pindah')}
                >
                  Pindah tahap
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function BagianLamaran({
  data,
  id,
  simpanPatch,
}: {
  data: LamaranDetail;
  id: string;
  simpanPatch: (body: Record<string, unknown>) => void;
}) {
  const [catatan, setCatatan] = useState(data.catatan ?? '');
  const unggah = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () =>
      void simpanPatch({ cv: reader.result, cv_nama: file.name });
    reader.readAsDataURL(file);
  };
  return (
    <Bagian judul="LAMARAN INI">
      <p className="text-sm">CV</p>
      {data.cv_nama ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => void (data.cv_jenis === 'GAMBAR'
              ? bukaTerlindungi(`/hris/lamaran/${id}/cv`, data.cv_nama!)
              : unduhTerlindungi(`/hris/lamaran/${id}/cv`, data.cv_nama!))}
          >
            <DownloadSimple size={16} />
            {data.cv_jenis === 'GAMBAR' ? 'Buka foto CV' : 'Unduh CV'} · {data.cv_nama}
          </Button>
          <label htmlFor="ganti-cv-lamaran" className="cursor-pointer rounded-field border px-4 py-2 text-sm">
            Ganti CV
            <input
              id="ganti-cv-lamaran"
              aria-label="Ganti CV"
              type="file"
              className="sr-only"
              onChange={(e) => unggah(e.target.files?.[0])}
            />
          </label>
          <Button
            variant="bahaya"
            size="sm"
            className="min-h-9 px-3 py-1"
            onClick={() => void simpanPatch({ hapus_cv: true })}
          >
            Hapus CV
          </Button>
        </div>
      ) : (
        <label htmlFor="tambah-cv-lamaran" className="cursor-pointer text-sm underline">
          Tambah CV
          <input
            id="tambah-cv-lamaran"
            type="file"
            className="sr-only"
            onChange={(e) => unggah(e.target.files?.[0])}
          />
        </label>
      )}
      <label className="mt-3 block text-sm">
        Catatan
        <textarea
          className="mt-1 min-h-20 w-full rounded-xl border bg-canvas p-3"
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          onBlur={() => {
            if (catatan !== (data.catatan ?? '')) void simpanPatch({ catatan });
          }}
        />
      </label>
    </Bagian>
  );
}

function PeringatanNomorSama() {
  return (
    <p
      role="note"
      className="flex items-start gap-2 rounded-xl bg-surface-yellow p-3 text-sm text-ink"
    >
      <Warning aria-hidden size={18} className="mt-0.5 shrink-0" />
      <span>
        Nomor HP sama dengan kandidat lain. Bisa nomor keluarga, bisa pelamar
        yang sama. Cek Buffer Karyawan sebelum memproses, jangan digabung otomatis.
      </span>
    </p>
  );
}

const LABEL_PERSETUJUAN: Record<string, string> = {
  REKRUTMEN: 'Proses rekrutmen',
  SIMPAN: 'Simpan untuk lowongan berikutnya',
};

// What the applicant typed on the public form, plus the consent trail HR may
// need to show later. All of it is read-only.
function BagianWebsite({ data }: { data: LamaranDetail }) {
  const f = data.formulir;
  const jawaban: Array<[string, string | null | undefined]> = [
    ['Pengalaman sebelumnya', f?.pengalaman_lama ? labelPengalamanKarir(f.pengalaman_lama) : null],
    ['Bisa mulai', f?.kesiapan ? labelKesiapanKarir(f.kesiapan) : null],
    ['Ceritakan pengalaman', f?.pengalaman],
    ['Catatan ketersediaan', f?.ketersediaan],
    ['Email', f?.email],
    ['Usulan kontak baru', f?.kontak_baru],
  ];
  return (
    <Bagian judul="DARI WEBSITE">
      {data.nomor_bukti && (
        <p className="text-sm">
          Nomor bukti pelamar: <strong>{data.nomor_bukti}</strong>
        </p>
      )}
      <dl className="grid gap-2 text-sm">
        {jawaban.map(([label, nilai]) =>
          nilai?.trim() ? (
            <div key={label} className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-3">
              <dt className="text-steel">{label}</dt>
              <dd className="whitespace-pre-wrap break-words text-ink">{nilai}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {data.jenis_kerja === 'PEKERJA_HARIAN' && f?.ketersediaan_slot && (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-medium text-ink">Ketersediaan per hari</h4>
          <KisiKetersediaan slot={f.ketersediaan_slot} />
        </div>
      )}
      {!f && data.sumber === 'WEBSITE' && (
        <p className="text-sm text-steel">Belum ada jawaban formulir.</p>
      )}
      {(data.persetujuan?.length ?? 0) > 0 && (
        <div>
          <h4 className="text-sm font-medium text-ink">Persetujuan</h4>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {data.persetujuan!.map((p) => (
              <li key={`${p.jenis}-${p.waktu}`} className="text-ink">
                {LABEL_PERSETUJUAN[p.jenis] ?? p.jenis}:{' '}
                {p.setuju ? 'setuju' : 'tidak setuju'}
                <span className="text-steel">
                  {' '}
                  (teks versi {p.versi},{' '}
                  {new Intl.DateTimeFormat('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'Asia/Jakarta',
                  }).format(p.waktu)}{' '}
                  WIB)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Bagian>
  );
}

function BagianKandidat({ kandidat }: { kandidat: LamaranDetail['kandidat'] }) {
  return (
    <Bagian judul="KANDIDAT">
      <dl className="grid gap-2 text-sm">
        <BarisKandidat label="HP" nilai={formatHpIndonesia(kandidat.hp)} />
        <BarisKandidat label="Email" nilai={kandidat.email} />
        <BarisKandidat label="Domisili" nilai={kandidat.domisili} />
        {kandidat.tag.length > 0 && (
          <div className="grid grid-cols-[6rem_1fr] gap-3">
            <dt className="text-steel">Tag</dt>
            <dd className="flex flex-wrap gap-2">
              {kandidat.tag.map((tag) => (
                <span className="rounded-md bg-surface px-3 py-1" key={tag}>
                  {tag}
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </Bagian>
  );
}

function BarisKandidat({ label, nilai }: { label: string; nilai?: string | null }) {
  if (!nilai?.trim()) return null;
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-3">
      <dt className="text-steel">{label}</dt>
      <dd className="break-words text-ink">{nilai}</dd>
    </div>
  );
}

function BagianLamaranLain({ data }: { data: LamaranDetail }) {
  return (
    <Bagian judul="LAMARAN LAIN">
      {data.lamaran_lain.map((lamaran) => (
        <Link
          key={lamaran.id}
          to={`/kelola/rekrutmen/lamaran/${lamaran.id}`}
          className="flex justify-between py-2 text-sm"
        >
          <span>{lamaran.posisi}</span>
          <Badge
            variant="netral"
            className={TINT_STATUS_REKRUTMEN[lamaran.tahap]}
          >
            {labelStatusRekrutmen(lamaran.tahap)}
          </Badge>
        </Link>
      ))}
    </Bagian>
  );
}

function BagianRiwayat({ data }: { data: LamaranDetail }) {
  return (
    <Bagian judul="RIWAYAT">
      {data.riwayat.map((item, index) => {
        const waktu = new Intl.DateTimeFormat('id-ID', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(item.waktu));
        const awal = item.dari === '' && item.ke === 'BARU';
        return (
          <div
            key={`${item.waktu}-${index}`}
            className="border-l-2 border-hairline py-2 pl-3 text-sm"
          >
            <strong>
              {awal
                ? 'Lamaran dicatat'
                : `Tahap ke ${labelStatusRekrutmen(item.ke)}`}
            </strong>
            <p className="text-steel">
              oleh {item.oleh} · {waktu}
            </p>
            {item.alasan && <p>{item.alasan}</p>}
            {item.catatan && <p>{item.catatan}</p>}
          </div>
        );
      })}
    </Bagian>
  );
}

function DialogLamaran({
  data,
  dialog,
  setDialog,
  alasan,
  setAlasan,
  catatan,
  setCatatan,
  alasanTolak,
  sibuk,
  kuota,
  setKuota,
  kirimTahap,
  batalkanKeputusan,
}: {
  data: LamaranDetail;
  dialog: Dialog;
  setDialog: (v: Dialog) => void;
  alasan: string;
  setAlasan: (v: string) => void;
  catatan: string;
  setCatatan: (v: string) => void;
  alasanTolak: string[];
  sibuk: boolean;
  kuota: { terisi: number; jumlah: number } | null;
  setKuota: (v: { terisi: number; jumlah: number } | null) => void;
  kirimTahap: (t: TahapLamaran, extra?: Record<string, unknown>) => void;
  batalkanKeputusan: (alasan: string) => void;
}) {
  const judul = kuota
    ? 'Kuota lowongan penuh'
    : dialog === 'tolak'
      ? `Tolak lamaran ${data.kandidat.nama} untuk ${data.posisi}?`
      : dialog === 'mundur'
        ? `Catat ${data.kandidat.nama} mundur?`
        : 'Pindah tahap';
  return (
    <LembarBawah
      pusat
      ukuran="ringkas"
      terbuka={!!dialog || !!kuota}
      tutup={() => {
        setDialog('');
        setKuota(null);
      }}
      judul={judul}
      sibuk={sibuk}
    >
      {kuota ? (
        <DialogKuota
          data={data}
          kuota={kuota}
          sibuk={sibuk}
          batal={() => setKuota(null)}
          terima={() => void kirimTahap('DITERIMA', { lewat_kuota: true })}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {dialog === 'tolak' && (
            <DialogTolak
              nama={data.kandidat.nama}
              alasan={alasan}
              setAlasan={setAlasan}
              catatan={catatan}
              setCatatan={setCatatan}
              opsi={alasanTolak}
            />
          )}
          {dialog === 'mundur' && (
            <DialogMundur catatan={catatan} setCatatan={setCatatan} />
          )}
          {dialog === 'pindah' && (
            <DialogPindah alasan={alasan} setAlasan={setAlasan} />
          )}
          {dialog === 'batalkan' && (
            <DialogBatalkan alasan={alasan} setAlasan={setAlasan} />
          )}
          <Button
            variant="bahaya"
            disabled={
              sibuk ||
              (dialog === 'tolak' &&
                (!alasan || (alasan === 'Lainnya' && !catatan.trim()))) ||
              (dialog === 'batalkan' && !alasan.trim())
            }
            onClick={() => {
              if (dialog === 'batalkan') {
                void batalkanKeputusan(alasan);
                return;
              }
              void kirimTahap(
                dialog === 'tolak'
                  ? 'DITOLAK'
                  : dialog === 'mundur'
                    ? 'MUNDUR'
                    : (alasan as TahapLamaran),
                dialog === 'tolak' ? { alasan, catatan } : { catatan },
              );
            }}
          >
            {dialog === 'tolak'
              ? 'Tolak lamaran'
              : dialog === 'mundur'
                ? 'Catat mundur'
                : dialog === 'batalkan'
                  ? 'Batalkan keputusan'
                  : 'Pindah tahap'}
          </Button>
          <Button variant="outline" onClick={() => setDialog('')}>
            Batal
          </Button>
        </div>
      )}
    </LembarBawah>
  );
}

function DialogTolak({
  nama,
  alasan,
  setAlasan,
  catatan,
  setCatatan,
  opsi,
}: {
  nama: string;
  alasan: string;
  setAlasan: (v: string) => void;
  catatan: string;
  setCatatan: (v: string) => void;
  opsi: string[];
}) {
  return (
    <>
      <p>{nama} tetap ada di Buffer Karyawan.</p>
      <NativeSelect
        aria-label="Alasan"
        value={alasan}
        onChange={(e) => setAlasan(e.target.value)}
      >
        <option value="">Pilih alasan</option>
        {opsi.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </NativeSelect>
      <textarea
        className="min-h-20 rounded-xl border bg-canvas p-3"
        placeholder="Catatan (wajib untuk Lainnya)"
        value={catatan}
        onChange={(e) => setCatatan(e.target.value)}
      />
      {alasan === 'Lainnya' && !catatan.trim() && (
        <p className="text-sm text-coral-dark">
          Catatan wajib untuk alasan Lainnya.
        </p>
      )}
    </>
  );
}

function DialogMundur({
  catatan,
  setCatatan,
}: {
  catatan: string;
  setCatatan: (v: string) => void;
}) {
  return (
    <textarea
      className="min-h-20 rounded-xl border bg-canvas p-3"
      placeholder="Catatan singkat (opsional)"
      value={catatan}
      onChange={(e) => setCatatan(e.target.value)}
    />
  );
}

function DialogBatalkan({
  alasan,
  setAlasan,
}: {
  alasan: string;
  setAlasan: (v: string) => void;
}) {
  return (
    <input
      className="min-h-11 rounded-xl border bg-canvas px-3"
      placeholder="Alasan wajib"
      value={alasan}
      onChange={(e) => setAlasan(e.target.value)}
    />
  );
}

function DialogPindah({
  alasan,
  setAlasan,
}: {
  alasan: string;
  setAlasan: (v: string) => void;
}) {
  const tahap = TAHAP.filter((item) => item !== 'BARU');
  return (
    <NativeSelect
      aria-label="Tahap tujuan"
      value={alasan}
      onChange={(e) => setAlasan(e.target.value)}
    >
      {tahap.map((item) => (
        <option key={item} value={item}>
          {labelStatusRekrutmen(item)}
        </option>
      ))}
    </NativeSelect>
  );
}

function DialogKuota({
  data,
  kuota,
  sibuk,
  batal,
  terima,
}: {
  data: LamaranDetail;
  kuota: { terisi: number; jumlah: number };
  sibuk: boolean;
  batal: () => void;
  terima: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p>
        {data.posisi} sudah terisi {kuota.terisi} dari {kuota.jumlah}. Tetap
        terima {data.kandidat.nama}?
      </p>
      <Button disabled={sibuk} onClick={terima}>
        Tetap terima
      </Button>
      <Button variant="outline" onClick={batal}>
        Batal
      </Button>
    </div>
  );
}

function Bagian({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section className={`${cardVariants()} flex flex-col gap-2`}>
      <h3 className="text-xs font-semibold tracking-wider text-steel">
        {judul}
      </h3>
      {children}
    </section>
  );
}
