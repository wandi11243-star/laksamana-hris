import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CaretRight, Check } from '@phosphor-icons/react';
import {
  pesanError,
  type CalonKaryawan,
  type Divisi,
  type JabatanResponse,
  type Karyawan,
  type KaryawanDetail,
  type Shift,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { cn } from '@/lib/utils';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { inisial } from '../organisasi/warna';
import { hariIniWib, KUNCI_KARYAWAN } from './kontrak';

// Tambah karyawan (mockup 04): one wizard replaces "Jadikan karyawan" and
// "Tambah". Step 1 picks the account source (an Office account that is not
// an employee yet, or a new account), step 2 the job, step 3 the personal
// data, which may be left for later. The summary shows everything before
// one save; the profile opens afterwards.

type Sumber = 'ada' | 'baru';

interface Isian {
  nama: string;
  no_hp: string;
  email: string;
  pin: string;
  tim: string;
  divisi_id: string;
  jabatan_id: string;
  atasan_user_id: string;
  status_kerja: string;
  tanggal_gabung: string;
  akhir_percobaan: string;
  akhir_kontrak: string;
  shift_bawaan: string;
  nik: string;
  jenis_kelamin: string;
  tanggal_lahir: string;
  alamat: string;
  kontak_darurat_nama: string;
  kontak_darurat_hp: string;
}

const KOSONG: Isian = {
  nama: '', no_hp: '', email: '', pin: '', tim: '', divisi_id: '', jabatan_id: '', atasan_user_id: '',
  status_kerja: 'PROBATION', tanggal_gabung: '', akhir_percobaan: '', akhir_kontrak: '', shift_bawaan: '',
  nik: '', jenis_kelamin: '', tanggal_lahir: '', alamat: '', kontak_darurat_nama: '', kontak_darurat_hp: '',
};

const LANGKAH = ['Akun', 'Pekerjaan', 'Data pribadi'] as const;
const STATUS_KERJA = [
  { nilai: 'PROBATION', label: 'Percobaan' },
  { nilai: 'KONTRAK', label: 'Kontrak' },
  { nilai: 'TETAP', label: 'Tetap' },
  { nilai: 'MAGANG', label: 'Magang' },
];

function Stepper({ aktif }: { aktif: number }) {
  return (
    <ol aria-label="Langkah" className="flex items-center gap-2">
      {LANGKAH.map((l, i) => {
        const selesai = i < aktif;
        const kini = i === aktif;
        return (
          <li key={l} aria-current={kini ? 'step' : undefined} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                'grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold',
                kini ? 'bg-brand-yellow text-ink' : selesai ? 'bg-ink text-on-primary' : 'bg-surface text-slate',
              )}
            >
              {selesai ? <Check size={16} weight="bold" aria-hidden /> : i + 1}
            </span>
            <span className={cn('text-sm', kini ? 'font-semibold text-ink' : 'text-slate')}>{l}</span>
            {i < LANGKAH.length - 1 && <span aria-hidden className="mx-2 h-px flex-1 bg-hairline" />}
          </li>
        );
      })}
    </ol>
  );
}

function Ringkas({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <dt className="text-slate">{label}</dt>
      <dd className="text-right font-medium text-ink">{nilai || 'Belum diisi'}</dd>
    </div>
  );
}

export function TambahKaryawan() {
  const navigasi = useNavigate();
  const qc = useQueryClient();
  const [langkah, setLangkah] = useState(0);
  const [sumber, setSumber] = useState<Sumber>('ada');
  const [calonId, setCalonId] = useState('');
  const [cariCalon, setCariCalon] = useState('');
  const [isi, setIsi] = useState<Isian>(() => ({ ...KOSONG, tanggal_gabung: hariIniWib() }));
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [hasilSimpan, setHasilSimpan] = useState<{ userId: string; peringatan: string[] } | null>(null);

  const calon = useQueryAman(['kelola-karyawan-calon'], () => klien.get<CalonKaryawan[]>('/hris/kelola/karyawan-calon'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const jabatan = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'));
  const shift = useQueryAman(['kelola-shift'], () => klien.get<Shift[]>('/hris/kelola/shift'));
  const karyawan = useQueryAman([...KUNCI_KARYAWAN.daftar, 'aktif', '', ''], () =>
    klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'));

  const atur = (k: keyof Isian) => (v: string) => setIsi((f) => ({ ...f, [k]: v }));
  const kotor = calonId !== '' || JSON.stringify({ ...isi, tanggal_gabung: '' }) !== JSON.stringify({ ...KOSONG });
  const keluar = () => navigasi('/kelola/karyawan');
  const cegah = useTanyaBuang(true, kotor, sibuk, keluar);

  const calonTampil = useMemo(() => {
    const q = cariCalon.trim().toLowerCase();
    return (calon.data ?? []).filter((c) => q === '' || `${c.nama} ${c.tim}`.toLowerCase().includes(q)).slice(0, 30);
  }, [calon.data, cariCalon]);
  const calonPilih = (calon.data ?? []).find((c) => c.user_id === calonId) ?? null;
  const divisiPilih = (divisi.data ?? []).find((d) => String(d.id) === isi.divisi_id) ?? null;
  const kantor = divisiPilih?.jenis === 'kantor';
  const jabatanPilihan = (jabatan.data?.jabatan ?? []).filter(
    (j) => j.aktif && (j.divisi_id === null || isi.divisi_id === '' || String(j.divisi_id) === isi.divisi_id),
  );
  const namaAkun = sumber === 'ada' ? calonPilih?.nama ?? '' : isi.nama.trim();

  const cekLangkah = (): string => {
    if (langkah === 0) {
      if (sumber === 'ada' && calonId === '') return 'Pilih akun Office yang akan dijadikan karyawan.';
      if (sumber === 'baru' && isi.nama.trim() === '') return 'Isi nama lengkap.';
      if (sumber === 'baru' && isi.pin !== '' && !/^\d{4,8}$/.test(isi.pin)) return 'PIN harus 4 sampai 8 angka.';
    }
    if (langkah === 1 && isi.divisi_id === '') return 'Pilih divisi.';
    return '';
  };

  const lanjut = () => {
    const pesan = cekLangkah();
    setSalah(pesan);
    if (pesan === '') setLangkah((l) => Math.min(LANGKAH.length, l + 1));
  };

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    const body: Record<string, string> = {
      divisi_id: isi.divisi_id,
      jabatan_id: isi.jabatan_id,
      atasan_user_id: isi.atasan_user_id,
      status_kerja: isi.status_kerja,
      tanggal_gabung: isi.tanggal_gabung,
      akhir_percobaan: isi.akhir_percobaan,
      akhir_kontrak: isi.akhir_kontrak,
      shift_bawaan: kantor ? isi.shift_bawaan : '',
      nik: isi.nik.trim(),
      jenis_kelamin: isi.jenis_kelamin,
      tanggal_lahir: isi.tanggal_lahir,
      alamat: isi.alamat.trim(),
      kontak_darurat_nama: isi.kontak_darurat_nama.trim(),
      kontak_darurat_hp: isi.kontak_darurat_hp.trim(),
    };
    try {
      const hasil = sumber === 'ada'
        ? await klien.post<KaryawanDetail & { peringatan?: string[] }>(`/hris/kelola/karyawan/${calonId}/jadikan`, body)
        : await klien.post<KaryawanDetail & { peringatan?: string[] }>('/hris/kelola/karyawan', {
          ...body,
          nama: isi.nama.trim(),
          no_hp: isi.no_hp.trim(),
          email: isi.email.trim(),
          tim: isi.tim.trim(),
          ...(isi.pin !== '' ? { pin: isi.pin } : {}),
        });
      void qc.invalidateQueries({ queryKey: [...KUNCI_KARYAWAN.daftar] });
      void qc.invalidateQueries({ queryKey: ['kelola-struktur'] });
      void qc.invalidateQueries({ queryKey: ['kelola-karyawan-calon'] });
      // Server warnings (e.g. the Office account mirror failed) must be read
      // before leaving; without any, the profile opens straight away.
      if ((hasil.peringatan ?? []).length > 0) setHasilSimpan({ userId: hasil.user_id, peringatan: hasil.peringatan ?? [] });
      else navigasi(`/kelola/karyawan/${hasil.user_id}`);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan karyawan.');
    } finally {
      setSibuk(false);
    }
  };

  const ringkasan = langkah === LANGKAH.length;

  if (hasilSimpan !== null) {
    return (
      <div className={cn(cardVariants(), 'flex max-w-2xl flex-col gap-3')}>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Karyawan tersimpan.</h1>
        <ul role="status" className="flex flex-col gap-1 rounded-xl bg-yellow-light p-3 text-sm text-ink">
          {hasilSimpan.peringatan.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="self-start">
            <Link to={`/kelola/karyawan/${hasilSimpan.userId}`}>Buka profil</Link>
          </Button>
          <Button variant="outline" asChild className="self-start">
            <Link to={`/kelola/payroll/struktur?id=${encodeURIComponent(hasilSimpan.userId)}`}>Lanjut isi gaji</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/kelola/karyawan" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink">
            <ArrowLeft size={16} aria-hidden />
            Karyawan
          </Link>
          <h1 className="text-[28px] font-medium tracking-tight text-ink">Tambah karyawan</h1>
        </div>
        <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>Batal</Button>
      </div>
      {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

      <Stepper aktif={Math.min(langkah, LANGKAH.length - 1) + (ringkasan ? 1 : 0)} />

      <section aria-labelledby="judul-langkah" className="flex flex-col gap-4">
        {langkah === 0 && (
          <>
            <div>
              <h2 id="judul-langkah" className="text-[22px] font-medium tracking-tight text-ink">Pilih sumber akun</h2>
              <p className="mt-1 text-sm text-slate">Pakai akun Office yang sudah ada, atau buat akun baru.</p>
            </div>
            <div role="radiogroup" aria-label="Sumber akun" className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {([
                ['ada', 'Pakai akun Office yang sudah ada', 'Untuk orang yang sudah punya akun Office tapi belum tercatat sebagai karyawan.'],
                ['baru', 'Buat akun baru', 'Isi nama, HP, dan email. Akun Office dibuat sekaligus.'],
              ] as const).map(([nilai, judul, teks]) => (
                <button
                  key={nilai}
                  type="button"
                  role="radio"
                  aria-checked={sumber === nilai}
                  onClick={() => {
                    setSumber(nilai);
                    setSalah('');
                  }}
                  className={cn(
                    'baris-tekan flex items-start gap-3 rounded-2xl border p-4 text-left',
                    sumber === nilai ? 'border-yellow-deep bg-yellow-light' : 'border-hairline bg-canvas hover:bg-surface',
                  )}
                >
                  <span aria-hidden className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2', sumber === nilai ? 'border-ink' : 'border-stone')}>
                    {sumber === nilai && <span className="size-2.5 rounded-full bg-ink" />}
                  </span>
                  <span>
                    <span className="block text-base font-semibold text-ink">{judul}</span>
                    <span className="block text-sm text-slate">{teks}</span>
                  </span>
                </button>
              ))}
            </div>

            {sumber === 'ada' ? (
              <div className={cn(cardVariants(), 'flex flex-col gap-3')}>
                <Label>
                  Cari akun Office
                  <Input value={cariCalon} onChange={(e) => setCariCalon(e.target.value)} placeholder="Ketik nama" />
                </Label>
                {calon.isPending ? (
                  <p role="status" className="text-sm text-steel">Memuat akun…</p>
                ) : calon.isError ? (
                  <p role="alert" className="text-sm text-coral-dark">Daftar akun belum dapat dimuat.</p>
                ) : calonTampil.length === 0 ? (
                  <p role="status" className="text-sm text-steel">Tidak ada akun yang belum menjadi karyawan dengan nama itu.</p>
                ) : (
                  <ul role="radiogroup" aria-label="Akun Office" className="flex max-h-80 flex-col gap-1 overflow-y-auto">
                    {calonTampil.map((c) => (
                      <li key={c.user_id}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={calonId === c.user_id}
                          onClick={() => setCalonId(c.user_id)}
                          className={cn(
                            'baris-tekan flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left',
                            calonId === c.user_id ? 'bg-yellow-light' : 'hover:bg-surface',
                          )}
                        >
                          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-xs font-semibold text-ink">
                            {inisial(c.nama)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-ink">{c.nama}</span>
                            {c.tim !== '' && <span className="block truncate text-xs text-steel">{c.tim}</span>}
                          </span>
                          {calonId === c.user_id && <span className="text-sm font-medium text-ink">Dipilih</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-steel">Hanya akun yang belum menjadi karyawan yang ditampilkan.</p>
              </div>
            ) : (
              <div className={cn(cardVariants(), 'grid grid-cols-1 gap-3 md:grid-cols-2')}>
                <Label>
                  Nama lengkap
                  <Input value={isi.nama} onChange={(e) => atur('nama')(e.target.value)} />
                </Label>
                <Label>
                  No HP
                  <Input type="tel" value={isi.no_hp} onChange={(e) => atur('no_hp')(e.target.value)} />
                </Label>
                <Label>
                  Email
                  <Input type="email" value={isi.email} onChange={(e) => atur('email')(e.target.value)} />
                </Label>
                <Label>
                  PIN masuk (opsional)
                  <Input inputMode="numeric" value={isi.pin} onChange={(e) => atur('pin')(e.target.value)} placeholder="Kosong berarti 1111" />
                </Label>
                <Label className="md:col-span-2">
                  Tim (opsional)
                  <Input value={isi.tim} onChange={(e) => atur('tim')(e.target.value)} placeholder="Contoh: bar" />
                  <span className="text-xs text-steel">Menentukan modul Office yang terbuka untuk akun baru ini.</span>
                </Label>
              </div>
            )}
          </>
        )}

        {langkah === 1 && (
          <>
            <h2 id="judul-langkah" className="text-[22px] font-medium tracking-tight text-ink">Pekerjaan</h2>
            <div className={cn(cardVariants(), 'grid grid-cols-1 gap-3 md:grid-cols-2')}>
              <Label>
                Divisi
                <NativeSelect value={isi.divisi_id} onChange={(e) => setIsi((f) => ({ ...f, divisi_id: e.target.value, jabatan_id: '' }))}>
                  <option value="">Pilih divisi</option>
                  {(divisi.data ?? []).filter((d) => d.aktif).map((d) => (
                    <option key={d.id} value={String(d.id)}>{d.nama}</option>
                  ))}
                </NativeSelect>
              </Label>
              <Label>
                Jabatan
                <NativeSelect value={isi.jabatan_id} onChange={(e) => atur('jabatan_id')(e.target.value)}>
                  <option value="">Pilih jabatan</option>
                  {jabatanPilihan.map((j) => (
                    <option key={j.id} value={String(j.id)}>{j.nama}{j.level ? ` (${j.level})` : ''}</option>
                  ))}
                </NativeSelect>
              </Label>
              <Label>
                Atasan
                <NativeSelect value={isi.atasan_user_id} onChange={(e) => atur('atasan_user_id')(e.target.value)}>
                  <option value="">Otomatis dari kepala divisi</option>
                  {(karyawan.data ?? []).map((k) => (
                    <option key={k.user_id} value={k.user_id}>{k.nama}</option>
                  ))}
                </NativeSelect>
              </Label>
              <Label>
                Status kerja
                <NativeSelect value={isi.status_kerja} onChange={(e) => atur('status_kerja')(e.target.value)}>
                  {STATUS_KERJA.map((s) => (
                    <option key={s.nilai} value={s.nilai}>{s.label}</option>
                  ))}
                </NativeSelect>
              </Label>
              <Label>
                Tanggal gabung
                <Input type="date" value={isi.tanggal_gabung} onChange={(e) => atur('tanggal_gabung')(e.target.value)} />
              </Label>
              <Label>
                Akhir percobaan
                <Input type="date" value={isi.akhir_percobaan} onChange={(e) => atur('akhir_percobaan')(e.target.value)} />
              </Label>
              <Label>
                Akhir kontrak
                <Input type="date" value={isi.akhir_kontrak} onChange={(e) => atur('akhir_kontrak')(e.target.value)} />
              </Label>
              {kantor && (
                <Label>
                  Jadwal tetap (staf kantor)
                  <NativeSelect value={isi.shift_bawaan} onChange={(e) => atur('shift_bawaan')(e.target.value)}>
                    <option value="">Tidak ada</option>
                    {(shift.data ?? []).filter((s) => s.aktif && !s.libur).map((s) => (
                      <option key={s.kode} value={s.kode}>{s.nama} ({s.mulai}–{s.selesai})</option>
                    ))}
                  </NativeSelect>
                </Label>
              )}
            </div>
            {!kantor && isi.divisi_id !== '' && (
              <p className="text-sm text-slate">Jadwal kru divisi shift diatur lewat Roster oleh Kepala Divisi.</p>
            )}
          </>
        )}

        {langkah === 2 && (
          <>
            <div>
              <h2 id="judul-langkah" className="text-[22px] font-medium tracking-tight text-ink">Data pribadi</h2>
              <p className="mt-1 text-sm text-slate">Boleh dilewati dan dilengkapi nanti dari profil.</p>
            </div>
            <div className={cn(cardVariants(), 'grid grid-cols-1 gap-3 md:grid-cols-2')}>
              <Label>
                NIK (16 angka)
                <Input inputMode="numeric" value={isi.nik} onChange={(e) => atur('nik')(e.target.value)} />
              </Label>
              <Label>
                Jenis kelamin
                <NativeSelect value={isi.jenis_kelamin} onChange={(e) => atur('jenis_kelamin')(e.target.value)}>
                  <option value="">Belum diisi</option>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </NativeSelect>
              </Label>
              <Label>
                Tanggal lahir
                <Input type="date" value={isi.tanggal_lahir} onChange={(e) => atur('tanggal_lahir')(e.target.value)} />
              </Label>
              <Label className="md:col-span-2">
                Alamat
                <Textarea value={isi.alamat} onChange={(e) => atur('alamat')(e.target.value)} rows={2} />
              </Label>
              <Label>
                Nama kontak darurat
                <Input value={isi.kontak_darurat_nama} onChange={(e) => atur('kontak_darurat_nama')(e.target.value)} />
              </Label>
              <Label>
                HP kontak darurat
                <Input type="tel" value={isi.kontak_darurat_hp} onChange={(e) => atur('kontak_darurat_hp')(e.target.value)} />
              </Label>
            </div>
          </>
        )}

        {ringkasan && (
          <>
            <h2 id="judul-langkah" className="text-[22px] font-medium tracking-tight text-ink">Periksa sebelum menyimpan</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <dl className={cardVariants()}>
                <h3 className="mb-1 text-base font-semibold text-ink">Akun</h3>
                <Ringkas label="Sumber" nilai={sumber === 'ada' ? 'Akun Office yang sudah ada' : 'Akun baru'} />
                <Ringkas label="Nama" nilai={namaAkun} />
                {sumber === 'baru' && <Ringkas label="No HP" nilai={isi.no_hp} />}
                {sumber === 'baru' && <Ringkas label="Email" nilai={isi.email} />}
              </dl>
              <dl className={cardVariants()}>
                <h3 className="mb-1 text-base font-semibold text-ink">Pekerjaan</h3>
                <Ringkas label="Divisi" nilai={divisiPilih?.nama ?? ''} />
                <Ringkas label="Jabatan" nilai={jabatanPilihan.find((j) => String(j.id) === isi.jabatan_id)?.nama ?? ''} />
                <Ringkas
                  label="Atasan"
                  nilai={isi.atasan_user_id === '' ? 'Otomatis dari kepala divisi' : (karyawan.data ?? []).find((k) => k.user_id === isi.atasan_user_id)?.nama ?? ''}
                />
                <Ringkas label="Status kerja" nilai={STATUS_KERJA.find((s) => s.nilai === isi.status_kerja)?.label ?? ''} />
                <Ringkas label="Tanggal gabung" nilai={isi.tanggal_gabung} />
              </dl>
            </div>
          </>
        )}
      </section>

      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-4">
        <p className="text-sm text-slate">{ringkasan ? 'Ringkasan' : `Langkah ${langkah + 1} dari ${LANGKAH.length}`}</p>
        <div className="flex flex-wrap gap-2">
          {langkah > 0 && (
            <Button variant="outline" onClick={() => setLangkah((l) => l - 1)} disabled={sibuk}>Kembali</Button>
          )}
          {langkah === 2 && (
            <Button variant="outline" onClick={() => setLangkah(LANGKAH.length)}>Lengkapi nanti</Button>
          )}
          {ringkasan ? (
            <Button onClick={() => void simpan()} disabled={sibuk}>
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Menyimpan…' : 'Simpan karyawan'}
            </Button>
          ) : (
            <Button onClick={lanjut}>
              {langkah === 0 ? 'Lanjut ke pekerjaan' : langkah === 1 ? 'Lanjut ke data pribadi' : 'Periksa ringkasan'}
              <CaretRight size={16} aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
