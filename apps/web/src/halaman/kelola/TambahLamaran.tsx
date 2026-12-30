import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Lowongan, SumberLamaran } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { NativeSelect } from '@/komponen/ui/native-select';
import { HpKandidat } from '../../komponen/HpKandidat';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { IkonTahapLamaran, labelStatusRekrutmen, TANPA_LOWONGAN, TINT_STATUS_REKRUTMEN } from './rekrutmen-status';

interface HasilCari {
  id: string;
  nama: string;
  hp_samar: string;
  lamaran_terakhir: { posisi: string | null; tahap: string; tanggal: string } | null;
}

export const SUMBER: { nilai: SumberLamaran; label: string }[] = [
  { nilai: 'WA', label: 'WhatsApp' },
  { nilai: 'DATANG', label: 'Datang langsung' },
  { nilai: 'RUJUKAN', label: 'Rujukan' },
  { nilai: 'MEDSOS', label: 'Media sosial' },
  { nilai: 'LAINNYA', label: 'Lainnya' },
];

function bulanTahun(tanggal: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${tanggal}T00:00:00`));
}

export function base64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('Berkas CV belum bisa dibaca.'));
    reader.readAsDataURL(file);
  });
}

export function TambahLamaran({
  terbuka,
  lowonganId,
  lowonganPilihan,
  tutup,
  selesai,
  keDaftarCalon = false,
}: {
  terbuka: boolean;
  lowonganId: string;
  lowonganPilihan: Lowongan[];
  tutup: () => void;
  selesai: (id: string) => void;
  keDaftarCalon?: boolean;
}) {
  const cache = useQueryClient();
  const [q, setQ] = useState('');
  const [cari, setCari] = useState('');
  const [kandidat, setKandidat] = useState<HasilCari | null>(null);
  const [modeBaru, setModeBaru] = useState(false);
  const [posisiId, setPosisiId] = useState(lowonganId);
  const [gantiLowongan, setGantiLowongan] = useState(!lowonganId);
  const [sumber, setSumber] = useState<SumberLamaran>('ARSIP');
  const [nama, setNama] = useState('');
  const [hp, setHp] = useState('');
  const [domisili, setDomisili] = useState('');
  const [email, setEmail] = useState('');
  const [catatan, setCatatan] = useState('');
  const [berkas, setBerkas] = useState<File | null>(null);
  const [pakaiCv, setPakaiCv] = useState(true);
  const [salah, setSalah] = useState('');
  const [duplikat, setDuplikat] = useState<HasilCari | null>(null);
  const [lamaranAda, setLamaranAda] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const duplikatRef = useRef<HTMLElement>(null);
  // The applicant list also takes a CV before any vacancy exists.
  const bolehSimpan = keDaftarCalon || posisiId !== '';
  const lowonganAktif = lowonganPilihan.find((item) => item.id === posisiId);

  useEffect(() => {
    const timer = window.setTimeout(() => setCari(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  const hasil = useQueryAman(
    ['hris-kandidat-cari', cari],
    () =>
      klien.get<HasilCari[]>(
        `/hris/kandidat/cari?q=${encodeURIComponent(cari)}`,
      ),
    { enabled: cari.length >= 2 && !kandidat },
  );

  useEffect(() => {
    if (terbuka) setPosisiId(lowonganId);
  }, [terbuka, lowonganId]);

  useEffect(() => {
    if (!duplikat) return;
    window.requestAnimationFrame(() => {
      duplikatRef.current?.scrollIntoView?.({ block: 'center' });
      duplikatRef.current
        ?.querySelector<HTMLButtonElement>('button')
        ?.focus();
    });
  }, [duplikat]);

  const pilihKandidat = (item: HasilCari) => {
    setKandidat(item);
    setModeBaru(false);
    setSumber('ARSIP');
    setSalah('');
  };

  const lampiran = async () => {
    if (!berkas) return {};
    if (berkas.size > 10 * 1024 * 1024)
      throw new Error('Ukuran CV maksimal 10 MB.');
    return { cv: await base64(berkas), cv_nama: berkas.name };
  };

  const kirim = async (
    mode: 'lama' | 'baru' | 'tetap' = 'baru',
    pakai?: HasilCari,
  ) => {
    if (!bolehSimpan) return;
    setSibuk(true);
    setSalah('');
    try {
      const cv = await lampiran();
      const body =
        mode === 'lama' && pakai
          ? {
              kandidat_id: pakai.id,
              sumber,
              catatan,
              ...cv,
              ...(pakaiCv ? {} : { pakai_cv_lama: false }),
            }
          : {
              nama,
              hp,
              sumber,
              domisili,
              email,
              catatan,
              ...cv,
              ...(mode === 'tetap' ? { tetap_baru: true } : {}),
            };
      const data = await klien.post<{ id: string }>(
        posisiId ? `/hris/lowongan/${posisiId}/lamaran` : '/hris/rekrutmen/calon',
        { ...body, ...(keDaftarCalon ? { ke_daftar_calon: true } : {}) },
      );
      await cache.invalidateQueries({ queryKey: ['kelola-lamaran'] });
      await cache.invalidateQueries({ queryKey: ['kelola-lowongan'] });
      await cache.invalidateQueries({ queryKey: ['kelola-lowongan-semua'] });
      if (keDaftarCalon) await cache.invalidateQueries({ queryKey: ['analisa-cv'] });
      selesai(data.id);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'hp_sudah_ada') {
        const detail = error.details as { kandidat?: HasilCari } | undefined;
        setDuplikat(detail?.kandidat ?? null);
      } else if (
        error instanceof ApiError &&
        error.code === 'lamaran_sudah_ada'
      ) {
        const detail = error.details as { lamaran_id?: string } | undefined;
        setLamaranAda(detail?.lamaran_id ?? '');
        setSalah(posisiId ? 'Orang ini sudah tercatat di lowongan ini.' : 'Orang ini sudah ada di daftar calon.');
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
      setSibuk(false);
    }
  };

  const orangBaru = () => {
    const nomor = /^[+\d\s().-]+$/.test(q.trim());
    setKandidat(null);
    setModeBaru(true);
    setNama(nomor ? '' : q.trim());
    setHp(nomor ? q.trim() : '');
    setSumber('WA');
    setSalah('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const judul = keDaftarCalon ? 'Tambah calon manual' : `Tambah lamaran · ${lowonganAktif?.posisi ?? 'Pilih lowongan'}`;
  return (
    <LembarBawah
      terbuka={terbuka}
      tutup={tutup}
      judul={judul}
      pusat
      ukuran="ringkas"
      sibuk={sibuk}
    >
      <div className="flex flex-col gap-4 p-4">
        {gantiLowongan || !lowonganAktif ? (
          <label className="grid gap-1 text-sm">
            {keDaftarCalon ? 'Lowongan (boleh kosong)' : 'Lowongan'}
            <NativeSelect
              value={posisiId}
              onChange={(event) => setPosisiId(event.target.value)}
            >
              <option value="">{keDaftarCalon ? TANPA_LOWONGAN : 'Pilih lowongan'}</option>
              {lowonganPilihan.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.posisi}
                </option>
              ))}
            </NativeSelect>
          </label>
        ) : (
          <p className="text-sm">
            Untuk {lowonganAktif.posisi}{' '}
            <button
              type="button"
              className={`${buttonVariants({ variant: 'outline', size: 'sm' })} ml-1`}
              onClick={() => setGantiLowongan(true)}
            >
              Ganti
            </button>
          </p>
        )}
        {!kandidat && !modeBaru && (
          <>
            <label className="grid gap-1 text-sm">
              Cari nama atau nomor HP
              <input
                autoFocus
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Cari nama atau nomor HP"
                className="min-h-11 rounded-lg border border-hairline bg-canvas px-3"
              />
            </label>
            <p className="text-xs text-steel">
              Pilih dari Arsip bila orangnya sudah pernah melamar, supaya
              riwayatnya tersambung.
            </p>
            {hasil.data && hasil.data.length > 0 && (
              <section>
                <h3 className="mb-2 text-xs font-semibold tracking-wide">
                  SUDAH ADA DI ARSIP
                </h3>
                <div className="grid gap-2">
                  {hasil.data.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-hairline p-3"
                    >
                      <strong>{item.nama}</strong> — <HpKandidat id={item.id} nama={item.nama} samar={item.hp_samar} />
                      {item.lamaran_terakhir && (
                        <p className="mt-1 text-xs text-steel">
                          {item.lamaran_terakhir.posisi ?? TANPA_LOWONGAN},{' '}
                          {bulanTahun(item.lamaran_terakhir.tanggal)}{' '}
                          <Badge
                            variant="netral"
                            className={TINT_STATUS_REKRUTMEN[item.lamaran_terakhir.tahap]}
                          >
                            <IkonTahapLamaran tahap={item.lamaran_terakhir.tahap} />
                            {labelStatusRekrutmen(item.lamaran_terakhir.tahap)}
                          </Badge>
                        </p>
                      )}
                      <Button
                        className="mt-2 w-full"
                        onClick={() => pilihKandidat(item)}
                      >
                        Pilih
                      </Button>
                    </article>
                  ))}
                </div>
              </section>
            )}
            <Button
              variant="outline"
              disabled={q.trim().length < 2}
              onClick={orangBaru}
            >
              + Orang baru bernama "{q.trim()}"
            </Button>
          </>
        )}
        {kandidat ? (
          <>
            <h3 className="font-semibold">
              {kandidat.nama} · <HpKandidat key={kandidat.id} id={kandidat.id} nama={kandidat.nama} samar={kandidat.hp_samar} />
            </h3>
            <PilSumber sumber={sumber} ubah={setSumber} arsip />
            <label className="grid gap-1 text-sm">
              Catatan
              <textarea
                value={catatan}
                onChange={(event) => setCatatan(event.target.value)}
                className="rounded-lg border border-hairline p-3"
              />
            </label>
            <p className="text-sm">
              CV terakhir ikut dipakai{' '}
              <label htmlFor="cv-arsip" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} cursor-pointer`}>
                Ganti CV
              </label>
              <input
                id="cv-arsip"
                type="file"
                className="sr-only"
                onChange={(event) => setBerkas(event.target.files?.[0] ?? null)}
              />
              {berkas && (
                <span className="ml-2 text-xs text-steel">
                  {berkas.name}
                  <button type="button" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} ml-2`} onClick={() => setBerkas(null)}>Lepas</button>
                </span>
              )}{' '}
              <button
                type="button"
                className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
                onClick={() => {
                  setPakaiCv(false);
                  setBerkas(null);
                }}
              >
                Tanpa CV
              </button>
            </p>
            <Button
              disabled={sibuk || !bolehSimpan}
              onClick={() => void kirim('lama', kandidat)}
            >
              Simpan lamaran
            </Button>
          </>
        ) : (
          modeBaru && (
            <FormOrangBaru
              refInput={inputRef}
              nama={nama}
              setNama={setNama}
              hp={hp}
              setHp={setHp}
              sumber={sumber}
              setSumber={setSumber}
              domisili={domisili}
              setDomisili={setDomisili}
              email={email}
              setEmail={setEmail}
              catatan={catatan}
              setCatatan={setCatatan}
              berkas={berkas}
              setBerkas={setBerkas}
            />
          )
        )}
        {duplikat && (
          <aside ref={duplikatRef} className="rounded-xl bg-yellow-light p-3 text-sm">
            Nomor ini juga dipakai {duplikat.nama}
            {duplikat.lamaran_terakhir
              ? ` (${duplikat.lamaran_terakhir.posisi ?? TANPA_LOWONGAN})`
              : ''}
            . Orang yang sama?
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={() => void kirim('lama', duplikat)}>
                Ya, pakai data itu
              </Button>
              <Button variant="outline" onClick={() => void kirim('tetap')}>
                Bukan, tetap buat baru
              </Button>
            </div>
          </aside>
        )}
        {salah && (
          <p role="alert" className="text-sm text-coral-dark">
            {salah}
          </p>
        )}
        {lamaranAda && (
          <Button variant="outline" onClick={() => selesai(lamaranAda)}>
            Buka lamarannya
          </Button>
        )}
        {modeBaru && (
          <Button
            disabled={sibuk || !bolehSimpan || !hp.trim()}
            onClick={() => void kirim('baru')}
          >
            Simpan lamaran
          </Button>
        )}
      </div>
    </LembarBawah>
  );
}

function PilSumber({
  sumber,
  ubah,
  arsip = false,
}: {
  sumber: SumberLamaran;
  ubah: (nilai: SumberLamaran) => void;
  arsip?: boolean;
}) {
  const pilihan = arsip
    ? [{ nilai: 'ARSIP' as SumberLamaran, label: 'Arsip' }, ...SUMBER]
    : SUMBER;
  return (
    <fieldset>
      <legend className="mb-2 text-sm">Datang dari mana?</legend>
      <div className="flex flex-wrap gap-2">
        {pilihan.map((item) => (
          <button
            key={item.nilai}
            type="button"
            aria-pressed={sumber === item.nilai}
            onClick={() => ubah(item.nilai)}
            className={`min-h-10 rounded-field border px-3 text-sm ${sumber === item.nilai ? 'border-primary bg-primary text-on-primary' : 'border-hairline'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function FormOrangBaru({
  refInput,
  nama,
  setNama,
  hp,
  setHp,
  sumber,
  setSumber,
  domisili,
  setDomisili,
  email,
  setEmail,
  catatan,
  setCatatan,
  berkas,
  setBerkas,
}: {
  refInput: React.RefObject<HTMLInputElement | null>;
  nama: string;
  setNama: (v: string) => void;
  hp: string;
  setHp: (v: string) => void;
  sumber: SumberLamaran;
  setSumber: (v: SumberLamaran) => void;
  domisili: string;
  setDomisili: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  catatan: string;
  setCatatan: (v: string) => void;
  berkas: File | null;
  setBerkas: (v: File | null) => void;
}) {
  return (
    <>
      <label className="grid gap-1 text-sm">
        Nama lengkap
        <input
          ref={refInput}
          value={nama}
          onChange={(event) => setNama(event.target.value)}
          className="min-h-11 rounded-lg border border-hairline px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        Nomor HP
        <input
          required
          type="tel"
          value={hp}
          onChange={(event) => setHp(event.target.value)}
          className="min-h-11 rounded-lg border border-hairline px-3"
        />
      </label>
      <PilSumber sumber={sumber} ubah={setSumber} />
      <label className="grid gap-1 text-sm">
        Domisili (boleh kosong)
        <input
          value={domisili}
          onChange={(event) => setDomisili(event.target.value)}
          className="min-h-11 rounded-lg border border-hairline px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        Email (boleh kosong)
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="min-h-11 rounded-lg border border-hairline px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        Lampirkan CV (boleh kosong; PDF, DOCX, TXT, JPG, PNG; maks 10 MB)
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="cv-orang-baru" className="inline-flex min-h-10 cursor-pointer items-center rounded-field border border-input px-4 text-sm">
            Pilih berkas CV
          </label>
          <input
            id="cv-orang-baru"
            type="file"
            className="sr-only"
            accept=".pdf,.docx,.txt,.jpg,.jpeg,.png"
            onChange={(event) => setBerkas(event.target.files?.[0] ?? null)}
          />
          <span className="text-sm text-steel">{berkas?.name ?? 'Belum ada berkas'}</span>
          {berkas && (
            <button type="button" className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`} onClick={() => setBerkas(null)}>
              Lepas
            </button>
          )}
        </div>
      </label>
      <label className="grid gap-1 text-sm">
        Catatan (boleh kosong)
        <textarea
          value={catatan}
          onChange={(event) => setCatatan(event.target.value)}
          className="rounded-lg border border-hairline p-3"
        />
      </label>
    </>
  );
}
