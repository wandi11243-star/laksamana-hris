import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  pesanError,
  type CalonKaryawan,
  type Divisi,
  type JabatanResponse,
  type Karyawan,
  type KaryawanDetail,
  type Shift,
  type TodayResponse,
} from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';

// Karyawan management (ADR-0012 E1-E3, E9): list with filters, add, adopt
// from calon, detail with history timeline, edit with optimistic version,
// exit with handover guards, and cancel exit. Kepala Divisi reads only;
// the server stays the source of truth for every write (403 surfaces the
// API message).

type StatusFilter = 'aktif' | 'keluar' | 'semua';

interface HasilTulis extends KaryawanDetail {
  peringatan?: string[];
}

interface FormKaryawan {
  nama: string;
  pin: string;
  tim: string;
  no_hp: string;
  email: string;
  divisi_id: string;
  jabatan_id: string;
  atasan_user_id: string;
  status_kerja: string;
  tanggal_gabung: string;
  akhir_percobaan: string;
  akhir_kontrak: string;
  nik: string;
  jenis_kelamin: string;
  tanggal_lahir: string;
  alamat: string;
  kontak_darurat_nama: string;
  kontak_darurat_hp: string;
  shift_bawaan: string;
}

const FORM_AWAL: FormKaryawan = {
  nama: '', pin: '', tim: '', no_hp: '', email: '', divisi_id: '', jabatan_id: '',
  atasan_user_id: '', status_kerja: '', tanggal_gabung: '', akhir_percobaan: '',
  akhir_kontrak: '', nik: '', jenis_kelamin: '', tanggal_lahir: '', alamat: '',
  kontak_darurat_nama: '', kontak_darurat_hp: '', shift_bawaan: '',
};

const STATUS_KERJA = ['PROBATION', 'KONTRAK', 'TETAP', 'MAGANG'];
const ALASAN_KELUAR = ['RESIGN', 'KONTRAK_HABIS', 'PHK', 'LAINNYA'];

function labelAlasan(a: string): string {
  if (a === 'RESIGN') return 'Resign';
  if (a === 'KONTRAK_HABIS') return 'Kontrak habis';
  if (a === 'PHK') return 'PHK';
  if (a === 'LAINNYA') return 'Lainnya';
  return a;
}

function labelKolom(k: string): string {
  if (k === 'divisi') return 'Divisi';
  if (k === 'jabatan') return 'Jabatan';
  if (k === 'atasan') return 'Atasan';
  if (k === 'status_kerja') return 'Status kerja';
  return k;
}

function keForm(d: KaryawanDetail): FormKaryawan {
  return {
    ...FORM_AWAL,
    divisi_id: d.divisi ? String(d.divisi.id) : '',
    jabatan_id: d.jabatan ? String(d.jabatan.id) : '',
    atasan_user_id: d.atasan_user_id ?? '',
    status_kerja: d.status_kerja ?? '',
    tanggal_gabung: d.tanggal_gabung ?? '',
    akhir_percobaan: d.akhir_percobaan ?? '',
    akhir_kontrak: d.akhir_kontrak ?? '',
    nik: d.nik ?? '',
    jenis_kelamin: d.jenis_kelamin ?? '',
    tanggal_lahir: d.tanggal_lahir ?? '',
    alamat: d.alamat ?? '',
    kontak_darurat_nama: d.kontak_darurat_nama ?? '',
    kontak_darurat_hp: d.kontak_darurat_hp ?? '',
    shift_bawaan: d.shift_bawaan ?? '',
  };
}

// Empty string clears the field server-side (isi() maps '' to null), so
// every key is sent as-is; selects use '' for "none".
function keBody(form: FormKaryawan, tambahBaru: boolean): Record<string, string> {
  const body: Record<string, string> = {
    divisi_id: form.divisi_id,
    jabatan_id: form.jabatan_id,
    atasan_user_id: form.atasan_user_id,
    status_kerja: form.status_kerja,
    tanggal_gabung: form.tanggal_gabung,
    akhir_percobaan: form.akhir_percobaan,
    akhir_kontrak: form.akhir_kontrak,
    nik: form.nik.trim(),
    jenis_kelamin: form.jenis_kelamin,
    tanggal_lahir: form.tanggal_lahir,
    alamat: form.alamat.trim(),
    kontak_darurat_nama: form.kontak_darurat_nama.trim(),
    kontak_darurat_hp: form.kontak_darurat_hp.trim(),
    shift_bawaan: form.shift_bawaan,
  };
  if (tambahBaru) {
    body.nama = form.nama.trim();
    if (form.pin !== '') body.pin = form.pin;
    body.tim = form.tim.trim();
    body.no_hp = form.no_hp.trim();
    body.email = form.email.trim();
  }
  return body;
}

function MedanTeks({
  label, nilai, ubah, jenis, petunjuk,
}: {
  label: string; nilai: string; ubah: (v: string) => void; jenis?: string; petunjuk?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
      {label}
      <input
        type={jenis ?? 'text'}
        value={nilai}
        onChange={(e) => ubah(e.target.value)}
        placeholder={petunjuk}
        className="input-teks"
      />
    </label>
  );
}

function MedanPilih({
  label, nilai, ubah, pilihan,
}: {
  label: string; nilai: string; ubah: (v: string) => void; pilihan: Array<{ nilai: string; label: string }>;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
      {label}
      <select value={nilai} onChange={(e) => ubah(e.target.value)} className="input-teks">
        {pilihan.map((p) => (
          <option key={p.nilai === '' ? `kosong-${p.label}` : p.nilai} value={p.nilai}>{p.label}</option>
        ))}
      </select>
    </label>
  );
}

// Shared add/edit/adopt form: selects draw from the master lists; the
// current value stays selectable even when inactive server-side.
function IsiFormKaryawan({
  awal,
  bolehNama,
  tampilCalon,
  divisi,
  jabatan,
  shift,
  atasan,
  calon,
  calonId,
  pilihCalon,
  sibuk,
  salah,
  simpan,
  batal,
  labelSimpan,
}: {
  awal: FormKaryawan;
  bolehNama: boolean;
  tampilCalon: boolean;
  divisi: Divisi[];
  jabatan: JabatanResponse | undefined;
  shift: Shift[];
  atasan: Karyawan[];
  calon: CalonKaryawan[];
  calonId: string;
  pilihCalon: (id: string) => void;
  sibuk: boolean;
  salah: string;
  simpan: (form: FormKaryawan) => void;
  batal: () => void;
  labelSimpan: string;
}) {
  const [form, setForm] = useState<FormKaryawan>(awal);
  const atur = (k: keyof FormKaryawan) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const jabatanAktif = (jabatan?.jabatan ?? []).filter((j) => j.aktif);
  const shiftKerja = shift.filter((s) => s.aktif && !s.libur);

  return (
    <div className="flex flex-col gap-3">
      {tampilCalon && (
        <MedanPilih
          label="Calon karyawan"
          nilai={calonId}
          ubah={pilihCalon}
          pilihan={[{ nilai: '', label: 'Pilih orang' }, ...calon.map((c) => ({ nilai: c.user_id, label: `${c.nama}${c.tim !== '' ? ` (${c.tim})` : ''}` }))]}
        />
      )}
      {bolehNama && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <MedanTeks label="Nama lengkap" nilai={form.nama} ubah={atur('nama')} />
          <MedanTeks label="PIN (4-8 digit, opsional)" nilai={form.pin} ubah={atur('pin')} jenis="text" petunjuk="Kosong = 1111" />
          <MedanTeks label="Tim" nilai={form.tim} ubah={atur('tim')} />
          <MedanTeks label="No HP" nilai={form.no_hp} ubah={atur('no_hp')} jenis="tel" />
          <label className="flex flex-col gap-1 text-sm font-medium text-ink md:col-span-2">
            Email
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-teks" />
          </label>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <MedanPilih
          label="Divisi"
          nilai={form.divisi_id}
          ubah={atur('divisi_id')}
          pilihan={[{ nilai: '', label: 'Belum dipetakan' }, ...divisi.map((d) => ({ nilai: String(d.id), label: d.nama }))]}
        />
        <MedanPilih
          label="Jabatan"
          nilai={form.jabatan_id}
          ubah={atur('jabatan_id')}
          pilihan={[{ nilai: '', label: 'Belum dipetakan' }, ...jabatanAktif.map((j) => ({ nilai: String(j.id), label: `${j.nama}${j.level ? ` (${j.level})` : ''}` }))]}
        />
        <MedanPilih
          label="Atasan"
          nilai={form.atasan_user_id}
          ubah={atur('atasan_user_id')}
          pilihan={[{ nilai: '', label: 'Ikut Kepala Divisi' }, ...atasan.map((k) => ({ nilai: k.user_id, label: k.nama }))]}
        />
        <MedanPilih
          label="Shift bawaan"
          nilai={form.shift_bawaan}
          ubah={atur('shift_bawaan')}
          pilihan={[{ nilai: '', label: 'Ikut aturan lama' }, ...shiftKerja.map((s) => ({ nilai: s.kode, label: `${s.kode} (${s.mulai}-${s.selesai})` }))]}
        />
        <MedanPilih
          label="Status kerja"
          nilai={form.status_kerja}
          ubah={atur('status_kerja')}
          pilihan={[{ nilai: '', label: 'Belum diisi' }, ...STATUS_KERJA.map((s) => ({ nilai: s, label: s }))]}
        />
        <MedanTeks label="Tanggal gabung" nilai={form.tanggal_gabung} ubah={atur('tanggal_gabung')} jenis="date" />
        <MedanTeks label="Akhir percobaan" nilai={form.akhir_percobaan} ubah={atur('akhir_percobaan')} jenis="date" />
        <MedanTeks label="Akhir kontrak" nilai={form.akhir_kontrak} ubah={atur('akhir_kontrak')} jenis="date" />
        <MedanTeks label="NIK (16 angka)" nilai={form.nik} ubah={atur('nik')} jenis="text" />
        <MedanPilih
          label="Jenis kelamin"
          nilai={form.jenis_kelamin}
          ubah={atur('jenis_kelamin')}
          pilihan={[{ nilai: '', label: 'Belum diisi' }, { nilai: 'L', label: 'Laki-laki' }, { nilai: 'P', label: 'Perempuan' }]}
        />
        <MedanTeks label="Tanggal lahir" nilai={form.tanggal_lahir} ubah={atur('tanggal_lahir')} jenis="date" />
        <label className="flex flex-col gap-1 text-sm font-medium text-ink md:col-span-2">
          Alamat
          <textarea value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} rows={2} className="input-teks" />
        </label>
        <MedanTeks label="Nama kontak darurat" nilai={form.kontak_darurat_nama} ubah={atur('kontak_darurat_nama')} />
        <MedanTeks label="HP kontak darurat" nilai={form.kontak_darurat_hp} ubah={atur('kontak_darurat_hp')} jenis="tel" />
      </div>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => simpan(form)} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : labelSimpan}
        </button>
        <button type="button" onClick={batal} className="btn btn-sekunder">
          Batal
        </button>
      </div>
    </div>
  );
}

function BarisData({ label, nilai }: { label: string; nilai: string }) {
  if (nilai === '') return null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="shrink-0 text-sm text-steel">{label}</dt>
      <dd className="text-right text-sm font-medium text-ink">{nilai}</dd>
    </div>
  );
}

export function Karyawan() {
  // Deep link from the org chart (/kelola/karyawan/:userId) selects the
  // person directly; the plain route starts on the list.
  const { userId } = useParams();
  const navigasi = useNavigate();
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const [status, setStatus] = useState<StatusFilter>('aktif');
  const [divisiFilter, setDivisiFilter] = useState('');
  const [cari, setCari] = useState('');
  const [q, setQ] = useState('');
  const [pilih, setPilih] = useState('');
  useEffect(() => {
    if (userId !== undefined && userId !== '') setPilih(userId);
  }, [userId]);
  const [lembar, setLembar] = useState<'tambah' | 'jadikan' | 'ubah' | 'keluar' | null>(null);  const [calonId, setCalonId] = useState('');
  const [berlakuDari, setBerlakuDari] = useState('');
  const [catatan, setCatatan] = useState('');
  const [tglKeluar, setTglKeluar] = useState('');
  const [alasanKeluar, setAlasanKeluar] = useState('RESIGN');
  const [catatanKeluar, setCatatanKeluar] = useState('');
  const [bentrok, setBentrok] = useState<Array<{ user_id: string; nama: string }>>([]);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [peringatan, setPeringatan] = useState<string[]>([]);
  const [sibuk, setSibuk] = useState(false);

  // Search hits the server; debounce keystrokes so each pause sends one
  // request instead of one per letter.
  useEffect(() => {
    const t = window.setTimeout(() => setQ(cari.trim()), 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  const param = new URLSearchParams({ status });
  if (divisiFilter !== '') param.set('divisi', divisiFilter);
  if (q !== '') param.set('q', q);
  const daftar = useQueryAman(['kelola-karyawan', status, divisiFilter, q], () =>
    klien.get<Karyawan[]>(`/hris/kelola/karyawan?${param.toString()}`),
  );
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const jabatan = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'));
  const shift = useQueryAman(['kelola-shift'], () => klien.get<Shift[]>('/hris/kelola/shift'));
  const calon = useQueryAman(['kelola-karyawan-calon'], () => klien.get<CalonKaryawan[]>('/hris/kelola/karyawan-calon'), {
    enabled: bolehTulis,
  });
  const detail = useQueryAman(['kelola-karyawan-detail', pilih], () => klien.get<KaryawanDetail>(`/hris/kelola/karyawan/${pilih}`), {
    enabled: pilih !== '',
  });

  const muatUlang = () => {
    void daftar.refetch();
    if (pilih !== '') void detail.refetch();
  };

  const tutup = () => {
    setLembar(null);
    setSalah('');
    setBentrok([]);
  };

  const catatHasil = (hasil: HasilTulis, pesan: string) => {
    setPeringatan(hasil.peringatan ?? []);
    setOk(pesan);
    tutup();
    muatUlang();
  };

  const galatTulis = (e: unknown, baku: string, aksi409: () => void) => {
    // masih_punya_bawahan carries the handover list; version conflicts ask
    // for a reload; other 409s already explain their blocker.
    if (e instanceof ApiError && (e.status === 409 || e.code === 'conflict')) {
      const det = (e.details ?? {}) as { bawahan?: Array<{ user_id: string; nama: string }> };
      if (Array.isArray(det.bawahan) && det.bawahan.length > 0) {
        setBentrok(det.bawahan);
        setSalah(e.message);
        return;
      }
      if (e.code === 'conflict') {
        setSalah(`${e.message} Muat ulang lalu coba lagi.`);
        aksi409();
        return;
      }
    }
    setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : baku);
  };

  const validPin = (pin: string): boolean => pin === '' || /^\d{4,8}$/.test(pin);

  const simpanTambah = async (form: FormKaryawan) => {
    if (form.nama.trim() === '') {
      setSalah('Isi nama lengkap.');
      return;
    }
    if (!validPin(form.pin)) {
      setSalah('PIN harus 4-8 digit angka.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await klien.post<HasilTulis>('/hris/kelola/karyawan', keBody(form, true));
      setPilih(hasil.user_id);
      catatHasil(hasil, 'Karyawan tersimpan.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menambah karyawan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanJadikan = async (form: FormKaryawan) => {
    if (calonId === '') {
      setSalah('Pilih calon karyawan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await klien.post<HasilTulis>(`/hris/kelola/karyawan/${calonId}/jadikan`, keBody(form, false));
      setPilih(hasil.user_id);
      setCalonId('');
      catatHasil(hasil, 'Karyawan tersimpan.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menjadikan karyawan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanUbah = async (form: FormKaryawan) => {
    if (pilih === '' || !detail.data) return;
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await klien.patch<HasilTulis>(`/hris/kelola/karyawan/${pilih}`, {
        ...keBody(form, false),
        berubah: detail.data.berubah,
        ...(berlakuDari !== '' ? { berlaku_dari: berlakuDari } : {}),
        ...(catatan.trim() !== '' ? { catatan: catatan.trim() } : {}),
      });
      catatHasil(hasil, 'Perubahan tersimpan.');
    } catch (e) {
      galatTulis(e, 'Gagal menyimpan perubahan.', muatUlang);
    } finally {
      setSibuk(false);
    }
  };

  const simpanKeluar = async () => {
    if (pilih === '' || !detail.data) return;
    if (tglKeluar === '') {
      setSalah('Isi tanggal keluar.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await klien.post<HasilTulis>(`/hris/kelola/karyawan/${pilih}/keluar`, {
        tanggal: tglKeluar,
        alasan: alasanKeluar,
        ...(catatanKeluar.trim() !== '' ? { catatan: catatanKeluar.trim() } : {}),
        berubah: detail.data.berubah,
      });
      catatHasil(hasil, 'Karyawan dicatat keluar.');
    } catch (e) {
      galatTulis(e, 'Gagal mencatat keluar.', muatUlang);
    } finally {
      setSibuk(false);
    }
  };

  const batalKeluar = async () => {
    if (pilih === '') return;
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await klien.post<HasilTulis>(`/hris/kelola/karyawan/${pilih}/batal-keluar`, {});
      catatHasil(hasil, 'Status keluar dibatalkan.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    } finally {
      setSibuk(false);
    }
  };

  const baris = daftar.data ?? [];
  const d = detail.data;
  const memuat = daftar.isPending || today.isPending;
  const gagal = daftar.isError || today.isError;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Karyawan</h1>
        {bolehTulis && (
          <div className="flex gap-2">
            <button type="button" onClick={() => { setSalah(''); setOk(''); setCalonId(''); setLembar('jadikan'); }} className="btn btn-sekunder">
              Jadikan
            </button>
            <button type="button" onClick={() => { setSalah(''); setOk(''); setLembar('tambah'); }} className="btn btn-primer">
              Tambah
            </button>
          </div>
        )}
      </div>
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {peringatan.length > 0 && (
        <div role="status" className="kartu">
          {peringatan.map((p) => (
            <p key={p} className="text-sm text-ink">{p}</p>
          ))}
        </div>
      )}

      {pilih === '' ? (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-[12rem_12rem_1fr] md:items-end">
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className="input-teks">
                <option value="aktif">Aktif</option>
                <option value="keluar">Keluar</option>
                <option value="semua">Semua</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Divisi
              <select value={divisiFilter} onChange={(e) => setDivisiFilter(e.target.value)} className="input-teks">
                <option value="">Semua divisi</option>
                {(divisi.data ?? []).map((dv) => (
                  <option key={dv.id} value={String(dv.id)}>{dv.nama}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink max-md:col-span-2">
              Cari nama atau jabatan
              <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Ketik nama" className="input-teks" />
            </label>
          </div>

          {memuat || gagal ? (
            <StatusAsync
              status={memuat ? 'memuat' : 'gagal'}
              kosong={false}
              salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat karyawan.') : ''}
              cobaLagi={() => daftar.refetch()}
              offline={!navigator.onLine}
            >{() => null}</StatusAsync>
          ) : baris.length === 0 ? (
            <p role="status" className="kartu text-sm text-steel">Belum ada karyawan yang cocok.</p>
          ) : (
            <>
              {/* Desktop table: the deciding scan is across people, so rows
                  stay dense and sortable by nothing but name from the API. */}
              <div className="kartu hidden overflow-x-auto p-0 md:block">
                <table className="w-full min-w-[52rem] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-hairline-soft text-left text-xs text-steel">
                      <th scope="col" className="px-3 py-2 font-medium">Nama</th>
                      <th scope="col" className="px-3 py-2 font-medium">Divisi</th>
                      <th scope="col" className="px-3 py-2 font-medium">Jabatan</th>
                      <th scope="col" className="px-3 py-2 font-medium">Status</th>
                      <th scope="col" className="px-3 py-2 font-medium">Tgl gabung</th>
                      <th scope="col" className="px-3 py-2 font-medium">Akhir kontrak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {baris.map((k) => (
                      <tr key={k.user_id} className="border-b border-hairline-soft last:border-0">
                        <td className="px-3 py-2">
                          <button type="button" onClick={() => setPilih(k.user_id)} className="tautan text-left font-medium">
                            {k.nama}
                          </button>
                          {k.divisi_impor != null && k.divisi_impor !== '' && (
                            <p className="text-xs text-steel">Divisi impor: {k.divisi_impor} (belum dipetakan)</p>
                          )}
                          {k.jabatan_impor != null && k.jabatan_impor !== '' && (
                            <p className="text-xs text-steel">Jabatan impor: {k.jabatan_impor} (belum dipetakan)</p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-ink">{k.divisi?.nama ?? '-'}</td>
                        <td className="px-3 py-2 text-ink">{k.jabatan ? `${k.jabatan.nama}${k.jabatan.level ? ` (${k.jabatan.level})` : ''}` : '-'}</td>
                        <td className="px-3 py-2 text-ink">{k.status_kerja}</td>
                        <td className="px-3 py-2 text-ink">{k.tanggal_gabung ?? '-'}</td>
                        <td className="px-3 py-2 text-ink">{k.akhir_kontrak ?? '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Phone cards: one person per card with a full-width opener. */}
              <ul className="flex flex-col gap-2 md:hidden">
                {baris.map((k) => (
                  <li key={k.user_id} className="kartu">
                    <p className="text-sm font-semibold text-ink">{k.nama}</p>
                    <p className="mt-0.5 text-xs text-steel">
                      {[k.divisi?.nama, k.jabatan ? `${k.jabatan.nama}${k.jabatan.level ? ` (${k.jabatan.level})` : ''}` : '', k.status_kerja].filter((v) => v !== '').join(' · ')}
                    </p>
                    {k.divisi_impor != null && k.divisi_impor !== '' && (
                      <p className="mt-0.5 text-xs text-steel">Divisi impor: {k.divisi_impor} (belum dipetakan)</p>
                    )}
                    {k.jabatan_impor != null && k.jabatan_impor !== '' && (
                      <p className="mt-0.5 text-xs text-steel">Jabatan impor: {k.jabatan_impor} (belum dipetakan)</p>
                    )}
                    <button type="button" onClick={() => setPilih(k.user_id)} className="btn btn-sekunder mt-2 w-full">
                      Buka
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-4">
          <button type="button" onClick={() => { setPilih(''); navigasi('/kelola/karyawan'); setSalah(''); setOk(''); }} className="tautan self-start text-sm">
            Kembali ke daftar
          </button>
          {detail.isPending || detail.isError ? (
            <StatusAsync
              status={detail.isPending ? 'memuat' : 'gagal'}
              kosong={false}
              salah={detail.error ? pesanError((detail.error as { code?: string }).code ?? '', 'Gagal memuat detail.') : ''}
              cobaLagi={() => detail.refetch()}
              offline={!navigator.onLine}
            >{() => null}</StatusAsync>
          ) : !d ? (
            <p role="status" className="kartu text-sm text-steel">Data tidak ditemukan.</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-medium tracking-tight text-ink">{d.nama}</h2>
                {bolehTulis && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setSalah(''); setOk(''); setBerlakuDari(''); setCatatan(''); setLembar('ubah'); }} className="btn btn-sekunder">
                      Ubah
                    </button>
                    {d.tanggal_keluar == null ? (
                      <button type="button" onClick={() => { setSalah(''); setOk(''); setTglKeluar(''); setCatatanKeluar(''); setAlasanKeluar('RESIGN'); setBentrok([]); setLembar('keluar'); }} className="btn btn-sekunder text-coral-dark">
                        Keluar
                      </button>
                    ) : (
                      <button type="button" onClick={() => void batalKeluar()} disabled={sibuk} className="btn btn-primer disabled:opacity-60">
                        {sibuk ? 'Memproses…' : 'Batal keluar'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <section aria-label="Data kerja" className="kartu">
                <dl className="divide-y divide-hairline-soft">
                  <BarisData label="Divisi" nilai={d.divisi ? `${d.divisi.nama} (${d.divisi.jenis})` : (d.divisi_impor ?? '') !== '' ? `Impor: ${d.divisi_impor} (belum dipetakan)` : ''} />
                  <BarisData label="Jabatan" nilai={d.jabatan ? `${d.jabatan.nama}${d.jabatan.level ? ` (${d.jabatan.level})` : ''}` : (d.jabatan_impor ?? '') !== '' ? `Impor: ${d.jabatan_impor} (belum dipetakan)` : ''} />
                  <BarisData label="Atasan" nilai={d.atasan ? `${d.atasan.nama}${d.atasan.otomatis ? ' (otomatis)' : ''}` : ''} />
                  <BarisData label="Status kerja" nilai={d.status_kerja} />
                  <BarisData label="Shift bawaan" nilai={d.shift_bawaan ?? ''} />
                  <BarisData label="Tim" nilai={d.tim} />
                  <BarisData label="Tanggal gabung" nilai={d.tanggal_gabung ?? ''} />
                  <BarisData label="Akhir percobaan" nilai={d.akhir_percobaan ?? ''} />
                  <BarisData label="Akhir kontrak" nilai={d.akhir_kontrak ?? ''} />
                  {d.tanggal_keluar != null && (
                    <>
                      <BarisData label="Tanggal keluar" nilai={d.tanggal_keluar} />
                      <BarisData label="Alasan keluar" nilai={d.alasan_keluar != null ? labelAlasan(d.alasan_keluar) : ''} />
                      <BarisData label="Catatan keluar" nilai={d.catatan_keluar ?? ''} />
                    </>
                  )}
                </dl>
              </section>

              {(d.nik != null || d.no_hp != null || d.email != null) && (
                <section aria-label="Data pribadi" className="kartu">
                  <h3 className="text-base font-medium tracking-tight text-ink">Data pribadi</h3>
                  <dl className="mt-1 divide-y divide-hairline-soft">
                    <BarisData label="NIK" nilai={d.nik ?? ''} />
                    <BarisData label="Jenis kelamin" nilai={d.jenis_kelamin === 'L' ? 'Laki-laki' : d.jenis_kelamin === 'P' ? 'Perempuan' : ''} />
                    <BarisData label="Tanggal lahir" nilai={d.tanggal_lahir ?? ''} />
                    <BarisData label="Alamat" nilai={d.alamat ?? ''} />
                    <BarisData label="Kontak darurat" nilai={[d.kontak_darurat_nama ?? '', d.kontak_darurat_hp ?? ''].filter((v) => v !== '').join(' · ')} />
                    <BarisData label="No HP" nilai={d.no_hp ?? ''} />
                    <BarisData label="Email" nilai={d.email ?? ''} />
                  </dl>
                </section>
              )}

              {d.bawahan.length > 0 && (
                <section aria-label="Bawahan" className="kartu">
                  <h3 className="text-base font-medium tracking-tight text-ink">Bawahan ({d.bawahan.length})</h3>
                  <ul className="mt-2 flex flex-col gap-1">
                    {d.bawahan.map((b) => (
                      <li key={b.user_id}>
                        <button type="button" onClick={() => { setPilih(b.user_id); navigasi(`/kelola/karyawan/${b.user_id}`); setSalah(''); setOk(''); }} className="tautan text-sm">
                          {b.nama}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section aria-label="Riwayat" className="kartu">
                <h3 className="text-base font-medium tracking-tight text-ink">Riwayat</h3>
                {d.riwayat.length === 0 ? (
                  <p className="mt-1 text-sm text-steel">Belum ada perubahan tercatat.</p>
                ) : (
                  <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
                    {d.riwayat.map((r, i) => (
                      <li key={`${r.berlaku_dari}-${r.kolom}-${i}`} className="py-2 first:pt-0 last:pb-0">
                        <p className="text-sm font-medium text-ink">
                          {labelKolom(r.kolom)}: {r.dari ?? '-'} menjadi {r.ke ?? '-'}
                        </p>
                        <p className="mt-0.5 text-xs text-steel">
                          Berlaku {r.berlaku_dari} · oleh {r.oleh}{r.catatan != null && r.catatan !== '' ? ` · ${r.catatan}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      )}

      <LembarBawah terbuka={lembar === 'tambah'} tutup={tutup} judul="Tambah karyawan">
        <IsiFormKaryawan
          key="tambah"
          awal={FORM_AWAL}
          bolehNama
          tampilCalon={false}
          divisi={divisi.data ?? []}
          jabatan={jabatan.data}
          shift={shift.data ?? []}
          atasan={baris}
          calon={[]}
          calonId=""
          pilihCalon={() => {}}
          sibuk={sibuk}
          salah={salah}
          simpan={(f) => void simpanTambah(f)}
          batal={tutup}
          labelSimpan="Simpan karyawan"
        />
      </LembarBawah>

      <LembarBawah terbuka={lembar === 'jadikan'} tutup={tutup} judul="Jadikan karyawan">
        <IsiFormKaryawan
          key="jadikan"
          awal={FORM_AWAL}
          bolehNama={false}
          tampilCalon
          divisi={divisi.data ?? []}
          jabatan={jabatan.data}
          shift={shift.data ?? []}
          atasan={baris}
          calon={calon.data ?? []}
          calonId={calonId}
          pilihCalon={setCalonId}
          sibuk={sibuk}
          salah={salah}
          simpan={(f) => void simpanJadikan(f)}
          batal={tutup}
          labelSimpan="Jadikan karyawan"
        />
      </LembarBawah>

      {d && (
        <LembarBawah terbuka={lembar === 'ubah'} tutup={tutup} judul={`Ubah ${d.nama}`}>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                Berlaku dari (opsional)
                <input type="date" value={berlakuDari} onChange={(e) => setBerlakuDari(e.target.value)} className="input-teks" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                Catatan (opsional)
                <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Alasan perubahan" className="input-teks" />
              </label>
            </div>
            <IsiFormKaryawan
              key={`ubah-${d.user_id}-${d.berubah}`}
              awal={keForm(d)}
              bolehNama={false}
              tampilCalon={false}
              divisi={divisi.data ?? []}
              jabatan={jabatan.data}
              shift={shift.data ?? []}
              atasan={baris.filter((k) => k.user_id !== d.user_id)}
              calon={[]}
              calonId=""
              pilihCalon={() => {}}
              sibuk={sibuk}
              salah={salah}
              simpan={(f) => void simpanUbah(f)}
              batal={tutup}
              labelSimpan="Simpan perubahan"
            />
          </div>
        </LembarBawah>
      )}

      {d && (
        <LembarBawah terbuka={lembar === 'keluar'} tutup={tutup} judul={`Keluarkan ${d.nama}`}>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Tanggal keluar
              <input type="date" value={tglKeluar} onChange={(e) => setTglKeluar(e.target.value)} className="input-teks" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Alasan
              <select value={alasanKeluar} onChange={(e) => setAlasanKeluar(e.target.value)} className="input-teks">
                {ALASAN_KELUAR.map((a) => (
                  <option key={a} value={a}>{labelAlasan(a)}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Catatan (opsional)
              <input value={catatanKeluar} onChange={(e) => setCatatanKeluar(e.target.value)} className="input-teks" />
            </label>
            {bentrok.length > 0 && (
              <div role="alert" className="kartu">
                <p className="text-sm font-medium text-ink">Pindahkan dulu bawahan ke atasan lain:</p>
                <ul className="mt-2 flex flex-col gap-1">
                  {bentrok.map((b) => (
                    <li key={b.user_id}>
                      <button
                        type="button"
                        onClick={() => { tutup(); setPilih(b.user_id); navigasi(`/kelola/karyawan/${b.user_id}`); }}
                        className="tautan text-sm"
                      >
                        {b.nama}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => void simpanKeluar()} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
                {sibuk ? 'Menyimpan…' : 'Catat keluar'}
              </button>
              <button type="button" onClick={tutup} className="btn btn-sekunder">
                Batal
              </button>
            </div>
          </div>
        </LembarBawah>
      )}
    </div>
  );
}
