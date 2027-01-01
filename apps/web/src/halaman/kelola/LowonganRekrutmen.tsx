import { InputUang } from '@/komponen/ui/isian-uang';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  ArrowRight,
  Briefcase,
  Check,
  SquaresFour,
  Table,
} from '@phosphor-icons/react';
import { duplikatLowonganKarir, type Lowongan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import { Textarea } from '@/komponen/ui/textarea';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import {
  cekUsiaMin,
  FormIsianPublik,
  ISIAN_PUBLIK_KOSONG,
  isianPublikBerbeda,
  isianPublikDari,
  isianPublikKePayload,
  PilihTampil,
  type IsianPublik,
} from './karir/isian-publik';
import { FormIsianSaring, isianSaringBerbeda, isianSaringDari, isianSaringKePayload } from './isian-saring';
import { KartuLowongan, lamaranAktif } from './KartuLowongan';
import { CatatanBelumDiisi } from './kelengkapan-lowongan';
import { TabelLowongan } from './TabelLowongan';
import { TautanLowongan } from './karir/TautanLowongan';

interface DivisiPilihan {
  id: string;
  nama: string;
}

const KUNCI_TAMPILAN = 'hris.lowongan.tampilan';

/** Table or cards, remembered on this device. A phone is too narrow for the table. */
function useTampilan() {
  const [lebar, setLebar] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const layar = window.matchMedia('(min-width: 1024px)');
    const ubah = () => setLebar(layar.matches);
    layar.addEventListener('change', ubah);
    return () => layar.removeEventListener('change', ubah);
  }, []);
  const [pilihan, setPilihan] = useState<'tabel' | 'grid'>(() => {
    try {
      return localStorage.getItem(KUNCI_TAMPILAN) === 'grid' ? 'grid' : 'tabel';
    } catch {
      return 'tabel';
    }
  });
  const pilih = (v: 'tabel' | 'grid') => {
    setPilihan(v);
    try {
      localStorage.setItem(KUNCI_TAMPILAN, v);
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
  };
  return { lebar, tampilan: lebar ? pilihan : 'grid', pilih };
}

/** HR only. A CV that clearly fails one of these is set apart by Analisa CV. */
function IsianSyaratWajib({ nilai, ubah }: { nilai: string; ubah: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <Label>
        Syarat wajib
        <Textarea
          value={nilai}
          onChange={(e) => ubah(e.target.value)}
          rows={3}
          maxLength={2000}
          aria-describedby="bantuan-syarat-wajib"
          placeholder={'Lulusan IT\nPengalaman minimal 1 tahun'}
        />
      </Label>
      <p id="bantuan-syarat-wajib" className="text-xs text-steel">
        Satu syarat per baris. Pelamar yang CV-nya jelas tidak memenuhi akan dipisahkan di Daftar Calon Karyawan untuk diarsipkan. Tidak tampil di
        website, jadi tulis juga di Kualifikasi supaya pelamar tahu.
      </p>
    </div>
  );
}

/** HR only. What the bot compares a CV with. */
function IsianKemampuan({ nilai, ubah }: { nilai: string; ubah: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <Label>
        Kemampuan yang dicari
        <Textarea
          value={nilai}
          onChange={(e) => ubah(e.target.value)}
          rows={3}
          maxLength={2000}
          aria-describedby="bantuan-kemampuan"
          placeholder={'Pernah melayani tamu restoran\nBisa memakai mesin kasir'}
        />
      </Label>
      <p id="bantuan-kemampuan" className="text-xs text-steel">
        Satu kemampuan per baris. Dipakai bot untuk menilai CV, tidak tampil di website.
      </p>
    </div>
  );
}

export function LowonganRekrutmen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const daftar = useQueryAman(['kelola-lowongan-semua'], () =>
    klien.get<Lowongan[]>('/hris/lowongan?tutup=1'),
  );
  const divisi = useQueryAman(['permintaan-divisi'], () =>
    klien.get<DivisiPilihan[]>('/hris/permintaan/divisi'),
  );
  const { lebar, tampilan, pilih } = useTampilan();
  const [bagikan, setBagikan] = useState<Lowongan | null>(null);
  const [buat, setBuat] = useState(false);
  const [konfirmasiTutup, setKonfirmasiTutup] = useState<Lowongan | null>(null);
  const [fokus, setFokus] = useState<Lowongan | null>(null);
  const [posisi, setPosisi] = useState('');
  const [divisiId, setDivisiId] = useState('');
  const [jenisKerja, setJenisKerja] = useState<'KARYAWAN' | 'PEKERJA_HARIAN'>(
    'KARYAWAN',
  );
  const [jenis, setJenis] = useState<'TAMBAHAN' | 'PENGGANTI'>('TAMBAHAN');
  const [jumlah, setJumlah] = useState('1');
  const [biaya, setBiaya] = useState('');
  const [alasan, setAlasan] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [kriteria, setKriteria] = useState('');
  const [syaratWajib, setSyaratWajib] = useState('');
  const [saring, setSaring] = useState(() => isianSaringDari({}));
  const [tutupTgl, setTutupTgl] = useState('');
  const [salah, setSalah] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tolakSisa, setTolakSisa] = useState(false);
  // Public career-site copy, shared by the draft form and the published-edit dialog.
  const [publik, setPublik] = useState<IsianPublik>(ISIAN_PUBLIK_KOSONG);
  const [ubahPublik, setUbahPublik] = useState<Lowongan | null>(null);
  const [terbitDialog, setTerbitDialog] = useState(false);
  const [duplikasi, setDuplikasi] = useState(false);

  const reset = () => {
    setPosisi('');
    setDivisiId('');
    setJenisKerja('KARYAWAN');
    setJenis('TAMBAHAN');
    setJumlah('1');
    setBiaya('');
    setAlasan('');
    setDeskripsi('');
    setKriteria('');
    setTutupTgl('');
    setSalah('');
  };

  useEffect(() => {
    if (searchParams.get('buka') === '1') {
      setPosisi('');
      setDivisiId('');
      setJenisKerja('KARYAWAN');
      setJenis('TAMBAHAN');
      setJumlah('1');
      setBiaya('');
      setAlasan('');
      setDeskripsi('');
      setKriteria('');
      setTutupTgl('');
      setSalah('');
      setBuat(true);
      const next = new URLSearchParams(searchParams);
      next.delete('buka');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const buka = (l: Lowongan) => {
    setFokus(l);
    setPosisi(l.posisi);
    setJumlah(String(l.jumlah ?? 1));
    setBiaya(l.biaya_per_orang == null ? '' : String(l.biaya_per_orang));
    setDeskripsi(l.deskripsi ?? '');
    setKriteria(l.kriteria ?? '');
    setSyaratWajib(l.syarat_wajib ?? '');
    setSaring(isianSaringDari(l));
    setTutupTgl(l.tutup_tgl ?? '');
    setPublik(isianPublikDari(l));
    setSalah('');
  };
  const duplikat = async (sumber: Lowongan) => {
    setDuplikasi(true);
    setSalah('');
    try {
      const hasil = await duplikatLowonganKarir(klien, sumber.id);
      buka(hasil);
      setPesan(`Draf “${hasil.posisi}” berhasil dibuat. Lengkapi sebelum diterbitkan.`);
      await daftar.refetch();
      requestAnimationFrame(() => document.getElementById(`lowongan-${hasil.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    } catch (error) {
      setSalah(error instanceof ApiError ? pesanError(error.code, error.message) : 'Lowongan belum bisa diduplikat.');
    } finally {
      setDuplikasi(false);
    }
  };

  const bukaUbahPublik = (l: Lowongan) => {
    setSyaratWajib(l.syarat_wajib ?? '');
    setSaring(isianSaringDari(l));
    setDeskripsi(l.deskripsi ?? '');
    setKriteria(l.kriteria ?? '');
    setTutupTgl(l.tutup_tgl ?? '');
    setPublik(isianPublikDari(l));
    setSalah('');
    setUbahPublik(l);
  };

  // Draft form vs. its snapshot, for the discard guard.
  const kotorDraf =
    fokus !== null &&
    (posisi !== fokus.posisi ||
      jumlah !== String(fokus.jumlah ?? 1) ||
      biaya !== (fokus.biaya_per_orang == null ? '' : String(fokus.biaya_per_orang)) ||
      deskripsi !== (fokus.deskripsi ?? '') ||
      kriteria !== (fokus.kriteria ?? '') ||
      syaratWajib !== (fokus.syarat_wajib ?? '') ||
      isianSaringBerbeda(saring, isianSaringDari(fokus)) ||
      tutupTgl !== (fokus.tutup_tgl ?? '') ||
      isianPublikBerbeda(publik, isianPublikDari(fokus)));
  const kotorPublik =
    ubahPublik !== null &&
    (deskripsi !== (ubahPublik.deskripsi ?? '') ||
      kriteria !== (ubahPublik.kriteria ?? '') ||
      syaratWajib !== (ubahPublik.syarat_wajib ?? '') ||
      isianSaringBerbeda(saring, isianSaringDari(ubahPublik)) ||
      tutupTgl !== (ubahPublik.tutup_tgl ?? '') ||
      isianPublikBerbeda(publik, isianPublikDari(ubahPublik)));
  const cegahDraf = useTanyaBuang(
    fokus !== null && !terbitDialog,
    kotorDraf,
    sibuk,
    () => setFokus(null),
  );
  const cegahPublik = useTanyaBuang(ubahPublik !== null, kotorPublik, sibuk, () =>
    setUbahPublik(null),
  );

  const simpanBaru = async () => {
    const n = Number(jumlah);
    if (
      !divisiId ||
      posisi.trim() === '' ||
      alasan.trim() === '' ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > 100
    ) {
      setSalah('Isi posisi, divisi, jumlah 1–100, dan alasan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const out = await klien.post<{ lowongan: Lowongan | null }>(
        '/hris/lowongan',
        {
          divisi: divisiId,
          posisi: posisi.trim(),
          jumlah: n,
          jenis_kerja: jenisKerja,
          jenis,
          alasan: alasan.trim(),
          biaya_per_orang: biaya === '' ? null : Number(biaya),
          kualifikasi: kriteria.trim() || null,
        },
      );
      setPesan(
        out.lowongan
          ? 'Permintaan disetujui. Draf lowongan siap dilengkapi.'
          : 'Permintaan dikirim ke penyetuju. Draf dibuat setelah disetujui.',
      );
      setBuat(false);
      reset();
      void daftar.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Permintaan belum tersimpan. Coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const simpanDraf = async () => {
    if (!fokus) return;
    const n = Number(jumlah);
    if (posisi.trim() === '' || !Number.isInteger(n) || n < 1 || n > 100) {
      setSalah('Isi posisi dan jumlah antara 1–100.');
      return;
    }
    const galatUsia = cekUsiaMin(publik.usia_min);
    if (galatUsia) {
      setSalah(galatUsia);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const out = await klien.patch<Lowongan>(`/hris/lowongan/${fokus.id}`, {
        posisi: posisi.trim(),
        jumlah: n,
        biaya_per_orang: biaya === '' ? null : Number(biaya),
        deskripsi: deskripsi.trim() || null,
        kriteria: kriteria.trim() || null,
        syarat_wajib: syaratWajib.trim() || null,
        saring: isianSaringKePayload(saring),
        tutup_tgl: tutupTgl || null,
        ...isianPublikKePayload(publik),
        berubah: fokus.berubah,
      });
      setPesan(
        'Draf lowongan disimpan. Belum bisa menerima pelamar sampai diterbitkan.',
      );
      setFokus(out);
      void daftar.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Draf belum tersimpan. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const simpanPublik = async () => {
    if (!ubahPublik) return;
    const galatUsia = cekUsiaMin(publik.usia_min);
    if (galatUsia) {
      setSalah(galatUsia);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.patch<Lowongan>(`/hris/lowongan/${ubahPublik.id}`, {
        ...isianPublikKePayload(publik),
        tampil: publik.tampil,
        kriteria: kriteria.trim() || null,
        syarat_wajib: syaratWajib.trim() || null,
        saring: isianSaringKePayload(saring),
        deskripsi: deskripsi.trim() || null,
        tutup_tgl: tutupTgl || null,
        berubah: ubahPublik.berubah,
      });
      setPesan('Lowongan disimpan. Website langsung memakai teks terbaru.');
      setUbahPublik(null);
      void daftar.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Lowongan belum tersimpan. Muat ulang lalu coba lagi.',
      );
      if (e instanceof ApiError && e.code === 'conflict') void daftar.refetch();
    } finally {
      setSibuk(false);
    }
  };

  const tutupLowongan = async (l: Lowongan) => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/lowongan/${l.id}/tutup`, {
        berubah: l.berubah,
        ...(tolakSisa ? { tolak_sisa: true } : {}),
      });
      setPesan('Lowongan ditutup.');
      setKonfirmasiTutup(null);
      void daftar.refetch();
      setTolakSisa(false);
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Lowongan belum bisa ditutup. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const terbit = async () => {
    if (!fokus) return;
    const n = Number(jumlah);
    if (posisi.trim() === '' || !Number.isInteger(n) || n < 1 || n > 100) {
      setSalah('Isi posisi dan jumlah antara 1–100 sebelum menerbitkan.');
      setTerbitDialog(false);
      return;
    }
    const galatUsia = cekUsiaMin(publik.usia_min);
    if (galatUsia) {
      setSalah(galatUsia);
      setTerbitDialog(false);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const latest = await klien.patch<Lowongan>(`/hris/lowongan/${fokus.id}`, {
        posisi: posisi.trim(),
        jumlah: n,
        biaya_per_orang: biaya === '' ? null : Number(biaya),
        deskripsi: deskripsi.trim() || null,
        kriteria: kriteria.trim() || null,
        syarat_wajib: syaratWajib.trim() || null,
        saring: isianSaringKePayload(saring),
        tutup_tgl: tutupTgl || null,
        ...isianPublikKePayload(publik),
        berubah: fokus.berubah,
      });
      await klien.post(`/hris/lowongan/${fokus.id}/terbit`, {
        berubah: latest.berubah,
        tampil: publik.tampil,
      });
      setPesan(
        publik.tampil === 'LINK'
          ? 'Lowongan diterbitkan. Salin link-nya dari kartu lowongan.'
          : 'Lowongan diterbitkan dan tampil di website karir.',
      );
      setTerbitDialog(false);
      setFokus(null);
      void daftar.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Lowongan belum diterbitkan. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Lowongan</CardTitle>
          <p className="mt-1 text-sm text-steel">
            Draf hanya terlihat HR. Terbitkan saat posisi dan deskripsi sudah
            siap.
          </p>
        </div>
        {lebar && (
          <div role="group" aria-label="Tampilan lowongan" className={kelasRel}>
            <button type="button" aria-pressed={tampilan === 'tabel'} className={kelasSegmen(tampilan === 'tabel')} onClick={() => pilih('tabel')}>
              <Table aria-hidden size={16} />
              Tabel
            </button>
            <button type="button" aria-pressed={tampilan === 'grid'} className={kelasSegmen(tampilan === 'grid')} onClick={() => pilih('grid')}>
              <SquaresFour aria-hidden size={16} />
              Grid
            </button>
          </div>
        )}
      </div>
      {pesan && (
        <p role="status" className="text-sm font-medium text-moss-dark">
          {pesan}
        </p>
      )}
      {daftar.isPending ? (
        <p role="status" className="text-sm text-steel">
          Memuat lowongan…
        </p>
      ) : daftar.isError ? (
        <p role="alert" className="text-sm text-coral-dark">
          Daftar lowongan belum bisa dimuat.
        </p>
      ) : (daftar.data ?? []).length === 0 ? (
        <section className={cardVariants()}>
          <Briefcase aria-hidden size={22} className="text-steel" />
          <h2 className="mt-2 text-ink text-lg font-bold lg:text-xl">Belum ada lowongan</h2>
          <p className="mt-1 text-sm text-steel">
            Lowongan yang disetujui akan muncul sebagai draf di sini.
          </p>
        </section>
      ) : tampilan === 'tabel' ? (
        <TabelLowongan
          lowongan={daftar.data ?? []}
          disorot={fokus?.id}
          sibuk={duplikasi}
          lengkapi={buka}
          ubah={bukaUbahPublik}
          duplikat={(l) => void duplikat(l)}
          tutup={setKonfirmasiTutup}
          bagikan={setBagikan}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {(daftar.data ?? []).map((l) => (
            <KartuLowongan
              key={l.id}
              lowongan={l}
              disorot={fokus?.id === l.id}
              sibuk={duplikasi}
              lengkapi={() => buka(l)}
              ubah={() => bukaUbahPublik(l)}
              duplikat={() => void duplikat(l)}
              tutup={() => setKonfirmasiTutup(l)}
            />
          ))}
        </ul>
      )}

      <LembarBawah
        pusat
        ukuran="lebar"
        terbuka={buat}
        tutup={() => setBuat(false)}
        judul="Buka lowongan"
        sibuk={sibuk}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-steel">
            Tanpa menunggu permintaan kepala divisi. Permintaan tetap mengikuti
            aturan persetujuan HR.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label>
              Posisi
              <Input
                value={posisi}
                onChange={(e) => setPosisi(e.target.value)}
              />
            </Label>
            <Label>
              Divisi
              <NativeSelect
                value={divisiId}
                onChange={(e) => setDivisiId(e.target.value)}
                disabled={divisi.isPending}
              >
                <option value="">Pilih divisi</option>
                {(divisi.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nama}
                  </option>
                ))}
              </NativeSelect>
            </Label>
          </div>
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
                if (value === 'TAMBAHAN' || value === 'PENGGANTI')
                  setJenis(value);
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Label>
              Jumlah orang
              <Input
                type="number"
                min={1}
                max={100}
                value={jumlah}
                onChange={(e) => setJumlah(e.target.value)}
              />
            </Label>
            <Label>
              Perkiraan biaya per orang{' '}
              {jenisKerja === 'PEKERJA_HARIAN' ? 'per shift' : 'per bulan'}
              <InputUang
                value={biaya}
                onValueChange={(n) => setBiaya(n === null ? '' : String(n))}
                placeholder="Boleh dikosongkan"
              />
            </Label>
          </div>
          <Label>
            Alasan
            <Textarea
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              rows={3}
            />
          </Label>
          <p className="rounded-xl bg-sky-light p-3 text-sm text-ink">
            Permintaan tenaga tetap dibuat untuk catatan dan persetujuan. Jika
            ada penyetuju, draf menunggu keputusan mereka. Belum bisa menerima
            pelamar sampai diterbitkan. Biaya tidak tampil di lowongan publik.
          </p>
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          <div className="flex justify-end">
            <Button onClick={() => void simpanBaru()} disabled={sibuk}>
              <Check aria-hidden />
              Buka lowongan
            </Button>
          </div>
        </div>
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="lebar"
        // The Terbitkan dialog takes the screen while open; Kembali brings the draft back.
        terbuka={fokus !== null && !terbitDialog}
        tutup={cegahDraf.mintaTutup}
        judul="Lengkapi lowongan"
        sibuk={sibuk}
      >
        {fokus && (
          <div className="flex flex-col gap-4">
            {!fokus.kumpulan && <CatatanBelumDiisi isian={{ ...publik, kriteria }} />}
            <div className="grid gap-3 sm:grid-cols-2">
              <Label>
                Posisi
                <Input
                  value={posisi}
                  onChange={(e) => setPosisi(e.target.value)}
                />
              </Label>
              <Label>
                Jumlah orang
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={jumlah}
                  onChange={(e) => setJumlah(e.target.value)}
                />
              </Label>
            </div>
            <Label>
              Deskripsi lowongan
              <Textarea
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                rows={4}
                placeholder="Jelaskan pekerjaan dan jadwalnya"
              />
            </Label>
            <IsianKemampuan nilai={kriteria} ubah={setKriteria} />
            <IsianSyaratWajib nilai={syaratWajib} ubah={setSyaratWajib} />
            <FormIsianSaring nilai={saring} ubah={setSaring} lowongan={fokus} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Label>
                Perkiraan biaya per orang{' '}
                {fokus.jenis_kerja === 'PEKERJA_HARIAN'
                  ? 'per shift'
                  : 'per bulan'}
                <InputUang
                  value={biaya}
                  onValueChange={(n) => setBiaya(n === null ? '' : String(n))}
                />
              </Label>
              <Label>
                Tutup lowongan pada
                <Input
                  type="date"
                  value={tutupTgl}
                  onChange={(e) => setTutupTgl(e.target.value)}
                />
              </Label>
            </div>
            <section
              aria-labelledby="judul-isian-publik"
              className="flex flex-col gap-3 rounded-xl border border-hairline p-3"
            >
              <h3 id="judul-isian-publik" className="font-semibold text-ink">
                Isian untuk website karir
              </h3>
              <FormIsianPublik nilai={publik} ubah={setPublik} />
            </section>
            <p className="rounded-xl bg-sky-light p-3 text-sm text-ink">
              Belum bisa menerima pelamar sampai diterbitkan. Biaya tidak tampil
              di lowongan publik.
            </p>
            {salah && (
              <p role="alert" className="text-sm text-coral-dark">
                {salah}
              </p>
            )}
            {cegahDraf.tanya && (
              <KonfirmasiBuang lanjut={cegahDraf.lanjut} buang={cegahDraf.buang} />
            )}
            <Button
              variant="outline"
              onClick={() => void simpanDraf()}
              disabled={sibuk}
              className="w-full"
            >
              <Check aria-hidden />
              Simpan draf
            </Button>
            <Button
              onClick={() => {
                const n = Number(jumlah);
                if (
                  posisi.trim() === '' ||
                  !Number.isInteger(n) ||
                  n < 1 ||
                  n > 100
                ) {
                  setSalah('Isi posisi dan jumlah antara 1–100 sebelum menerbitkan.');
                  return;
                }
                const galatUsia = cekUsiaMin(publik.usia_min);
                if (galatUsia) {
                  setSalah(galatUsia);
                  return;
                }
                setSalah('');
                setTerbitDialog(true);
              }}
              disabled={sibuk}
              className="w-full"
            >
              <ArrowRight aria-hidden />
              Terbitkan lowongan
            </Button>
          </div>
        )}
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={fokus !== null && terbitDialog}
        tutup={() => setTerbitDialog(false)}
        judul="Terbitkan lowongan"
        sibuk={sibuk}
      >
        <div className="flex flex-col gap-4">
          <PilihTampil
            nilai={publik.tampil}
            ubah={(tampil) => setPublik({ ...publik, tampil })}
            nonaktif={sibuk}
          />
          {publik.tentang_peran.trim() === '' &&
            publik.tanggung_jawab.trim() === '' &&
            publik.kualifikasi_publik.trim() === '' && (
              <p className="rounded-xl bg-surface-yellow p-3 text-sm text-ink">
                Tentang peran, tugas, dan kualifikasi masih kosong. Halaman
                lowongan akan tampil tanpa isi itu. Teks bisa diisi nanti, juga
                setelah terbit.
              </p>
            )}
          <p className="text-sm text-steel">
            Setelah terbit, pelamar bisa mengisi formulir di website. Posisi,
            divisi, dan teks publik bisa diubah lagi; biaya dan jumlah orang
            tidak tampil.
          </p>
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={() => void terbit()} disabled={sibuk}>
              {sibuk ? 'Menerbitkan…' : 'Terbitkan sekarang'}
            </Button>
            <Button
              variant="outline"
              onClick={() => setTerbitDialog(false)}
              disabled={sibuk}
            >
              Kembali ke draf
            </Button>
          </div>
        </div>
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="lebar"
        terbuka={ubahPublik !== null}
        tutup={cegahPublik.mintaTutup}
        judul={`Ubah lowongan: ${ubahPublik?.posisi ?? ''}`}
        sibuk={sibuk}
      >
        {ubahPublik && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-steel">
              Lowongan sudah terbit. Posisi, jumlah, dan biaya tidak bisa
              diubah di sini.
            </p>
            {!ubahPublik.kumpulan && <CatatanBelumDiisi isian={{ ...publik, kriteria }} />}
            <PilihTampil
              nilai={publik.tampil}
              ubah={(tampil) => setPublik({ ...publik, tampil })}
              nonaktif={sibuk}
            />
            <Label>
              Deskripsi lowongan
              <Textarea
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                rows={3}
              />
            </Label>
            <FormIsianPublik nilai={publik} ubah={setPublik} />
            <IsianKemampuan nilai={kriteria} ubah={setKriteria} />
            <IsianSyaratWajib nilai={syaratWajib} ubah={setSyaratWajib} />
            <FormIsianSaring nilai={saring} ubah={setSaring} lowongan={ubahPublik} />
            <Label>
              Tutup lowongan pada
              <Input
                type="date"
                value={tutupTgl}
                onChange={(e) => setTutupTgl(e.target.value)}
              />
            </Label>
            {salah && (
              <p role="alert" className="text-sm text-coral-dark">
                {salah}
              </p>
            )}
            {cegahPublik.tanya && (
              <KonfirmasiBuang
                lanjut={cegahPublik.lanjut}
                buang={cegahPublik.buang}
              />
            )}
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button onClick={() => void simpanPublik()} disabled={sibuk}>
                {sibuk ? 'Menyimpan…' : 'Simpan perubahan'}
              </Button>
              <Button
                variant="outline"
                onClick={cegahPublik.mintaTutup}
                disabled={sibuk}
              >
                Batal
              </Button>
            </div>
          </div>
        )}
      </LembarBawah>
      <LembarBawah pusat ukuran="ringkas" terbuka={bagikan !== null} tutup={() => setBagikan(null)} judul={`Bagikan link: ${bagikan?.posisi ?? ''}`}>
        {bagikan && <TautanLowongan lowongan={bagikan} />}
      </LembarBawah>
      {konfirmasiTutup && (
        <LembarBawah
          pusat
          ukuran="ringkas"
          terbuka
          tutup={() => setKonfirmasiTutup(null)}
          judul="Tutup lowongan?"
          sibuk={sibuk}
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-steel">
              Pelamar baru tidak lagi dicatat pada lowongan ini.
            </p>
            {(() => {
              const aktif = lamaranAktif(konfirmasiTutup);
              return aktif > 0 ? (
                <label className="flex items-start gap-3 rounded-xl bg-surface p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={tolakSisa}
                    onChange={(event) => setTolakSisa(event.target.checked)}
                  />
                  <span>
                    Tolak semua {aktif} lamaran yang masih berjalan dengan
                    alasan Kuota sudah penuh
                  </span>
                </label>
              ) : null;
            })()}
            {salah && (
              <p role="alert" className="text-sm text-coral-dark">
                {salah}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setKonfirmasiTutup(null);
                  setTolakSisa(false);
                }}
              >
                Batal
              </Button>
              <Button
                variant="bahaya"
                disabled={sibuk}
                onClick={() => void tutupLowongan(konfirmasiTutup)}
              >
                Tutup lowongan
              </Button>
            </div>
          </div>
        </LembarBawah>
      )}
    </div>
  );
}
