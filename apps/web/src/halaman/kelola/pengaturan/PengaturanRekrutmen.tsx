import { useEffect, useRef, useState } from 'react';
import {
  Check,
  UserPlus,
  UsersThree,
  X,
  Clock,
  Tag as TagIcon,
  Plus,
  ArrowUp,
  ArrowDown,
  ChatText,
  FileText,
  ClipboardText,
  Archive,
  Globe,
} from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { PilihPengguna } from '../../../komponen/PilihPengguna';
import { ApiError, klien, pesanError } from '../../../lib/api';
import type { LevelPermintaan, PenggunaResponse } from '@laksamana/api';
import { LEVEL_REKRUTMEN } from '../level-rekrutmen';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { KartuPertanyaan } from './KartuPertanyaan';
import { EditorDaftarButir } from './EditorDaftarButir';
import { GrupWebsiteKarir, type DataKarir } from './PengaturanKarir';

interface PengaturanRekrutmenData extends DataKarir {
  rekrutmenPenyetuju: string[];
  rekrutmenRetensiBulan: number;
  rekrutmenAlasanTolak: string[];
  rekrutmenTag: string[];
  rekrutmenTemplatePesan?: Record<string, string>;
  rekrutmenKriteriaNilai?: Record<string, string[]>;
  rekrutmenLokasiWawancara?: string;
  rekrutmenBatasHari?: Record<TahapBatas, number>;
  rekrutmenTargetHari?: number;
  rekrutmenTargetLevel?: Record<LevelPermintaan, number>;
  rekrutmenSuratPenawaran?: SuratPenawaranSetting;
}

const TARGET_LEVEL_BAWAAN: Record<LevelPermintaan, number> = Object.fromEntries(
  LEVEL_REKRUTMEN.map((l) => [l.kode, l.targetAwal]),
) as Record<LevelPermintaan, number>;

const TAHAP_BATAS = ['BARU', 'DISARING', 'INTERVIEW', 'DITAWARI'] as const;
type TahapBatas = (typeof TAHAP_BATAS)[number];
const BATAS_BAWAAN: Record<TahapBatas, number> = {
  BARU: 1,
  DISARING: 2,
  INTERVIEW: 4,
  DITAWARI: 3,
};
const LABEL_BATAS: Record<TahapBatas, string> = {
  BARU: 'Baru masuk',
  DISARING: 'Disaring',
  INTERVIEW: 'Wawancara',
  DITAWARI: 'Ditawari',
};

interface SuratPenawaranSetting {
  perusahaan: string;
  alamat: string;
  kota: string;
  kode_surat: string;
  lampiran: string;
  perihal: string;
  pembuka: string;
  ketentuan: Array<{ teks: string; sub: string[] }>;
  judul_sop: string;
  sop: Array<{ teks: string; sub: string[] }>;
  training_bulan: number;
  kontrak_bulan: number;
  waktu_kerja: string;
  waktu_libur: string;
  waktu_libur_kontrak: string;
  komponen_training: string[];
  komponen_kontrak: Array<{ nama: string; teks?: string | null }>;
}

export const PLACEHOLDER_PESAN = [
  '{nama}',
  '{posisi}',
  '{hari}',
  '{tanggal}',
  '{jam}',
  '{lokasi}',
  '{yang_dibawa}',
  '{jenis}',
  '{gaji}',
  '{tanggal_mulai}',
  '{catatan}',
];

export const CONTOH_PLACEHOLDER: Record<string, string> = {
  '{nama}': 'Rina Safitri',
  '{posisi}': 'Barista',
  '{hari}': 'Senin',
  '{tanggal}': '24 November 2026',
  '{jam}': '10.00 WIB',
  '{lokasi}': 'Kedai Pusat (Jl. Sudirman No. 12)',
  '{yang_dibawa}': 'CV cetak dan portofolio',
  '{jenis}': 'Karyawan',
  '{gaji}': 'Rp3.500.000',
  '{tanggal_mulai}': '1 Desember 2026',
  '{catatan}': 'Harap hadir 10 menit sebelum jadwal dimulai.',
};

export function isiContohPesan(teks: string): string {
  if (!teks) return '';
  let hasil = teks;
  for (const [kunci, contoh] of Object.entries(CONTOH_PLACEHOLDER)) {
    hasil = hasil.replaceAll(kunci, contoh);
  }
  return hasil;
}

const DAFTAR_BAGIAN = [
  {
    id: 'alur-lowongan',
    label: 'Alur lowongan',
    Ikon: UsersThree,
    deskripsi: 'Persetujuan pembukaan lowongan dan lokasi wawancara',
  },
  {
    id: 'pesan-kandidat',
    label: 'Pesan ke kandidat',
    Ikon: ChatText,
    deskripsi: 'Templat pesan WhatsApp otomatis dan surat penawaran',
  },
  {
    id: 'penilaian-keputusan',
    label: 'Penilaian & keputusan',
    Ikon: ClipboardText,
    deskripsi: 'Kriteria wawancara dan daftar alasan penolakan',
  },
  {
    id: 'data-kandidat',
    label: 'Data kandidat',
    Ikon: Archive,
    deskripsi: 'Masa retensi berkas pelamar dan pengelolaan label',
  },
  {
    id: 'website-karir',
    label: 'Website karir',
    Ikon: Globe,
    deskripsi: 'Teks persetujuan pelamar, kontak HR, dan link Instagram',
  },
] as const;

export function PengaturanRekrutmen() {
  const today = useToday();
  const query = useQueryAman(['hris-settings'], () =>
    klien.get<PengaturanRekrutmenData>('/hris/settings'),
  );
  const daftarPengguna = useQueryAman(['pengguna'], () =>
    klien.get<PenggunaResponse>('/hris/pengguna'),
  );

  const [pilihan, setPilihan] = useState('');
  const [salah, setSalah] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [alasanBaru, setAlasanBaru] = useState('');
  const [tagBaru, setTagBaru] = useState('');
  const [retensiInput, setRetensiInput] = useState('12');
  const [bagianAktif, setBagianAktif] = useState<string>('alur-lowongan');

  const penyetuju = query.data?.rekrutmenPenyetuju ?? [];
  const retensi = query.data?.rekrutmenRetensiBulan ?? 12;
  const alasanTolak = query.data?.rekrutmenAlasanTolak ?? [
    'Tidak sesuai kebutuhan',
    'Kuota sudah penuh',
    'Lainnya',
  ];
  const tags = query.data?.rekrutmenTag ?? [];

  useEffect(() => setRetensiInput(String(retensi)), [retensi]);
  const bolehUbah = today.data?.bolehKelola === true;

  // Scroll spy to highlight current active section in jump list
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const pengamat = new IntersectionObserver(
      (entri) => {
        for (const e of entri) {
          if (e.isIntersecting) {
            setBagianAktif(e.target.id);
            break;
          }
        }
      },
      { rootMargin: '-70px 0px -60% 0px', threshold: 0.1 },
    );

    DAFTAR_BAGIAN.forEach((b) => {
      const el = document.getElementById(b.id);
      if (el) pengamat.observe(el);
    });

    return () => pengamat.disconnect();
  }, [query.data]);

  const simpan = async (daftar: string[]) => {
    setSibuk(true);
    setSalah('');
    setPesan('');
    try {
      await klien.put('/hris/settings', {
        data: { rekrutmenPenyetuju: daftar },
      });
      setPesan(
        'Aturan penyetuju disimpan. Permintaan yang sedang berjalan tidak berubah.',
      );
      void query.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Pengaturan belum tersimpan.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const tambah = () => {
    if (!pilihan || penyetuju.includes(pilihan)) return;
    void simpan([...penyetuju, pilihan]);
    setPilihan('');
  };

  const hapus = (id: string) =>
    void simpan(penyetuju.filter((uid) => uid !== id));

  const simpanNilai = async (data: Record<string, unknown>) => {
    setSibuk(true);
    setSalah('');
    setPesan('');
    try {
      await klien.put('/hris/settings', { data });
      setPesan('Pengaturan rekrutmen disimpan.');
      await query.refetch();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Pengaturan belum tersimpan.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const simpanList = (
    kunci: 'rekrutmenAlasanTolak' | 'rekrutmenTag',
    daftar: string[],
  ) => void simpanNilai({ [kunci]: daftar });

  const lompatKe = (id: string) => {
    setBagianAktif(id);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="flex w-full flex-col gap-6">
      {/* Mobile / Tablet Horizontal Section Jump Bar */}
      <nav
        aria-label="Lompat ke bagian"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 xl:hidden"
      >
        {DAFTAR_BAGIAN.map((bag) => {
          const Ikon = bag.Ikon;
          const aktif = bagianAktif === bag.id;
          return (
            <button
              key={bag.id}
              type="button"
              onClick={() => lompatKe(bag.id)}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-2 rounded-field px-4 text-xs font-medium transition-colors',
                aktif
                  ? 'bg-gold-soft font-semibold text-gold-deep'
                  : 'border border-hairline bg-canvas text-slate hover:bg-surface',
              )}
            >
              <Ikon size={16} weight={aktif ? 'bold' : 'regular'} aria-hidden />
              <span>{bag.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main 2-column layout on wide screens: Content + Sticky Section Index */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_260px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-8">
          {query.isPending ? (
            <p role="status" className="text-sm text-steel">
              Memuat pengaturan…
            </p>
          ) : query.isError ? (
            <p role="alert" className="text-sm text-coral-dark">
              Pengaturan rekrutmen belum bisa dimuat.
            </p>
          ) : (
            <>
              {/* Group 1: Alur Lowongan */}
              <section
                id="alur-lowongan"
                aria-labelledby="judul-alur-lowongan"
                className="flex scroll-mt-20 flex-col gap-4"
              >
                <div className="border-b border-hairline-soft pb-2">
                  <div className="flex items-center gap-2 text-ink">
                    <UsersThree size={20} weight="bold" aria-hidden />
                    <h2
                      id="judul-alur-lowongan"
                      className="text-ink text-lg font-bold lg:text-xl"
                    >
                      Alur lowongan
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-steel">
                    Persetujuan pembukaan lowongan dan lokasi wawancara bawaan.
                  </p>
                </div>

                <KartuPertanyaan
                  tata="tumpuk"
                  tint="bg-lilac-light"
                  ikon={<UsersThree size={20} weight="bold" />}
                  judul="Siapa yang menyetujui lowongan baru?"
                  jawab={
                    penyetuju.length === 0
                      ? 'Cukup HR. Setelah HR memeriksa, draf lowongan langsung dibuat.'
                      : 'HR memeriksa lebih dulu, lalu salah satu orang yang dipilih dapat menyetujui.'
                  }
                  isi={
                    <div className="flex flex-col gap-3">
                      <p className="text-sm text-steel">
                        Berlaku juga untuk lowongan yang dibuka HR sendiri.
                      </p>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-56 flex-1 max-w-md">
                          <PilihPengguna
                            label="Tambah penyetuju"
                            nilai={pilihan}
                            ubah={setPilihan}
                          />
                        </div>
                        <Button
                          variant="outline"
                          onClick={tambah}
                          disabled={!bolehUbah || !pilihan || sibuk}
                        >
                          <UserPlus aria-hidden size={17} />
                          Tambah orang
                        </Button>
                      </div>
                      {penyetuju.length > 0 ? (
                        <ul className="flex flex-wrap gap-2">
                          {penyetuju.map((uid) => {
                            const nama =
                              daftarPengguna.data?.pengguna.find(
                                (p) => p.id === uid,
                              )?.nama ?? 'Pengguna tidak tersedia';
                            return (
                              <li
                                key={uid}
                                className="flex min-h-11 items-center gap-2 rounded-field border border-hairline-soft bg-surface px-3 text-sm text-ink"
                              >
                                <span>{nama}</span>
                                <button
                                  type="button"
                                  aria-label={`Hapus penyetuju ${nama}`}
                                  onClick={() => hapus(uid)}
                                  disabled={!bolehUbah || sibuk}
                                  className="grid size-11 place-items-center rounded-full hover:bg-hairline-soft disabled:opacity-50"
                                >
                                  <X aria-hidden size={16} />
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="rounded-xl bg-surface p-3 text-sm text-steel">
                          Belum ada orang yang ditunjuk. Keputusan HR menjadi
                          keputusan akhir.
                        </p>
                      )}
                    </div>
                  }
                  efek="Perubahan berlaku untuk permintaan baru. Permintaan yang sedang berjalan mengikuti tahapnya saat ini."
                  bisaUbah={bolehUbah}
                  alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah penyetuju."
                  ekstra={
                    salah ? (
                      <p role="alert" className="mt-2 text-sm text-coral-dark">
                        {salah}
                      </p>
                    ) : pesan ? (
                      <p
                        role="status"
                        className="mt-2 flex items-center gap-2 text-sm text-moss-dark"
                      >
                        <Check aria-hidden size={16} />
                        {pesan}
                      </p>
                    ) : null
                  }
                />

                {!bolehUbah && today.isSuccess && (
                  <p className={`${cardVariants()} text-sm text-steel`}>
                    Daftar penyetuju hanya dapat diubah Admin Modul HRIS.
                  </p>
                )}

                <KartuPertanyaan
                  tata="tumpuk"
                  tint="bg-yellow-light"
                  ikon={<Clock size={20} weight="bold" />}
                  judul="Lokasi wawancara bawaan"
                  jawab={query.data?.rekrutmenLokasiWawancara || 'Belum diatur'}
                  efek="HR dapat mengganti lokasi saat membuat jadwal."
                  bisaUbah
                  isi={
                    <EditorLokasi
                      nilai={query.data?.rekrutmenLokasiWawancara ?? ''}
                      simpan={simpanNilai}
                      sibuk={sibuk}
                    />
                  }
                />

                <KartuPertanyaan
                  tata="tumpuk"
                  tint="bg-sky-light"
                  ikon={<Clock size={20} weight="bold" />}
                  judul="Berapa hari batas tiap tahap?"
                  jawab="Pelamar ditandai terlambat bila lewat batas. Target proses HR tiap permintaan mengikuti level jabatannya."
                  efek="Hari dihitung per tanggal kalender WIB. Hanya Admin Modul HRIS yang bisa mengubahnya."
                  bisaUbah={bolehUbah}
                  isi={
                    <EditorBatasHari
                      batas={query.data?.rekrutmenBatasHari ?? BATAS_BAWAAN}
                      target={query.data?.rekrutmenTargetHari ?? 21}
                      targetLevel={
                        query.data?.rekrutmenTargetLevel ?? TARGET_LEVEL_BAWAAN
                      }
                      simpan={simpanNilai}
                      sibuk={sibuk}
                      boleh={bolehUbah}
                    />
                  }
                />
              </section>

              {/* Group 2: Pesan ke Kandidat */}
              <section
                id="pesan-kandidat"
                aria-labelledby="judul-pesan-kandidat"
                className="flex scroll-mt-20 flex-col gap-4"
              >
                <div className="border-b border-hairline-soft pb-2">
                  <div className="flex items-center gap-2 text-ink">
                    <ChatText size={20} weight="bold" aria-hidden />
                    <h2
                      id="judul-pesan-kandidat"
                      className="text-ink text-lg font-bold lg:text-xl"
                    >
                      Pesan ke kandidat
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-steel">
                    Templat pesan WhatsApp otomatis dan draf surat penawaran
                    karyawan.
                  </p>
                </div>

                <KartuPertanyaan
                  tata="tumpuk"
                  tint="bg-mint-light"
                  ikon={<TagIcon size={20} weight="bold" />}
                  judul="Pesan WhatsApp"
                  jawab="Empat pesan untuk kandidat dengan pratinjau langsung"
                  efek="Placeholder yang tidak dikenal ditolak saat disimpan."
                  bisaUbah
                  isi={
                    <EditorTemplatePesan
                      templates={query.data?.rekrutmenTemplatePesan ?? {}}
                      simpan={simpanNilai}
                      sibuk={sibuk}
                    />
                  }
                />

                <KartuPertanyaan
                  tata="tumpuk"
                  tint="bg-lilac-light"
                  ikon={<FileText size={20} weight="bold" />}
                  judul="Surat penawaran"
                  jawab={
                    query.data?.rekrutmenSuratPenawaran?.perusahaan ||
                    'Belum diatur'
                  }
                  efek="Rincian ini dipakai pada penawaran Karyawan."
                  bisaUbah
                  isi={
                    <EditorSuratPenawaran
                      nilai={query.data?.rekrutmenSuratPenawaran}
                      simpan={simpanNilai}
                      sibuk={sibuk}
                    />
                  }
                />
              </section>

              {/* Group 3: Penilaian & Keputusan */}
              <section
                id="penilaian-keputusan"
                aria-labelledby="judul-penilaian-keputusan"
                className="flex scroll-mt-20 flex-col gap-4"
              >
                <div className="border-b border-hairline-soft pb-2">
                  <div className="flex items-center gap-2 text-ink">
                    <ClipboardText size={20} weight="bold" aria-hidden />
                    <h2
                      id="judul-penilaian-keputusan"
                      className="text-ink text-lg font-bold lg:text-xl"
                    >
                      Penilaian & keputusan
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-steel">
                    Kriteria nilai saat wawancara dan daftar alasan penolakan
                    lamaran.
                  </p>
                </div>

                <KartuPertanyaan
                  tata="tumpuk"
                  tint="bg-lilac-light"
                  ikon={<Check size={20} weight="bold" />}
                  judul="Kriteria nilai wawancara"
                  jawab="Karyawan dan Pekerja Harian"
                  efek="Satu kriteria per baris."
                  bisaUbah
                  isi={
                    <EditorKriteria
                      nilai={query.data?.rekrutmenKriteriaNilai ?? {}}
                      simpan={simpanNilai}
                      sibuk={sibuk}
                    />
                  }
                />

                <KartuPertanyaan
                  tata="tumpuk"
                  tint="bg-coral-light"
                  ikon={<X size={20} weight="bold" />}
                  judul="Alasan tolak"
                  jawab={`${alasanTolak.length} alasan`}
                  isi={
                    <div className="flex flex-col gap-3">
                      <ul className="flex flex-col gap-2">
                        {alasanTolak.map((item, index) => (
                          <li
                            key={`${item}-${index}`}
                            className="flex items-center gap-2 rounded-xl border border-hairline-soft bg-surface p-2"
                          >
                            <span className="min-w-0 flex-1 px-2 text-sm text-ink">
                              {item}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`Pindahkan ${item} ke atas`}
                              disabled={!bolehUbah || sibuk || index === 0}
                              onClick={() => {
                                const next = [...alasanTolak];
                                [next[index - 1], next[index]] = [
                                  next[index]!,
                                  next[index - 1]!,
                                ];
                                simpanList('rekrutmenAlasanTolak', next);
                              }}
                            >
                              <ArrowUp aria-hidden size={15} />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`Pindahkan ${item} ke bawah`}
                              disabled={
                                !bolehUbah ||
                                sibuk ||
                                index === alasanTolak.length - 1 ||
                                item === 'Lainnya'
                              }
                              onClick={() => {
                                const next = [...alasanTolak];
                                [next[index], next[index + 1]] = [
                                  next[index + 1]!,
                                  next[index]!,
                                ];
                                simpanList('rekrutmenAlasanTolak', next);
                              }}
                            >
                              <ArrowDown aria-hidden size={15} />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`Hapus alasan ${item}`}
                              disabled={
                                !bolehUbah || sibuk || item === 'Lainnya'
                              }
                              onClick={() =>
                                simpanList(
                                  'rekrutmenAlasanTolak',
                                  alasanTolak.filter((_, i) => i !== index),
                                )
                              }
                            >
                              <X aria-hidden size={15} />
                            </Button>
                          </li>
                        ))}
                      </ul>
                      <div className="flex max-w-md gap-2">
                        <input
                          aria-label="Alasan tolak baru"
                          value={alasanBaru}
                          onChange={(event) =>
                            setAlasanBaru(event.target.value)
                          }
                          maxLength={64}
                          placeholder="Tambah alasan tolak baru"
                          className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={
                            !bolehUbah ||
                            sibuk ||
                            !alasanBaru.trim() ||
                            alasanTolak.length >= 50
                          }
                          onClick={() => {
                            const next = [
                              ...alasanTolak.filter((x) => x !== 'Lainnya'),
                              alasanBaru.trim(),
                              'Lainnya',
                            ];
                            simpanList('rekrutmenAlasanTolak', next);
                            setAlasanBaru('');
                          }}
                        >
                          <Plus aria-hidden size={16} />
                          Tambah
                        </Button>
                      </div>
                    </div>
                  }
                  bisaUbah={bolehUbah}
                  alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah alasan."
                  efek="Lainnya tetap tersedia sebagai pilihan terakhir."
                />
              </section>

              {/* Group 4: Data Kandidat (Short settings placed in a responsive 2-column grid on wide screens) */}
              <section
                id="data-kandidat"
                aria-labelledby="judul-data-kandidat"
                className="flex scroll-mt-20 flex-col gap-4"
              >
                <div className="border-b border-hairline-soft pb-2">
                  <div className="flex items-center gap-2 text-ink">
                    <Archive size={20} weight="bold" aria-hidden />
                    <h2
                      id="judul-data-kandidat"
                      className="text-ink text-lg font-bold lg:text-xl"
                    >
                      Data kandidat
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-steel">
                    Retensi penyimpanan berkas dan label pengelompokan kandidat.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <KartuPertanyaan
                    tata="tumpuk"
                    tint="bg-yellow-light"
                    ikon={<Clock size={20} weight="bold" />}
                    judul="Simpan data kandidat selama"
                    jawab={`${retensi} bulan`}
                    isi={
                      <div className="flex items-end gap-2">
                        <label className="grid gap-1 text-sm">
                          Jumlah bulan
                          <input
                            aria-label="Simpan data kandidat selama (bulan)"
                            type="number"
                            min={1}
                            max={60}
                            value={retensiInput}
                            disabled={!bolehUbah}
                            onChange={(event) =>
                              setRetensiInput(event.target.value)
                            }
                            className="min-h-11 w-28 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                          />
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={
                            !bolehUbah ||
                            sibuk ||
                            Number(retensiInput) < 1 ||
                            Number(retensiInput) > 60 ||
                            Number(retensiInput) === retensi
                          }
                          onClick={() =>
                            void simpanNilai({
                              rekrutmenRetensiBulan: Number(retensiInput),
                            })
                          }
                        >
                          Simpan
                        </Button>
                      </div>
                    }
                    bisaUbah={bolehUbah}
                    alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah retensi."
                    efek="Dihitung dari tanggal lamaran terakhir kandidat selesai."
                  />

                  <KartuPertanyaan
                    tata="tumpuk"
                    tint="bg-mint-light"
                    ikon={<TagIcon size={20} weight="bold" />}
                    judul="Tag kandidat"
                    jawab={`${tags.length} tag`}
                    isi={
                      <div className="flex flex-col gap-3">
                        {tags.length > 0 ? (
                          <ul className="flex flex-wrap gap-2">
                            {tags.map((item) => (
                              <li
                                key={item}
                                className="flex min-h-11 items-center gap-2 rounded-field border border-hairline-soft bg-surface px-3 text-sm text-ink"
                              >
                                <span>{item}</span>
                                <button
                                  type="button"
                                  aria-label={`Hapus tag ${item}`}
                                  disabled={!bolehUbah || sibuk}
                                  onClick={() =>
                                    simpanList(
                                      'rekrutmenTag',
                                      tags.filter((tag) => tag !== item),
                                    )
                                  }
                                  className="grid size-11 place-items-center rounded-full hover:bg-hairline-soft disabled:opacity-50"
                                >
                                  <X aria-hidden size={14} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="rounded-xl bg-surface p-3 text-sm text-steel">
                            Belum ada tag yang dibuat.
                          </p>
                        )}
                        <div className="flex gap-2">
                          <input
                            aria-label="Tag kandidat baru"
                            value={tagBaru}
                            onChange={(event) =>
                              setTagBaru(event.target.value)
                            }
                            maxLength={64}
                            placeholder="Tag baru"
                            className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            disabled={
                              !bolehUbah ||
                              sibuk ||
                              !tagBaru.trim() ||
                              tags.includes(tagBaru.trim())
                            }
                            onClick={() => {
                              simpanList('rekrutmenTag', [
                                ...tags,
                                tagBaru.trim(),
                              ]);
                              setTagBaru('');
                            }}
                          >
                            <Plus aria-hidden size={16} />
                            Tambah
                          </Button>
                        </div>
                      </div>
                    }
                    bisaUbah={bolehUbah}
                    alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah tag."
                    efek="Tag tersedia untuk semua kandidat di arsip."
                  />
                </div>
              </section>

              <GrupWebsiteKarir
                data={query.data}
                simpan={simpanNilai}
                sibuk={sibuk}
                bolehUbah={bolehUbah}
              />

              {/* Status and feedback alerts */}
              {salah && (
                <p role="alert" className="text-sm font-medium text-coral-dark">
                  {salah}
                </p>
              )}
              {pesan && (
                <p
                  role="status"
                  className="flex items-center gap-2 text-sm font-medium text-moss-dark"
                >
                  <Check aria-hidden size={16} />
                  {pesan}
                </p>
              )}
            </>
          )}
        </div>

        {/* Sticky Jump List / Section Index for XL+ screens */}
        <aside className="hidden xl:block">
          <div className="sticky top-6 flex flex-col gap-3 rounded-2xl border border-hairline bg-surface p-4 shadow-xs">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-steel">
                Daftar Bagian
              </p>
              <p className="mt-0.5 text-xs text-steel">
                Lompat langsung ke pengaturan
              </p>
            </div>
            <nav
              aria-label="Navigasi bagian pengaturan rekrutmen"
              className="flex flex-col gap-1"
            >
              {DAFTAR_BAGIAN.map((bag) => {
                const Ikon = bag.Ikon;
                const aktif = bagianAktif === bag.id;
                return (
                  <button
                    key={bag.id}
                    type="button"
                    onClick={() => lompatKe(bag.id)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors',
                      aktif
                        ? 'bg-gold-soft font-semibold text-gold-deep'
                        : 'text-slate hover:bg-canvas hover:text-ink',
                    )}
                  >
                    <Ikon
                      size={16}
                      weight={aktif ? 'bold' : 'regular'}
                      aria-hidden
                    />
                    <span>{bag.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>
      </div>
    </div>
  );
}

function EditorTemplatePesan({
  templates,
  simpan,
  sibuk,
}: {
  templates: Record<string, string>;
  simpan: (data: Record<string, unknown>) => Promise<void>;
  sibuk: boolean;
}) {
  const [nilai, setNilai] = useState(templates);
  const [aktif, setAktif] = useState<string>('panggil_wawancara');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const fields = [
    {
      key: 'panggil_wawancara',
      label: 'Panggil wawancara',
      deskripsi: 'Undangan sesi wawancara untuk kandidat',
    },
    {
      key: 'panggil_coba_kerja',
      label: 'Panggil coba kerja',
      deskripsi: 'Undangan uji coba kerja (trial shift)',
    },
    {
      key: 'ubah_jadwal',
      label: 'Ubah jadwal',
      deskripsi: 'Pemberitahuan perubahan waktu atau tempat',
    },
    {
      key: 'penawaran',
      label: 'Penawaran',
      deskripsi: 'Pengiriman rincian tawaran kerja',
    },
  ] as const;

  const sisipPlaceholder = (item: string) => {
    const el = textareaRef.current;
    const teksLama = nilai[aktif] ?? '';

    if (!el) {
      setNilai((old) => ({
        ...old,
        [aktif]: `${old[aktif] ?? ''}${item}`,
      }));
      return;
    }

    const start = el.selectionStart ?? teksLama.length;
    const end = el.selectionEnd ?? teksLama.length;
    const teksBaru = teksLama.slice(0, start) + item + teksLama.slice(end);

    setNilai((old) => ({
      ...old,
      [aktif]: teksBaru,
    }));

    requestAnimationFrame(() => {
      el.focus();
      const posBaru = start + item.length;
      el.setSelectionRange(posBaru, posBaru);
    });
  };

  const teksAktif = nilai[aktif] ?? '';
  const teksPreview = isiContohPesan(teksAktif);
  const infoAktif = fields.find((f) => f.key === aktif);

  return (
    <div className="flex flex-col gap-5">
      {/* Tab Switcher for 4 WhatsApp templates */}
      <div className="flex flex-wrap gap-2">
        {fields.map((f) => {
          const dipilih = aktif === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setAktif(f.key);
                requestAnimationFrame(() => textareaRef.current?.focus());
              }}
              className={cn(
                'flex min-h-11 items-center rounded-field px-4 text-xs font-medium transition-colors',
                dipilih
                  ? 'bg-gold-soft font-semibold text-gold-deep'
                  : 'border border-hairline bg-surface text-slate hover:bg-hairline-soft',
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Editor & Live Preview Side-by-Side on LG+, Stacked on Mobile */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Textarea + Placeholder chips */}
        <div className="flex flex-col gap-3 lg:col-span-7">
          <label className="grid gap-1.5 text-sm font-semibold text-ink">
            <span>Isi pesan: {infoAktif?.label}</span>
            <span className="text-xs font-normal text-steel">
              {infoAktif?.deskripsi}. Teks dikirim langsung melalui WhatsApp.
            </span>
            <textarea
              ref={textareaRef}
              aria-label={`Isi pesan ${infoAktif?.label}`}
              rows={8}
              value={teksAktif}
              onChange={(event) =>
                setNilai((old) => ({ ...old, [aktif]: event.target.value }))
              }
              className="rounded-xl border border-hairline bg-canvas p-3 font-normal text-sm leading-relaxed text-ink focus-visible:outline-2 focus-visible:outline-ink"
              placeholder="Tulis draf pesan WhatsApp di sini..."
            />
          </label>

          {/* Placeholder chips */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-hairline-soft bg-surface/70 p-3">
            <span className="text-xs font-medium text-ink">
              Sisipkan placeholder ke posisi kursor:
            </span>
            <div
              aria-label="Placeholder tersedia"
              className="flex flex-wrap gap-1.5"
            >
              {PLACEHOLDER_PESAN.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="flex min-h-11 items-center rounded-field border border-hairline bg-canvas px-3 font-mono text-xs text-ink hover:bg-hairline-soft"
                  onClick={() => sisipPlaceholder(item)}
                  title={`Sisipkan ${item} ke kursor`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-1">
            <Button
              disabled={sibuk}
              onClick={() => void simpan({ rekrutmenTemplatePesan: nilai })}
            >
              Simpan pesan
            </Button>
          </div>
        </div>

        {/* Right Column: Live WhatsApp Preview */}
        <div className="flex flex-col gap-2 lg:col-span-5">
          <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-hairline-soft pb-2.5">
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-mint-light text-ink">
                  <ChatText size={16} weight="bold" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-ink">
                    Pratinjau pesan WhatsApp
                  </p>
                  <p className="text-[12.5px] text-steel">
                    Simulasi: Rina Safitri (Kandidat)
                  </p>
                </div>
              </div>
              <span className="rounded-md bg-mint-light px-2 py-0.5 text-[12px] font-semibold text-ink">
                Simulasi
              </span>
            </div>

            {/* Simulated WhatsApp chat container */}
            <div className="mt-3 flex flex-col gap-2 rounded-xl border border-hairline-soft bg-canvas p-3">
              <div className="max-w-[95%] self-start rounded-2xl rounded-tl-xs border border-hairline bg-surface p-3 shadow-xs">
                {teksPreview ? (
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink">
                    {teksPreview}
                  </p>
                ) : (
                  <p className="text-xs italic text-steel">
                    Draf pesan masih kosong. Ketik teks di sebelah kiri untuk
                    melihat simulasi tampilan WhatsApp kandidat.
                  </p>
                )}
                <div className="mt-1 flex items-center justify-end gap-1 text-[12px] text-steel">
                  <span>10.00</span>
                  <Check size={12} weight="bold" className="text-moss-dark" />
                </div>
              </div>
            </div>

            <p className="mt-3 text-[12.5px] leading-snug text-steel">
              Nilai placeholder seperti{' '}
              <code className="rounded-sm bg-canvas px-1 font-mono text-ink">
                {'{nama}'}
              </code>{' '}
              dan{' '}
              <code className="rounded-sm bg-canvas px-1 font-mono text-ink">
                {'{posisi}'}
              </code>{' '}
              otomatis terisi dari data kandidat saat pesan dikirim.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function EditorKriteria({
  nilai,
  simpan,
  sibuk,
}: {
  nilai: Record<string, string[]>;
  simpan: (data: Record<string, unknown>) => Promise<void>;
  sibuk: boolean;
}) {
  const [draft, setDraft] = useState({
    KARYAWAN: (nilai.KARYAWAN ?? []).join('\n'),
    PEKERJA_HARIAN: (nilai.PEKERJA_HARIAN ?? []).join('\n'),
  });

  const hitungKriteria = (teks: string) =>
    teks
      .split('\n')
      .map((v) => v.trim())
      .filter(Boolean).length;

  return (
    <div className="flex flex-col gap-4">
      {/* 2-column comparison on tablet/desktop */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(['KARYAWAN', 'PEKERJA_HARIAN'] as const).map((key) => {
          const label = key === 'KARYAWAN' ? 'Karyawan' : 'Pekerja Harian';
          const keterangan =
            key === 'KARYAWAN'
              ? 'Kriteria penilaian untuk staf kedai dan kantor tetap atau kontrak.'
              : 'Kriteria penilaian untuk kandidat daily worker (pekerja lepas).';
          return (
            <div
              key={key}
              className="flex flex-col gap-2 rounded-xl border border-hairline-soft bg-surface/50 p-4"
            >
              <label className="grid gap-1 text-sm font-semibold text-ink">
                <span>{label}</span>
                <span className="text-xs font-normal text-steel">
                  {keterangan}
                </span>
                <textarea
                  rows={6}
                  value={draft[key]}
                  onChange={(event) =>
                    setDraft((old) => ({
                      ...old,
                      [key]: event.target.value,
                    }))
                  }
                  className="mt-1 rounded-xl border border-hairline bg-canvas p-3 font-normal text-sm leading-relaxed text-ink"
                  placeholder="Satu kriteria per baris..."
                />
              </label>
              <p className="text-[12.5px] text-steel">
                {hitungKriteria(draft[key])} kriteria aktif
              </p>
            </div>
          );
        })}
      </div>

      <Button
        disabled={sibuk}
        onClick={() =>
          void simpan({
            rekrutmenKriteriaNilai: {
              KARYAWAN: draft.KARYAWAN.split('\n')
                .map((v) => v.trim())
                .filter(Boolean),
              PEKERJA_HARIAN: draft.PEKERJA_HARIAN.split('\n')
                .map((v) => v.trim())
                .filter(Boolean),
            },
          })
        }
        className="self-start"
      >
        Simpan kriteria
      </Button>
    </div>
  );
}

function EditorLokasi({
  nilai,
  simpan,
  sibuk,
}: {
  nilai: string;
  simpan: (data: Record<string, unknown>) => Promise<void>;
  sibuk: boolean;
}) {
  const [lokasi, setLokasi] = useState(nilai);
  return (
    <div className="flex max-w-md gap-2">
      <input
        aria-label="Lokasi wawancara bawaan"
        value={lokasi}
        onChange={(event) => setLokasi(event.target.value)}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-sm"
        placeholder="Mis. Kedai Pusat (Lt. 2)"
      />
      <Button
        disabled={sibuk || lokasi === nilai}
        onClick={() => void simpan({ rekrutmenLokasiWawancara: lokasi })}
      >
        Simpan
      </Button>
    </div>
  );
}

function EditorBatasHari({
  batas,
  target,
  targetLevel,
  simpan,
  sibuk,
  boleh,
}: {
  batas: Record<TahapBatas, number>;
  target: number;
  targetLevel: Record<LevelPermintaan, number>;
  simpan: (data: Record<string, unknown>) => Promise<void>;
  sibuk: boolean;
  boleh: boolean;
}) {
  const [isi, setIsi] = useState<Record<TahapBatas, string>>(() => ({
    BARU: String(batas.BARU),
    DISARING: String(batas.DISARING),
    INTERVIEW: String(batas.INTERVIEW),
    DITAWARI: String(batas.DITAWARI),
  }));
  const [targetIsi, setTargetIsi] = useState(String(target));
  const [levelIsi, setLevelIsi] = useState<Record<LevelPermintaan, string>>(
    () =>
      Object.fromEntries(
        LEVEL_REKRUTMEN.map((l) => [l.kode, String(targetLevel[l.kode])]),
      ) as Record<LevelPermintaan, string>,
  );
  const angka = (v: string, maks: number) => {
    const n = Number(v);
    return v.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= maks ? n : null;
  };
  const batasBaru = TAHAP_BATAS.map((t) => angka(isi[t], 60));
  const targetBaru = angka(targetIsi, 365);
  const levelBaru = LEVEL_REKRUTMEN.map((l) => angka(levelIsi[l.kode], 365));
  const sah =
    batasBaru.every((n) => n !== null) &&
    targetBaru !== null &&
    levelBaru.every((n) => n !== null);
  const sama =
    TAHAP_BATAS.every((t) => Number(isi[t]) === batas[t]) &&
    Number(targetIsi) === target &&
    LEVEL_REKRUTMEN.every((l) => Number(levelIsi[l.kode]) === targetLevel[l.kode]);
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TAHAP_BATAS.map((t) => (
          <label key={t} className="flex flex-col gap-1 text-xs font-medium text-steel">
            {LABEL_BATAS[t]}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={isi[t]}
              disabled={!boleh}
              onChange={(e) => setIsi({ ...isi, [t]: e.target.value })}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm text-ink"
            />
          </label>
        ))}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-xs font-medium text-steel">
          Target proses HR per level jabatan (hari)
        </legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {LEVEL_REKRUTMEN.map((l) => (
            <label
              key={l.kode}
              className="flex flex-col gap-1 text-xs font-medium text-steel"
            >
              {l.label}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                value={levelIsi[l.kode]}
                disabled={!boleh}
                onChange={(e) =>
                  setLevelIsi({ ...levelIsi, [l.kode]: e.target.value })
                }
                className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm text-ink"
              />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-xs font-medium text-steel">
            Tanpa level
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              value={targetIsi}
              disabled={!boleh}
              onChange={(e) => setTargetIsi(e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm text-ink"
            />
          </label>
        </div>
      </fieldset>
      {!sah && (
        <p role="alert" className="text-xs text-coral-dark">
          Batas tahap 1 sampai 60 hari, target 1 sampai 365 hari.
        </p>
      )}
      <div>
        <Button
          memproses={sibuk}
          disabled={!boleh || !sah || sama}
          onClick={() =>
            void simpan({
              rekrutmenBatasHari: Object.fromEntries(
                TAHAP_BATAS.map((t) => [t, Number(isi[t])]),
              ),
              rekrutmenTargetHari: Number(targetIsi),
              rekrutmenTargetLevel: Object.fromEntries(
                LEVEL_REKRUTMEN.map((l) => [l.kode, Number(levelIsi[l.kode])]),
              ),
            })
          }
        >
          Simpan
        </Button>
      </div>
    </div>
  );
}

const suratBawaan: SuratPenawaranSetting = {
  perusahaan: '',
  alamat: '',
  kota: '',
  kode_surat: '',
  lampiran: '',
  perihal: '',
  pembuka: '',
  ketentuan: [],
  judul_sop: '',
  sop: [],
  training_bulan: 3,
  kontrak_bulan: 12,
  waktu_kerja: '',
  waktu_libur: '',
  waktu_libur_kontrak: '',
  komponen_training: ['Gaji Pokok'],
  komponen_kontrak: [
    { nama: 'Gaji Pokok' },
    { nama: 'TJ Service Charge', teks: '' },
  ],
};

function EditorSuratPenawaran({
  nilai,
  simpan,
  sibuk,
}: {
  nilai?: SuratPenawaranSetting;
  simpan: (data: Record<string, unknown>) => Promise<void>;
  sibuk: boolean;
}) {
  const [draft, setDraft] = useState<SuratPenawaranSetting>(
    nilai ?? suratBawaan,
  );

  const ubah = (key: keyof SuratPenawaranSetting, value: unknown) =>
    setDraft((old) => ({ ...old, [key]: value }));

  const ubahKomponenKontrak = (
    index: number,
    patch: Partial<SuratPenawaranSetting['komponen_kontrak'][number]>,
  ) => {
    ubah(
      'komponen_kontrak',
      draft.komponen_kontrak.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Identitas Surat & Perusahaan */}
      <div className="flex flex-col gap-3 rounded-xl border border-hairline-soft bg-surface/50 p-4">
        <h3 className="text-sm font-semibold text-ink">
          Identitas surat & perusahaan
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Nama perusahaan
            <input
              value={draft.perusahaan}
              onChange={(e) => ubah('perusahaan', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Kota
            <input
              value={draft.kota}
              onChange={(e) => ubah('kota', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm md:col-span-2">
            Alamat
            <input
              value={draft.alamat}
              onChange={(e) => ubah('alamat', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Kode surat
            <input
              value={draft.kode_surat}
              onChange={(e) => ubah('kode_surat', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Lampiran
            <input
              value={draft.lampiran}
              onChange={(e) => ubah('lampiran', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm md:col-span-2">
            Perihal
            <input
              value={draft.perihal}
              onChange={(e) => ubah('perihal', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
        </div>
      </div>

      {/* 2. Paragraf Pembuka */}
      <div className="flex flex-col gap-2 rounded-xl border border-hairline-soft bg-surface/50 p-4">
        <label className="grid gap-1 text-sm font-semibold text-ink">
          Paragraf pembuka
          <textarea
            rows={4}
            value={draft.pembuka}
            onChange={(event) => ubah('pembuka', event.target.value)}
            className="rounded-xl border border-hairline bg-canvas p-3 font-normal text-sm leading-relaxed text-ink"
          />
        </label>
        <p className="text-xs text-steel">
          Tulis **teks** untuk huruf tebal dan _teks_ untuk huruf miring.
        </p>
      </div>

      {/* 3. Ketentuan Kerja */}
      <div className="flex flex-col gap-2 rounded-xl border border-hairline-soft bg-surface/50 p-4">
        <h3 className="text-sm font-semibold text-ink">Ketentuan kerja</h3>
        <EditorDaftarButir
          label="Daftar ketentuan"
          nilai={draft.ketentuan}
          ubah={(value) => ubah('ketentuan', value)}
          sibuk={sibuk}
        />
        <p className="text-xs text-steel">
          Tulis **teks** untuk huruf tebal dan _teks_ untuk huruf miring.
        </p>
      </div>

      {/* 4. Standar Operasional Prosedur */}
      <div className="flex flex-col gap-3 rounded-xl border border-hairline-soft bg-surface/50 p-4">
        <label className="grid max-w-md gap-1 text-sm font-semibold text-ink">
          Judul SOP
          <input
            value={draft.judul_sop}
            onChange={(e) => ubah('judul_sop', e.target.value)}
            className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 font-normal text-sm"
          />
        </label>
        <EditorDaftarButir
          label="Daftar SOP"
          nilai={draft.sop}
          ubah={(value) => ubah('sop', value)}
          sibuk={sibuk}
        />
        <p className="text-xs text-steel">
          Tulis **teks** untuk huruf tebal dan _teks_ untuk huruf miring.
        </p>
      </div>

      {/* 5. Durasi & Jam Kerja */}
      <div className="flex flex-col gap-3 rounded-xl border border-hairline-soft bg-surface/50 p-4">
        <h3 className="text-sm font-semibold text-ink">Durasi & jam kerja</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Lama training (bulan)
            <input
              type="number"
              min={1}
              max={36}
              value={String(draft.training_bulan)}
              onChange={(e) => ubah('training_bulan', Number(e.target.value))}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Lama kontrak (bulan)
            <input
              type="number"
              min={1}
              max={60}
              value={String(draft.kontrak_bulan)}
              onChange={(e) => ubah('kontrak_bulan', Number(e.target.value))}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm md:col-span-2">
            Waktu kerja
            <input
              value={draft.waktu_kerja}
              onChange={(e) => ubah('waktu_kerja', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Waktu libur training
            <input
              value={draft.waktu_libur}
              onChange={(e) => ubah('waktu_libur', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Waktu libur kontrak
            <input
              value={draft.waktu_libur_kontrak}
              onChange={(e) => ubah('waktu_libur_kontrak', e.target.value)}
              className="min-h-11 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            />
          </label>
        </div>
      </div>

      {/* 6. Komponen Kompensasi Bawaan */}
      <div className="flex flex-col gap-4 rounded-xl border border-hairline-soft bg-surface/50 p-4">
        <h3 className="text-sm font-semibold text-ink">
          Komponen kompensasi bawaan
        </h3>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium text-ink">
            Komponen training bawaan
          </legend>
          {draft.komponen_training.map((nama, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                aria-label={`Nama komponen training ${index + 1}`}
                value={nama}
                onChange={(event) =>
                  ubah(
                    'komponen_training',
                    draft.komponen_training.map((item, i) =>
                      i === index ? event.target.value : item,
                    ),
                  )
                }
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                disabled={sibuk}
                onClick={() =>
                  ubah(
                    'komponen_training',
                    draft.komponen_training.filter((_, i) => i !== index),
                  )
                }
              >
                Hapus
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={sibuk}
            onClick={() =>
              ubah('komponen_training', [...draft.komponen_training, ''])
            }
            className="self-start"
          >
            <Plus size={16} aria-hidden />
            Tambah komponen
          </Button>
        </fieldset>

        <fieldset className="grid gap-3 border-t border-hairline-soft pt-3">
          <legend className="text-sm font-medium text-ink">
            Komponen kontrak bawaan
          </legend>
          {draft.komponen_kontrak.map((item, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-xl border border-hairline bg-canvas p-3"
            >
              <label className="grid gap-1 text-sm font-semibold text-ink">
                Nama komponen
                <input
                  value={item.nama}
                  onChange={(event) =>
                    ubahKomponenKontrak(index, { nama: event.target.value })
                  }
                  className="min-h-11 rounded-lg border border-hairline bg-surface px-3 text-sm font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-ink">
                Keterangan (boleh kosong, mis. Sesuai ketentuan perusahaan)
                <input
                  value={item.teks ?? ''}
                  onChange={(event) =>
                    ubahKomponenKontrak(index, { teks: event.target.value })
                  }
                  className="min-h-11 rounded-lg border border-hairline bg-surface px-3 text-sm font-normal"
                />
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={sibuk}
                onClick={() =>
                  ubah(
                    'komponen_kontrak',
                    draft.komponen_kontrak.filter((_, i) => i !== index),
                  )
                }
                className="self-start"
              >
                Hapus
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={sibuk}
            onClick={() =>
              ubah('komponen_kontrak', [
                ...draft.komponen_kontrak,
                { nama: '', teks: '' },
              ])
            }
            className="self-start"
          >
            <Plus size={16} aria-hidden />
            Tambah komponen
          </Button>
        </fieldset>
      </div>

      <Button
        disabled={sibuk}
        onClick={() => void simpan({ rekrutmenSuratPenawaran: draft })}
        className="self-start"
      >
        Simpan surat penawaran
      </Button>
    </div>
  );
}
