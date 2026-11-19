import { useEffect, useState } from 'react';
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
} from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { PilihPengguna } from '../../../komponen/PilihPengguna';
import { ApiError, klien, pesanError } from '../../../lib/api';
import type { PenggunaResponse } from '@laksamana/api';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { KartuPertanyaan } from './KartuPertanyaan';
import { EditorDaftarButir } from './EditorDaftarButir';

interface PengaturanRekrutmenData {
  rekrutmenPenyetuju: string[];
  rekrutmenRetensiBulan: number;
  rekrutmenAlasanTolak: string[];
  rekrutmenTag: string[];
  rekrutmenTemplatePesan?: Record<string, string>;
  rekrutmenKriteriaNilai?: Record<string, string[]>;
  rekrutmenLokasiWawancara?: string;
  rekrutmenSuratPenawaran?: SuratPenawaranSetting;
}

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
  const [nilaiBaru, setNilaiBaru] = useState('');
  const [retensiInput, setRetensiInput] = useState('12');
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

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {query.isPending ? (
        <p role="status" className="text-sm text-steel">
          Memuat pengaturan…
        </p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-coral-dark">
          Pengaturan rekrutmen belum bisa dimuat.
        </p>
      ) : (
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
                <div className="min-w-56 flex-1">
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
                      daftarPengguna.data?.pengguna.find((p) => p.id === uid)
                        ?.nama ?? 'Pengguna tidak tersedia';
                    return (
                      <li
                        key={uid}
                        className="flex min-h-11 items-center gap-2 rounded-full bg-surface px-3 text-sm text-ink"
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
                  Belum ada orang yang ditunjuk. Keputusan HR menjadi keputusan
                  akhir.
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
      )}
      {!bolehUbah && today.isSuccess && (
        <p className={`${cardVariants()} text-sm text-steel`}>
          Daftar penyetuju hanya dapat diubah Admin Modul HRIS.
        </p>
      )}
      {query.data && (
        <>
          <KartuPertanyaan
            tata="tumpuk"
            tint="bg-mint-light"
            ikon={<TagIcon size={20} weight="bold" />}
            judul="Pesan WhatsApp"
            jawab="Empat pesan untuk kandidat"
            efek="Placeholder yang tidak dikenal ditolak saat disimpan."
            bisaUbah
            isi={<EditorTemplatePesan
              templates={query.data.rekrutmenTemplatePesan ?? {}}
              simpan={simpanNilai}
              sibuk={sibuk}
            />}
          />
          <KartuPertanyaan
            tata="tumpuk"
            tint="bg-lilac-light"
            ikon={<Clock size={20} weight="bold" />}
            judul="Surat penawaran"
            jawab={query.data.rekrutmenSuratPenawaran?.perusahaan || 'Belum diatur'}
            efek="Rincian ini dipakai pada penawaran Karyawan."
            bisaUbah
            isi={<EditorSuratPenawaran
              nilai={query.data.rekrutmenSuratPenawaran}
              simpan={simpanNilai}
              sibuk={sibuk}
            />}
          />
          <KartuPertanyaan
            tata="tumpuk"
            tint="bg-lilac-light"
            ikon={<Check size={20} weight="bold" />}
            judul="Kriteria nilai wawancara"
            jawab="Karyawan dan Pekerja Harian"
            efek="Satu kriteria per baris."
            bisaUbah
            isi={<EditorKriteria
              nilai={query.data.rekrutmenKriteriaNilai ?? {}}
              simpan={simpanNilai}
              sibuk={sibuk}
            />}
          />
          <KartuPertanyaan
            tata="tumpuk"
            tint="bg-yellow-light"
            ikon={<Clock size={20} weight="bold" />}
            judul="Lokasi wawancara bawaan"
            jawab={query.data.rekrutmenLokasiWawancara || 'Belum diatur'}
            efek="HR dapat mengganti lokasi saat membuat jadwal."
            bisaUbah
            isi={<EditorLokasi
              nilai={query.data.rekrutmenLokasiWawancara ?? ''}
              simpan={simpanNilai}
              sibuk={sibuk}
            />}
          />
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
                    onChange={(event) => setRetensiInput(event.target.value)}
                    className="min-h-11 w-28 rounded-lg border border-hairline bg-canvas px-3"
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
            tint="bg-coral-light"
            ikon={<X size={20} weight="bold" />}
            judul="Alasan tolak"
            jawab={`${alasanTolak.length} alasan`}
            isi={
              <div className="flex flex-col gap-2">
                <ul className="flex flex-col gap-2">
                  {alasanTolak.map((item, index) => (
                    <li
                      key={`${item}-${index}`}
                      className="flex items-center gap-2"
                    >
                      <span className="min-w-0 flex-1 rounded-lg bg-surface px-3 py-2 text-sm">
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
                        disabled={!bolehUbah || sibuk || item === 'Lainnya'}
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
                <div className="flex gap-2">
                  <input
                    aria-label="Alasan tolak baru"
                    value={nilaiBaru}
                    onChange={(event) => setNilaiBaru(event.target.value)}
                    maxLength={64}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      !bolehUbah ||
                      sibuk ||
                      !nilaiBaru.trim() ||
                      alasanTolak.length >= 50
                    }
                    onClick={() => {
                      const next = [
                        ...alasanTolak.filter((x) => x !== 'Lainnya'),
                        nilaiBaru.trim(),
                        'Lainnya',
                      ];
                      simpanList('rekrutmenAlasanTolak', next);
                      setNilaiBaru('');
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
          <KartuPertanyaan
            tata="tumpuk"
            tint="bg-mint-light"
            ikon={<TagIcon size={20} weight="bold" />}
            judul="Tag kandidat"
            jawab={`${tags.length} tag`}
            isi={
              <div className="flex flex-col gap-2">
                <ul className="flex flex-wrap gap-2">
                  {tags.map((item) => (
                    <li
                      key={item}
                      className="flex min-h-11 items-center gap-2 rounded-full bg-surface px-3 text-sm"
                    >
                      {item}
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
                <div className="flex gap-2">
                  <input
                    aria-label="Tag kandidat baru"
                    value={nilaiBaru}
                    onChange={(event) => setNilaiBaru(event.target.value)}
                    maxLength={64}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      !bolehUbah ||
                      sibuk ||
                      !nilaiBaru.trim() ||
                      tags.includes(nilaiBaru.trim())
                    }
                    onClick={() => {
                      simpanList('rekrutmenTag', [...tags, nilaiBaru.trim()]);
                      setNilaiBaru('');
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
        </>
      )}
    </div>
  );
}

const PLACEHOLDER_PESAN = [
  '{nama}', '{posisi}', '{hari}', '{tanggal}', '{jam}', '{lokasi}',
  '{yang_dibawa}', '{jenis}', '{gaji}', '{tanggal_mulai}', '{catatan}',
];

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
  const [aktif, setAktif] = useState('panggil_wawancara');
  const fields = [
    ['panggil_wawancara', 'Panggil wawancara'],
    ['panggil_coba_kerja', 'Panggil coba kerja'],
    ['ubah_jadwal', 'Ubah jadwal'],
    ['penawaran', 'Penawaran'],
  ] as const;
  return <div className="flex flex-col gap-3">{fields.map(([key, label]) => (
    <label key={key} className="grid gap-1 text-sm">{label}<textarea rows={4} value={nilai[key] ?? ''} onFocus={() => setAktif(key)} onChange={(event) => setNilai((old) => ({ ...old, [key]: event.target.value }))} className="rounded-xl border border-hairline bg-canvas p-3" /></label>
  ))}<div aria-label="Placeholder tersedia" className="flex flex-wrap gap-2">{PLACEHOLDER_PESAN.map((item) => <button key={item} type="button" className="min-h-11 rounded-full bg-surface px-3 text-xs" onClick={() => setNilai((old) => ({ ...old, [aktif]: `${old[aktif] ?? ''}${item}` }))}>{item}</button>)}</div><Button disabled={sibuk} onClick={() => void simpan({ rekrutmenTemplatePesan: nilai })}>Simpan pesan</Button></div>;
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
  return <div className="flex flex-col gap-3">{(['KARYAWAN', 'PEKERJA_HARIAN'] as const).map((key) => <label key={key} className="grid gap-1 text-sm">{key === 'KARYAWAN' ? 'Karyawan' : 'Pekerja Harian'}<textarea rows={4} value={draft[key]} onChange={(event) => setDraft((old) => ({ ...old, [key]: event.target.value }))} className="rounded-xl border border-hairline bg-canvas p-3" /></label>)}<Button disabled={sibuk} onClick={() => void simpan({ rekrutmenKriteriaNilai: { KARYAWAN: draft.KARYAWAN.split('\n').map((v) => v.trim()).filter(Boolean), PEKERJA_HARIAN: draft.PEKERJA_HARIAN.split('\n').map((v) => v.trim()).filter(Boolean) } })}>Simpan kriteria</Button></div>;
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
  return <div className="flex gap-2"><input aria-label="Lokasi wawancara bawaan" value={lokasi} onChange={(event) => setLokasi(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3" /><Button disabled={sibuk} onClick={() => void simpan({ rekrutmenLokasiWawancara: lokasi })}>Simpan</Button></div>;
}

const suratBawaan: SuratPenawaranSetting = {
  perusahaan: '', alamat: '', kota: '', kode_surat: '', lampiran: '', perihal: '',
  pembuka: '', ketentuan: [], judul_sop: '', sop: [], training_bulan: 3,
  kontrak_bulan: 12, waktu_kerja: '', waktu_libur: '', waktu_libur_kontrak: '',
  komponen_training: ['Gaji Pokok'], komponen_kontrak: [{ nama: 'Gaji Pokok' }, { nama: 'TJ Service Charge', teks: '' }],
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
  const [draft, setDraft] = useState<SuratPenawaranSetting>(nilai ?? suratBawaan);
  const ubah = (key: keyof SuratPenawaranSetting, value: unknown) => setDraft((old) => ({ ...old, [key]: value }));
  const field = (key: keyof SuratPenawaranSetting, label: string) => <label key={key} className="grid gap-1 text-sm">{label}<input type={key === 'training_bulan' || key === 'kontrak_bulan' ? 'number' : 'text'} value={String(draft[key])} onChange={(event) => ubah(key, key === 'training_bulan' || key === 'kontrak_bulan' ? Number(event.target.value) : event.target.value)} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" /></label>;
  const ubahKomponenKontrak = (index: number, patch: Partial<SuratPenawaranSetting['komponen_kontrak'][number]>) => {
    ubah('komponen_kontrak', draft.komponen_kontrak.map((item, i) => i === index ? { ...item, ...patch } : item));
  };
  return <div className="flex flex-col gap-3">
    {field('perusahaan', 'Nama perusahaan')}
    {field('alamat', 'Alamat')}
    {field('kota', 'Kota')}
    {field('kode_surat', 'Kode surat')}
    {field('lampiran', 'Lampiran')}
    {field('perihal', 'Perihal')}
    <label className="grid gap-1 text-sm">Paragraf pembuka<textarea rows={4} value={draft.pembuka} onChange={(event) => ubah('pembuka', event.target.value)} className="rounded-xl border border-hairline bg-canvas p-3" /></label>
    <EditorDaftarButir label="Daftar ketentuan" nilai={draft.ketentuan} ubah={(value) => ubah('ketentuan', value)} sibuk={sibuk} />
    <p className="text-sm text-steel">Tulis **teks** untuk huruf tebal dan _teks_ untuk huruf miring.</p>
    {field('judul_sop', 'Judul SOP')}
    <EditorDaftarButir label="Daftar SOP" nilai={draft.sop} ubah={(value) => ubah('sop', value)} sibuk={sibuk} />
    <p className="text-sm text-steel">Tulis **teks** untuk huruf tebal dan _teks_ untuk huruf miring.</p>
    {field('training_bulan', 'Lama training (bulan)')}
    {field('kontrak_bulan', 'Lama kontrak (bulan)')}
    {field('waktu_kerja', 'Waktu kerja')}
    {field('waktu_libur', 'Waktu libur training')}
    {field('waktu_libur_kontrak', 'Waktu libur kontrak')}
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">Komponen training bawaan</legend>
      {draft.komponen_training.map((nama, index) => <div key={index} className="flex gap-2">
        <input aria-label={`Nama komponen training ${index + 1}`} value={nama} onChange={(event) => ubah('komponen_training', draft.komponen_training.map((item, i) => i === index ? event.target.value : item))} className="min-h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3" />
        <button type="button" disabled={sibuk} onClick={() => ubah('komponen_training', draft.komponen_training.filter((_, i) => i !== index))} className="min-h-11 px-2 text-sm underline">Hapus</button>
      </div>)}
      <button type="button" disabled={sibuk} onClick={() => ubah('komponen_training', [...draft.komponen_training, ''])} className="min-h-11 self-start text-sm underline">+ Komponen</button>
    </fieldset>
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">Komponen kontrak bawaan</legend>
      {draft.komponen_kontrak.map((item, index) => <div key={index} className="grid gap-2 rounded-xl border border-hairline p-3">
        <label className="grid gap-1 text-sm">Nama komponen
          <input value={item.nama} onChange={(event) => ubahKomponenKontrak(index, { nama: event.target.value })} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" />
        </label>
        <label className="grid gap-1 text-sm">Keterangan (boleh kosong, mis. Sesuai ketentuan perusahaan)
          <input value={item.teks ?? ''} onChange={(event) => ubahKomponenKontrak(index, { teks: event.target.value })} className="min-h-11 rounded-lg border border-hairline bg-canvas px-3" />
        </label>
        <button type="button" disabled={sibuk} onClick={() => ubah('komponen_kontrak', draft.komponen_kontrak.filter((_, i) => i !== index))} className="min-h-11 self-start text-sm underline">Hapus</button>
      </div>)}
      <button type="button" disabled={sibuk} onClick={() => ubah('komponen_kontrak', [...draft.komponen_kontrak, { nama: '', teks: '' }])} className="min-h-11 self-start text-sm underline">+ Komponen</button>
    </fieldset>
    <Button disabled={sibuk} onClick={() => void simpan({ rekrutmenSuratPenawaran: draft })}>Simpan surat penawaran</Button>
  </div>;
}
