import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSearchParams } from 'react-router';
import {
  ArrowRight,
  Briefcase,
  Check,
  PencilSimpleLine,
} from '@phosphor-icons/react';
import type { Lowongan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { Textarea } from '@/komponen/ui/textarea';
import { Badge } from '@/komponen/ui/badge';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import {
  IkonStatusRekrutmen,
  labelStatusRekrutmen,
  TINT_STATUS_REKRUTMEN,
} from './rekrutmen-status';

interface DivisiPilihan {
  id: string;
  nama: string;
}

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

export function LowonganRekrutmen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const daftar = useQueryAman(['kelola-lowongan-semua'], () =>
    klien.get<Lowongan[]>('/hris/lowongan?tutup=1'),
  );
  const divisi = useQueryAman(['permintaan-divisi'], () =>
    klien.get<DivisiPilihan[]>('/hris/permintaan/divisi'),
  );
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
  const [tutupTgl, setTutupTgl] = useState('');
  const [salah, setSalah] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tolakSisa, setTolakSisa] = useState(false);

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
    setTutupTgl(l.tutup_tgl ?? '');
    setSalah('');
  };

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
    setSibuk(true);
    setSalah('');
    try {
      const out = await klien.patch<Lowongan>(`/hris/lowongan/${fokus.id}`, {
        posisi: posisi.trim(),
        jumlah: n,
        biaya_per_orang: biaya === '' ? null : Number(biaya),
        deskripsi: deskripsi.trim() || null,
        kriteria: kriteria.trim() || null,
        tutup_tgl: tutupTgl || null,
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
        tutup_tgl: tutupTgl || null,
        berubah: fokus.berubah,
      });
      await klien.post(`/hris/lowongan/${fokus.id}/terbit`, {
        berubah: latest.berubah,
      });
      setPesan('Lowongan diterbitkan. Lamaran bisa dicatat di tab Lamaran.');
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
          <h2 className="mt-2 font-semibold text-ink">Belum ada lowongan</h2>
          <p className="mt-1 text-sm text-steel">
            Lowongan yang disetujui akan muncul sebagai draf di sini.
          </p>
        </section>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {(daftar.data ?? []).map((l) => (
            <li key={l.id} className={`${cardVariants()} flex flex-col gap-3`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-ink">{l.posisi}</h2>
                  <p className="text-sm text-steel">
                    {l.divisi_nama || l.divisi || 'Divisi belum diisi'} ·{' '}
                    {l.jenis_kerja === 'PEKERJA_HARIAN'
                      ? 'Pekerja Harian'
                      : 'Karyawan'}{' '}
                    · {l.jumlah ?? 1} orang
                  </p>
                </div>
                <Badge
                  variant="netral"
                  className={
                    TINT_STATUS_REKRUTMEN[l.status] ?? 'bg-steel-light text-ink'
                  }
                >
                  <IkonStatusRekrutmen status={l.status} />
                  {labelStatusRekrutmen(l.status)}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-3 text-sm">
                <div>
                  <p className="text-xs text-steel">Biaya per orang</p>
                  <p className="font-medium">
                    <Rupiah nilai={l.biaya_per_orang} />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-steel">Diterima</p>
                  <p className="font-medium">
                    Diterima {l.diterima ?? 0} dari {l.jumlah ?? 0}
                  </p>
                </div>
              </div>
              <Link
                className="text-sm font-medium text-brand-blue underline"
                to={`/kelola/rekrutmen/lamaran?lowongan=${encodeURIComponent(l.id)}`}
              >
                {(l.hitung?.BARU ?? 0) +
                  (l.hitung?.DISARING ?? 0) +
                  (l.hitung?.INTERVIEW ?? 0) +
                  (l.hitung?.DITAWARI ?? 0)}{' '}
                lamaran aktif · Lihat di tab Lamaran
              </Link>
              {l.status === 'DRAF' && (
                <Button
                  variant="outline"
                  onClick={() => buka(l)}
                  className="w-full"
                >
                  <PencilSimpleLine aria-hidden size={17} />
                  Lengkapi draf
                </Button>
              )}
              {l.status === 'BUKA' && (
                <>
                  <p className="text-sm text-steel">
                    Diterbitkan{l.terbit_oleh ? ` oleh ${l.terbit_oleh}` : ''}.
                    Lamaran bisa dicatat di tab Lamaran.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => setKonfirmasiTutup(l)}
                    className="w-full"
                  >
                    Tutup lowongan
                  </Button>
                </>
              )}
              {l.status === 'TUTUP' && (
                <p className="text-sm text-steel">
                  Lowongan ini tidak menerima pelamar baru.
                </p>
              )}
            </li>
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
              <Input
                type="number"
                min={0}
                value={biaya}
                onChange={(e) => setBiaya(e.target.value)}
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
        terbuka={fokus !== null}
        tutup={() => setFokus(null)}
        judul="Lengkapi lowongan"
        sibuk={sibuk}
      >
        {fokus && (
          <div className="flex flex-col gap-4">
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
            <Label>
              Kemampuan yang dicari
              <Textarea
                value={kriteria}
                onChange={(e) => setKriteria(e.target.value)}
                rows={3}
              />
            </Label>
            <div className="grid gap-3 sm:grid-cols-2">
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
            <p className="rounded-xl bg-sky-light p-3 text-sm text-ink">
              Belum bisa menerima pelamar sampai diterbitkan. Biaya tidak tampil
              di lowongan publik.
            </p>
            {salah && (
              <p role="alert" className="text-sm text-coral-dark">
                {salah}
              </p>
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
              onClick={() => void terbit()}
              disabled={sibuk}
              className="w-full"
            >
              <ArrowRight aria-hidden />
              Terbitkan lowongan
            </Button>
          </div>
        )}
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
              const aktif =
                (konfirmasiTutup.hitung?.BARU ?? 0) +
                (konfirmasiTutup.hitung?.DISARING ?? 0) +
                (konfirmasiTutup.hitung?.INTERVIEW ?? 0) +
                (konfirmasiTutup.hitung?.DITAWARI ?? 0);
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
