import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Lowongan, PindaiCv, SumberLamaran } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { varianCocok } from './cocok-cv';
import { base64, SUMBER } from './TambahLamaran';

const MAKS_BAIT = 10 * 1024 * 1024;
const KOLOM = 'w-full min-w-0 min-h-11 rounded-lg border border-hairline bg-canvas px-3';

function Cocok({ hasil }: { hasil: NonNullable<PindaiCv['cocok']> }) {
  return (
    <section aria-label="Kecocokan dengan kriteria" className="flex flex-col gap-2">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
        Cocok dengan kriteria lowongan
        <Badge variant={varianCocok(hasil.persen)}>{hasil.persen}%</Badge>
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {hasil.ditemukan.map((k) => (
          <li key={`ada-${k}`}>
            <Badge variant="sukses">Ada: {k}</Badge>
          </li>
        ))}
        {hasil.belum.map((k) => (
          <li key={`belum-${k}`}>
            <Badge variant="netral">Belum terlihat: {k}</Badge>
          </li>
        ))}
      </ul>
      <p className="text-xs text-steel">
        Ini hanya mencocokkan kata dari kriteria lowongan dengan isi CV. Bukan penilaian orangnya, dan tidak
        memindahkan tahap apa pun.
      </p>
    </section>
  );
}

/** Reads a CV on the server (nothing stored), shows what it found, and files it as an application once HR confirms. */
export function ScanCv() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const lowongan = useQueryAman(['kelola-lowongan-semua'], () => klien.get<Lowongan[]>('/hris/lowongan?tutup=1'));
  const [lowonganId, setLowonganId] = useState('');
  const [berkas, setBerkas] = useState<File | null>(null);
  const [hasil, setHasil] = useState<PindaiCv | null>(null);
  const [nama, setNama] = useState('');
  const [hp, setHp] = useState('');
  const [email, setEmail] = useState('');
  const [domisili, setDomisili] = useState('');
  const [sumber, setSumber] = useState<SumberLamaran>('LAINNYA');
  const [membaca, setMembaca] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [salah, setSalah] = useState('');
  const [sudahAda, setSudahAda] = useState('');

  const pilihan = (lowongan.data ?? []).filter((l) => l.status !== 'TUTUP');

  const ulang = () => {
    setHasil(null);
    setSalah('');
    setSudahAda('');
  };

  const baca = async () => {
    if (!berkas || !lowonganId) return;
    if (berkas.size > MAKS_BAIT) {
      setSalah('Ukuran CV maksimal 10 MB.');
      return;
    }
    setMembaca(true);
    ulang();
    try {
      const data = await klien.post<PindaiCv>('/hris/rekrutmen/scan-cv', {
        cv: await base64(berkas),
        cv_nama: berkas.name,
        lowongan_id: lowonganId,
      });
      setHasil(data);
      setNama(data.kontak.nama ?? '');
      setHp(data.kontak.hp ?? '');
      setEmail(data.kontak.email ?? '');
      setDomisili(data.kontak.domisili ?? '');
    } catch (error) {
      setSalah(
        error instanceof ApiError
          ? pesanError(error.code, error.message)
          : error instanceof Error
            ? error.message
            : 'CV belum bisa dibaca.',
      );
    } finally {
      setMembaca(false);
    }
  };

  const simpan = async () => {
    if (!berkas || !lowonganId) return;
    setMenyimpan(true);
    setSalah('');
    setSudahAda('');
    try {
      const data = await klien.post<{ id: string }>(`/hris/lowongan/${lowonganId}/lamaran`, {
        nama,
        hp,
        email,
        domisili,
        sumber,
        cv: await base64(berkas),
        cv_nama: berkas.name,
      });
      await cache.invalidateQueries({ queryKey: ['kelola-lamaran'] });
      await cache.invalidateQueries({ queryKey: ['kelola-lowongan'] });
      await cache.invalidateQueries({ queryKey: ['kelola-lowongan-semua'] });
      navigate(`/kelola/rekrutmen/lamaran/${data.id}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'hp_sudah_ada') {
        const detail = error.details as { kandidat?: { nama?: string } } | undefined;
        setSudahAda(
          `Nomor ini sudah ada di arsip${detail?.kandidat?.nama ? ` atas nama ${detail.kandidat.nama}` : ''}. Tambahkan lewat Tambah lamaran supaya riwayatnya tersambung.`,
        );
      } else if (error instanceof ApiError && error.code === 'lamaran_sudah_ada') {
        setSalah('Orang ini sudah tercatat di lowongan ini.');
      } else {
        setSalah(
          error instanceof ApiError
            ? pesanError(error.code, error.message)
            : error instanceof Error
              ? error.message
              : 'Lamaran belum bisa disimpan.',
        );
      }
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <section className={`${cardVariants()} flex flex-col gap-3 p-4 lg:p-5`}>
        <CardTitle>Unggah CV</CardTitle>
        <label className="grid gap-1 text-sm">
          Untuk lowongan
          <NativeSelect
            value={lowonganId}
            onChange={(e) => {
              setLowonganId(e.target.value);
              ulang();
            }}
          >
            <option value="">Pilih lowongan</option>
            {pilihan.map((l) => (
              <option key={l.id} value={l.id}>
                {l.posisi}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          Berkas CV (PDF, DOCX atau TXT, maksimal 10 MB)
          <input
            type="file"
            accept=".pdf,.docx,.txt,application/pdf"
            className={KOLOM}
            onChange={(e) => {
              setBerkas(e.target.files?.[0] ?? null);
              ulang();
            }}
          />
        </label>
        <Button onClick={() => void baca()} disabled={!berkas || !lowonganId} memproses={membaca}>
          Baca CV
        </Button>
        <p className="text-xs text-steel">
          CV dibaca di server HRIS ini saja, tidak dikirim ke layanan luar. Berkas baru disimpan setelah Anda menekan
          Simpan sebagai lamaran.
        </p>
        {salah && !hasil && (
          <p role="alert" className="text-sm text-coral-dark">
            {salah}
          </p>
        )}
      </section>

      <section className={`${cardVariants()} flex flex-col gap-4 p-4 lg:p-5`} aria-live="polite">
        {!hasil ? (
          <p className="text-sm text-steel">
            Pilih lowongan dan unggah CV. Hasil bacaan muncul di sini untuk Anda periksa sebelum disimpan.
          </p>
        ) : (
          <>
            <CardTitle>Periksa hasil bacaan</CardTitle>
            {!hasil.teks_terbaca && (
              <p role="status" className="rounded-lg bg-yellow-light p-3 text-sm text-ink">
                {hasil.catatan} Anda tetap bisa menyimpannya, isi datanya sendiri.
              </p>
            )}
            {hasil.teks_terbaca && (
              <p className="text-xs text-steel">
                Isian di bawah hanya tebakan dari isi CV. Periksa dan betulkan bila perlu.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                Nama
                <input value={nama} onChange={(e) => setNama(e.target.value)} className={KOLOM} />
              </label>
              <label className="grid gap-1 text-sm">
                Nomor HP
                <input value={hp} onChange={(e) => setHp(e.target.value)} inputMode="tel" className={KOLOM} />
              </label>
              <label className="grid gap-1 text-sm">
                Email
                <input value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" className={KOLOM} />
              </label>
              <label className="grid gap-1 text-sm">
                Domisili
                <input value={domisili} onChange={(e) => setDomisili(e.target.value)} className={KOLOM} />
              </label>
              <label className="grid gap-1 text-sm sm:col-span-2">
                Datang dari mana?
                <NativeSelect value={sumber} onChange={(e) => setSumber(e.target.value as SumberLamaran)}>
                  {SUMBER.map((s) => (
                    <option key={s.nilai} value={s.nilai}>
                      {s.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            {hasil.cocok ? (
              <Cocok hasil={hasil.cocok} />
            ) : (
              hasil.teks_terbaca && (
                <p className="text-xs text-steel">Lowongan ini belum punya kriteria, jadi belum ada angka kecocokan.</p>
              )
            )}
            {sudahAda && (
              <p role="alert" className="text-sm text-coral-dark">
                {sudahAda}{' '}
                <Link className="underline" to="/kelola/rekrutmen/lamaran?tambah=1">
                  Buka Tambah lamaran
                </Link>
              </p>
            )}
            {salah && (
              <p role="alert" className="text-sm text-coral-dark">
                {salah}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => void simpan()}
                disabled={nama.trim().length < 2 || hp.trim() === ''}
                memproses={menyimpan}
              >
                Simpan sebagai lamaran
              </Button>
              <Button variant="outline" onClick={ulang}>
                Batal
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
