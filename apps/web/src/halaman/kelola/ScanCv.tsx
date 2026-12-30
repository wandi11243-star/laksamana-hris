import { useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { FileMagnifyingGlass } from '@phosphor-icons/react';
import type { Lowongan, PindaiCv, SumberLamaran } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { varianCocok } from './cocok-cv';
import { TANPA_LOWONGAN } from './rekrutmen-status';
import { base64, SUMBER } from './TambahLamaran';

const MAKS_BAIT = 10 * 1024 * 1024;
const TERIMA = '.pdf,.docx,.txt,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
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

interface ItemCv {
  id: number;
  berkas: File;
  lowonganId: string;
  status: 'membaca' | 'siap' | 'gagal' | 'disimpan';
  hasil: PindaiCv | null;
  nama: string;
  hp: string;
  email: string;
  domisili: string;
  sumber: SumberLamaran;
  salah: string;
  sudahAda: string;
  lamaranId: string;
}

function pesanGalat(error: unknown, cadangan: string): string {
  return error instanceof ApiError ? pesanError(error.code, error.message) : error instanceof Error ? error.message : cadangan;
}

/** Reads CVs on the server (nothing stored), shows what it found, and files each as an application once HR confirms. */
export function ScanCv({ keDaftarCalon = false }: { keDaftarCalon?: boolean }) {
  const cache = useQueryClient();
  const lowongan = useQueryAman(['kelola-lowongan-semua'], () => klien.get<Lowongan[]>('/hris/lowongan?tutup=1'));
  const [lowonganId, setLowonganId] = useState('');
  const [item, setItem] = useState<ItemCv[]>([]);
  const [tarik, setTarik] = useState(false);
  const [info, setInfo] = useState('');
  const nomor = useRef(0);

  const tanpaLowongan = keDaftarCalon ? TANPA_LOWONGAN : 'Belum ditentukan';
  const pilihan = (lowongan.data ?? []).filter((l) => l.status !== 'TUTUP');
  const ubah = (id: number, bagian: Partial<ItemCv>) =>
    setItem((lama) => lama.map((x) => (x.id === id ? { ...x, ...bagian } : x)));

  const baca = async (id: number, berkas: File, untuk: string) => {
    ubah(id, { status: 'membaca', salah: '', sudahAda: '' });
    try {
      const data = await klien.post<PindaiCv>('/hris/rekrutmen/scan-cv', {
        cv: await base64(berkas),
        cv_nama: berkas.name,
        ...(untuk ? { lowongan_id: untuk } : {}),
      });
      ubah(id, {
        status: 'siap',
        hasil: data,
        nama: data.kontak.nama ?? '',
        hp: data.kontak.hp ?? '',
        email: data.kontak.email ?? '',
        domisili: data.kontak.domisili ?? '',
      });
    } catch (error) {
      ubah(id, { status: 'gagal', salah: pesanGalat(error, 'CV belum bisa dibaca.') });
    }
  };

  const tambah = async (daftar: File[]) => {
    setInfo('');
    const sah = daftar.filter((f) => f.size <= MAKS_BAIT);
    if (sah.length < daftar.length) setInfo('Berkas di atas 10 MB dilewati.');
    const baru: ItemCv[] = sah.map((berkas) => ({
      id: ++nomor.current,
      berkas,
      lowonganId,
      status: 'membaca',
      hasil: null,
      nama: '',
      hp: '',
      email: '',
      domisili: '',
      sumber: 'LAINNYA',
      salah: '',
      sudahAda: '',
      lamaranId: '',
    }));
    setItem((lama) => [...lama, ...baru]);
    // One at a time keeps the server load flat when many CVs arrive together.
    for (const x of baru) await baca(x.id, x.berkas, x.lowonganId);
  };

  const simpan = async (x: ItemCv) => {
    ubah(x.id, { salah: '', sudahAda: '' });
    try {
      const data = await klien.post<{ id: string }>(x.lowonganId ? `/hris/lowongan/${x.lowonganId}/lamaran` : '/hris/rekrutmen/calon', {
        nama: x.nama,
        hp: x.hp,
        email: x.email,
        domisili: x.domisili,
        sumber: x.sumber,
        cv: await base64(x.berkas),
        cv_nama: x.berkas.name,
        ...(keDaftarCalon ? { ke_daftar_calon: true } : {}),
      });
      await cache.invalidateQueries({ queryKey: ['kelola-lamaran'] });
      await cache.invalidateQueries({ queryKey: ['kelola-lowongan'] });
      await cache.invalidateQueries({ queryKey: ['kelola-lowongan-semua'] });
      if (keDaftarCalon) await cache.invalidateQueries({ queryKey: ['analisa-cv'] });
      ubah(x.id, { status: 'disimpan', lamaranId: data.id });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'hp_sudah_ada') {
        const detail = error.details as { kandidat?: { nama?: string } } | undefined;
        ubah(x.id, {
          sudahAda: `Nomor ini sudah ada di arsip${detail?.kandidat?.nama ? ` atas nama ${detail.kandidat.nama}` : ''}. Tambahkan lewat Isi manual supaya riwayatnya tersambung.`,
        });
      } else if (error instanceof ApiError && error.code === 'lamaran_sudah_ada') {
        ubah(x.id, { salah: 'Orang ini sudah tercatat di lowongan ini.' });
      } else {
        ubah(x.id, { salah: pesanGalat(error, 'Lamaran belum bisa disimpan.') });
      }
    }
  };

  const lepas = (e: DragEvent) => {
    e.preventDefault();
    setTarik(false);
    void tambah(Array.from(e.dataTransfer.files));
  };

  return (
    <div className="flex flex-col gap-4">
      <section className={`${cardVariants()} flex flex-col gap-4 p-4 lg:p-5`}>
        <label className="grid gap-1 text-sm font-medium">
          {keDaftarCalon ? 'CV ini untuk (boleh kosong)' : 'CV ini untuk'}
          <NativeSelect value={lowonganId} onChange={(e) => setLowonganId(e.target.value)}>
            <option value="">{tanpaLowongan}</option>
            {pilihan.map((l) => (
              <option key={l.id} value={l.id}>
                {l.posisi}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setTarik(true);
          }}
          onDragLeave={() => setTarik(false)}
          onDrop={lepas}
          className={`flex min-h-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-panel border-2 border-dashed border-gold-bright px-4 py-8 text-center focus-within:outline-2 focus-within:outline-ring ${tarik ? 'bg-gold-soft' : 'bg-gold-soft/50'}`}
        >
          <FileMagnifyingGlass aria-hidden size={30} className="text-gold-deep" />
          <span className="font-semibold text-ink">Tarik CV ke sini atau pilih file</span>
          <span className="text-xs text-steel">Bisa banyak sekaligus. PDF, Word, JPG, atau PNG, maksimal 10 MB per file.</span>
          <input
            type="file"
            multiple
            accept={TERIMA}
            aria-label="Berkas CV"
            className="sr-only"
            onChange={(e) => {
              const daftar = Array.from(e.target.files ?? []);
              e.target.value = '';
              void tambah(daftar);
            }}
          />
        </label>
        <p className="text-xs text-steel">
          CV dibaca di server HRIS ini saja, tidak dikirim ke layanan luar. Berkas baru disimpan setelah Anda menekan
          {keDaftarCalon ? 'Simpan ke daftar calon.' : 'Simpan sebagai lamaran.'}
        </p>
        {info && (
          <p role="status" className="text-sm text-coral-dark">
            {info}
          </p>
        )}
      </section>

      {item.map((x) => (
        <section key={x.id} aria-label={`Hasil ${x.berkas.name}`} className={`${cardVariants()} flex flex-col gap-4 p-4 lg:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{x.berkas.name}</CardTitle>
            {x.status === 'membaca' && (
              <p role="status" className="text-sm text-steel">
                Membaca CV…
              </p>
            )}
            {x.status === 'disimpan' && <Badge variant="sukses">Tersimpan</Badge>}
          </div>
          {x.status === 'gagal' && (
            <>
              <p role="alert" className="text-sm text-coral-dark">
                {x.salah}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => void baca(x.id, x.berkas, x.lowonganId)}>
                  Coba lagi
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setItem((l) => l.filter((y) => y.id !== x.id))}>
                  Buang
                </Button>
              </div>
            </>
          )}
          {x.status === 'disimpan' && (
            <p className="text-sm text-steel">
              {keDaftarCalon ? 'Sudah masuk ke daftar calon.' : 'Sudah masuk sebagai lamaran.'}{' '}
              <Link className="font-medium text-gold-deep underline" to={`/kelola/rekrutmen/lamaran/${x.lamaranId}`}>
                {keDaftarCalon ? 'Buka calon' : 'Buka lamaran'}
              </Link>
            </p>
          )}
          {x.status === 'siap' && x.hasil && (
            <>
              {!x.hasil.teks_terbaca ? (
                <p role="status" className="rounded-lg bg-yellow-light p-3 text-sm text-ink">
                  {x.hasil.catatan} Anda tetap bisa menyimpannya, isi datanya sendiri.
                </p>
              ) : (
                <p className="text-xs text-steel">Isian di bawah hanya tebakan dari isi CV. Periksa dan betulkan bila perlu.</p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm">
                  Nama
                  <input value={x.nama} onChange={(e) => ubah(x.id, { nama: e.target.value })} className={KOLOM} />
                </label>
                <label className="grid gap-1 text-sm">
                  Nomor HP
                  <input value={x.hp} onChange={(e) => ubah(x.id, { hp: e.target.value })} inputMode="tel" className={KOLOM} />
                </label>
                <label className="grid gap-1 text-sm">
                  Email
                  <input value={x.email} onChange={(e) => ubah(x.id, { email: e.target.value })} inputMode="email" className={KOLOM} />
                </label>
                <label className="grid gap-1 text-sm">
                  Domisili
                  <input value={x.domisili} onChange={(e) => ubah(x.id, { domisili: e.target.value })} className={KOLOM} />
                </label>
                <label className="grid gap-1 text-sm">
                  Untuk lowongan
                  <NativeSelect
                    value={x.lowonganId}
                    onChange={(e) => {
                      ubah(x.id, { lowonganId: e.target.value });
                      void baca(x.id, x.berkas, e.target.value);
                    }}
                  >
                    <option value="">{tanpaLowongan}</option>
                    {pilihan.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.posisi}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                <label className="grid gap-1 text-sm">
                  Datang dari mana?
                  <NativeSelect value={x.sumber} onChange={(e) => ubah(x.id, { sumber: e.target.value as SumberLamaran })}>
                    {SUMBER.map((o) => (
                      <option key={o.nilai} value={o.nilai}>
                        {o.label}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
              </div>
              {x.hasil.cocok ? (
                <Cocok hasil={x.hasil.cocok} />
              ) : (
                x.hasil.teks_terbaca && (
                  <p className="text-xs text-steel">
                    {x.lowonganId
                      ? 'Lowongan ini belum punya kriteria, jadi belum ada angka kecocokan.'
                      : keDaftarCalon
                        ? 'Boleh disimpan tanpa lowongan. Nanti saat ada lowongan, CV ini bisa dicocokkan lewat Analisa CV.'
                        : 'Pilih lowongan untuk melihat kecocokan dengan kriterianya.'}
                  </p>
                )
              )}
              {x.sudahAda && (
                <p role="alert" className="text-sm text-coral-dark">
                  {x.sudahAda}{' '}
                  <Link className="underline" to="/kelola/rekrutmen/lamaran?tambah=1">
                    Buka Isi manual
                  </Link>
                </p>
              )}
              {x.salah && (
                <p role="alert" className="text-sm text-coral-dark">
                  {x.salah}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                  <MenyimpanTombol x={x} simpan={simpan} keDaftarCalon={keDaftarCalon} />
                <Button variant="outline" onClick={() => setItem((l) => l.filter((y) => y.id !== x.id))}>
                  Buang
                </Button>
              </div>
            </>
          )}
        </section>
      ))}
    </div>
  );
}

/** Save button with its own pending state, so several CVs can be filed one after another. */
function MenyimpanTombol({ x, simpan, keDaftarCalon }: { x: ItemCv; simpan: (x: ItemCv) => Promise<void>; keDaftarCalon: boolean }) {
  const [sibuk, setSibuk] = useState(false);
  return (
    <Button
      onClick={async () => {
        setSibuk(true);
        try {
          await simpan(x);
        } finally {
          setSibuk(false);
        }
      }}
      disabled={x.nama.trim().length < 2 || x.hp.trim() === '' || (!keDaftarCalon && x.lowonganId === '')}
      memproses={sibuk}
    >
      {keDaftarCalon ? 'Simpan ke daftar calon' : 'Simpan sebagai lamaran'}
    </Button>
  );
}
