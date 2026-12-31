import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ApiError, pesanError, type DwPekerja } from '@laksamana/api';
import { LembarBawah } from '@/komponen/LembarBawah';
import { StatusAsync } from '@/komponen/StatusAsync';
import { Badge } from '@/komponen/ui/badge';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Switch } from '@/komponen/ui/switch';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import {
  KUNCI_AKUN,
  KUNCI_HALAMAN,
  KUNCI_IZIN_ABSEN,
  ubahIzinAbsen,
  useIzinAbsen,
  ubahAdminAkun,
  ubahAktifAkun,
  ubahHalamanAkun,
  ubahModulAkun,
  useModulOffice,
  type ModulOffice,
  useAgenRekrutmen,
  useAkunOffice,
  useHalamanDitutup,
  useSuperadmin,
  type AkunOffice,
} from '@/lib/akses';
import { useDw } from '@/lib/dw';
import { grupHalamanKelola, HALAMAN_DW, HALAMAN_KRU, type GrupHalaman } from '@/lib/halaman-akses';
import { KUNCI_TODAY, useToday } from '@/lib/today';

// Kelola Akses, after Office's page: every account and Pekerja Harian in one
// list; one person's apps, HRIS pages and Teams modules in a sheet. Each
// switch saves on its own.

type Jenis = 'semua' | 'kru' | 'dw';
type StatusAkun = 'aktif' | 'nonaktif' | 'semua';

interface Orang {
  /** Principal id the page closures are kept under. */
  id: string;
  nama: string;
  ket: string;
  aktif: boolean;
  akun?: AkunOffice;
  dw?: DwPekerja;
}

const PESAN: Record<string, string> = {
  cannot_deactivate_self: 'Akun sendiri tidak bisa dinonaktifkan.',
  cannot_deactivate_admin: 'Akun superadmin tidak bisa dinonaktifkan.',
  last_superadmin: 'Superadmin terakhir tidak bisa dicabut.',
};

const inisial = (nama: string) => nama.trim().split(/\s+/).slice(0, 2).map((k) => k[0] ?? '').join('').toUpperCase() || '?';

export function KelolaAkses() {
  const today = useToday();
  const { superadmin, memuat } = useSuperadmin(today.isSuccess);
  if (memuat || today.isPending) return <p role="status" className="text-sm text-steel">Memeriksa akses…</p>;
  if (!superadmin) return <p role="alert" className="text-sm text-ink">Kelola Akses hanya untuk superadmin.</p>;
  return <DaftarAkses />;
}

function DaftarAkses() {
  const akun = useAkunOffice(true);
  const modul = useModulOffice(true);
  const halaman = useHalamanDitutup(true);
  const izinAbsen = useIzinAbsen(true);
  const dw = useDw(true);
  const agen = useAgenRekrutmen(true);
  const [jenis, setJenis] = useState<Jenis>('semua');
  const [status, setStatus] = useState<StatusAkun>('aktif');
  const [cari, setCari] = useState('');
  const [pilih, setPilih] = useState<string | null>(null);

  const semua = useMemo<Orang[]>(() => {
    const kru = (akun.data ?? []).map((u) => ({ id: u.id, nama: u.name, ket: u.keterangan || u.username, aktif: u.active, akun: u }));
    const harian = (dw.data?.pekerja ?? [])
      .filter((p) => p.akun && p.akun.status !== 'BELUM_ADA')
      .map((p) => ({ id: `dw:${p.id}`, nama: p.nama, ket: p.divisi, aktif: p.akun?.status === 'AKTIF', dw: p }));
    return [...kru, ...harian].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [akun.data, dw.data]);

  const cocokJenis = (o: Orang) => jenis === 'semua' || (jenis === 'dw') === (o.dw !== undefined);
  const kata = cari.trim().toLocaleLowerCase('id');
  const tampil = semua.filter((o) =>
    cocokJenis(o)
    && (status === 'semua' || (status === 'aktif') === o.aktif)
    && (kata === '' || `${o.nama} ${o.ket} ${o.akun?.username ?? ''}`.toLocaleLowerCase('id').includes(kata)));
  const jumlah = (j: Jenis) => semua.filter((o) => j === 'semua' || (j === 'dw') === (o.dw !== undefined)).length;
  const orang = semua.find((o) => o.id === pilih);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4">
      <div>
        <h1 className="judul-halaman text-ink">Kelola akses</h1>
        <p className="mt-1 text-base text-steel">Siapa boleh masuk Teams dan HRIS, dan halaman apa yang terlihat.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Jenis orang" className={kelasRel}>
          {([['semua', 'Semua'], ['kru', 'Karyawan'], ['dw', 'Pekerja harian']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={jenis === k} onClick={() => setJenis(k)} className={kelasSegmen(jenis === k)}>
              {label} · {jumlah(k)}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Status akun" className={kelasRel}>
          {([['aktif', 'Aktif'], ['nonaktif', 'Nonaktif'], ['semua', 'Semua status']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={kelasSegmen(status === k)}>
              {label}
            </button>
          ))}
        </div>
        <Input type="search" aria-label="Cari orang" placeholder="Cari nama atau tim…" value={cari} onChange={(e) => setCari(e.target.value)} className="sm:max-w-xs" />
      </div>

      {dw.isError && <p role="status" className="text-sm text-steel">Daftar Pekerja Harian belum dapat dimuat.</p>}

      <StatusAsync
        status={akun.isPending ? 'memuat' : akun.isError ? 'gagal' : 'siap'}
        kosong={tampil.length === 0}
        salah={akun.error ? pesanError((akun.error as { code?: string }).code ?? '', 'Gagal memuat daftar akun.') : ''}
        cobaLagi={() => void akun.refetch()}
        offline={!navigator.onLine}
      >
        {() => (
          <Card className="p-0">
            <ul aria-label="Daftar orang" className="divide-y divide-hairline">
              {tampil.map((o) => {
                const bot = agen.includes(o.id);
                const ditutup = bot ? 0 : (halaman.data?.[o.id]?.length ?? 0);
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3 lg:px-5">
                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-field bg-ink text-[13px] font-bold text-white">{inisial(o.nama)}</span>
                    <span className="min-w-40 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{o.nama}</span>
                      <span className="block truncate text-xs text-slate">{o.ket || o.akun?.username || '—'}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={o.dw ? 'tunggu' : 'netral'}>{o.dw ? 'Pekerja harian' : bot ? 'Akun bot' : 'Karyawan'}</Badge>
                      {bot && <Badge variant="info">Rekrutmen saja</Badge>}
                      {o.akun && <Badge variant={o.akun.modules.includes('hris') ? 'sukses' : 'netral'}>{o.akun.modules.includes('hris') ? 'HRIS' : 'Tanpa HRIS'}</Badge>}
                      {o.akun?.adminModules.includes('*') && <Badge variant="info">Superadmin</Badge>}
                      {ditutup > 0 && <Badge variant="tunggu">{ditutup} halaman ditutup</Badge>}
                      {!o.aktif && <Badge variant="netral">Nonaktif</Badge>}
                    </span>
                    <Button variant="outline" size="sm" aria-label={`Atur akses ${o.nama}`} onClick={() => setPilih(o.id)}>Atur akses</Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </StatusAsync>

      {orang && (
        <LembarOrang
          key={orang.id}
          orang={orang}
          modul={modul.data ?? []}
          ditutup={halaman.data?.[orang.id] ?? []}
          halamanSiap={halaman.isSuccess}
          halamanBelumAda={halaman.error instanceof ApiError && halaman.error.status === 404}
          tutup={() => setPilih(null)}
          izinAbsen={izinAbsen.data?.userIds}
          bot={agen.includes(orang.id)}
        />
      )}
    </div>
  );
}

function LembarOrang({ orang, modul, ditutup, halamanSiap, halamanBelumAda, tutup, izinAbsen, bot }: {
  orang: Orang;
  modul: ModulOffice[];
  ditutup: string[];
  halamanSiap: boolean;
  halamanBelumAda: boolean;
  tutup: () => void;
  /** Ids allowed to change attendance; undefined until the server answers. */
  izinAbsen: string[] | undefined;
  /** Limited to recruitment by the server, so the per-page and per-module switches would change nothing. */
  bot: boolean;
}) {
  const klienQuery = useQueryClient();
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState<{ gagal: boolean; teks: string } | null>(null);
  const akun = orang.akun;
  const superadmin = akun?.adminModules.includes('*') === true;
  const modulTeams = modul.filter((m) => m.active && m.key !== 'hris');
  const punyaTeams = akun ? modulTeams.some((m) => akun.modules.includes(m.key)) : false;
  const punyaHris = orang.dw ? true : akun ? akun.modules.includes('hris') : false;

  async function simpan(kunci: string, kerja: () => Promise<unknown>, berhasil: string) {
    setSibuk(kunci);
    setPesan(null);
    try {
      await kerja();
      await Promise.all([KUNCI_AKUN, KUNCI_HALAMAN, KUNCI_IZIN_ABSEN, KUNCI_TODAY].map((k) => klienQuery.invalidateQueries({ queryKey: k })));
      setPesan({ gagal: false, teks: berhasil });
    } catch (e) {
      const kode = e instanceof ApiError ? e.code : '';
      setPesan({ gagal: true, teks: PESAN[kode] ?? pesanError(kode, 'Perubahan gagal disimpan. Coba lagi.') });
    } finally {
      setSibuk('');
    }
  }

  const grup: GrupHalaman[] = orang.dw
    ? [{ judul: 'Layar Pekerja Harian', halaman: HALAMAN_DW }]
    : [{ judul: 'Layar kru', halaman: HALAMAN_KRU }, ...grupHalamanKelola().map((g) => ({ ...g, judul: `Kelola · ${g.judul}` }))];

  return (
    <LembarBawah pusat ukuran="lebar" terbuka tutup={tutup} judul={orang.nama} sibuk={sibuk !== ''}>
      <div className="flex flex-col gap-5 pb-2">
        {pesan && <p role={pesan.gagal ? 'alert' : 'status'} className={`text-sm font-semibold ${pesan.gagal ? 'text-coral-dark' : 'text-moss-dark'}`}>{pesan.teks}</p>}

        <section className="flex flex-col gap-1">
          <h3 className="text-base font-bold text-ink">Aplikasi</h3>
          {akun ? (
            <>
              <Switch isSelected={akun.active} isDisabled={sibuk !== ''} onChange={(v) => void simpan('aktif', () => ubahAktifAkun(akun.id, v), v ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.')}>
                Akun aktif (bisa masuk Teams dan HRIS)
              </Switch>
              {!bot && <Switch
                isSelected={punyaTeams}
                isDisabled={sibuk !== '' || modulTeams.length === 0}
                onChange={(v) =>
                  void simpan('teams', async () => {
                    for (const m of modulTeams) {
                      if (akun.modules.includes(m.key) !== v) await ubahModulAkun(akun.id, m.key, v);
                    }
                  }, v ? 'Akses Teams dibuka.' : 'Akses Teams ditutup.')
                }
              >
                Akses Teams
              </Switch>}
              <Switch isSelected={akun.modules.includes('hris')} isDisabled={sibuk !== ''} onChange={(v) => void simpan('hris', () => ubahModulAkun(akun.id, 'hris', v), v ? 'Akses HRIS dibuka.' : 'Akses HRIS ditutup.')}>
                Akses HRIS
              </Switch>
              {!bot && akun.modules.includes('hris') && (
              <Switch isSelected={superadmin || akun.adminModules.includes('hris')} isDisabled={sibuk !== '' || superadmin} onChange={(v) => void simpan('admin', () => ubahAdminAkun(akun.id, 'hris', v), v ? 'Dijadikan admin HRIS.' : 'Admin HRIS dicabut.')}>
                Admin HRIS (boleh membuka Kelola)
              </Switch>
              )}
              {superadmin && <p className="text-xs text-slate">Superadmin selalu admin di semua modul.</p>}
              {!bot && izinAbsen && (
                <>
                  <Switch isSelected={izinAbsen.includes(akun.id)} isDisabled={sibuk !== ''} onChange={(v) => void simpan('absen', () => ubahIzinAbsen(akun.id, v), v ? 'Boleh mengubah absen.' : 'Izin ubah absen dicabut.')}>
                    Boleh mengubah absen (karyawan dan DW)
                  </Switch>
                  <p className="text-xs text-slate">Menambah hak di luar HR: isi absen DW, sahkan dan koreksi absen. HR tetap bisa walau ini mati. Layar DW juga butuh akses Teams modul DW.</p>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate">
              <p>Akun Pekerja Harian diaktifkan dari profilnya.</p>
              <Link to={`/kelola/karyawan/dw/${encodeURIComponent(orang.dw?.id ?? '')}`} className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}>Buka profil</Link>
            </div>
          )}
        </section>

        {bot && (
          <section className="flex flex-col gap-3">
            <div>
              <h3 className="text-base font-bold text-ink">Halaman HRIS</h3>
              <p className="text-sm text-slate">Akun bot ini dibatasi server untuk rekrutmen, jadi tidak ada sakelar per halaman. Matikan akunnya untuk menghentikan bot.</p>
            </div>
            <div className="rounded-xl bg-surface p-3 text-sm text-ink">
              <p className="font-semibold">Bisa</p>
              <p>Semua di Rekrutmen: pengajuan tim, lowongan, daftar calon, pipeline, wawancara, dan penawaran.</p>
              <p className="mt-2 font-semibold">Tidak bisa</p>
              <p>Menjadikan calon sebagai karyawan, dan semua halaman lain seperti gaji, absensi, dan data karyawan.</p>
            </div>
          </section>
        )}

        {!bot && punyaHris && (
        <section className="flex flex-col gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">Halaman HRIS</h3>
            <p className="text-sm text-slate">Matikan untuk menyembunyikan halaman dari orang ini. Sakelar yang menyala tidak menambah hak di luar perannya.</p>
          </div>
          {halamanBelumAda && <p role="alert" className="rounded-field bg-surface-yellow p-3 text-sm text-ink">Server belum mendukung akses per halaman. Pasang dulu pembaruan laksamana-api.</p>}
          {!halamanBelumAda && !halamanSiap && <p role="status" className="text-sm text-slate">Memuat akses halaman…</p>}
          {halamanSiap && grup.map((g) => (
            <div key={g.judul} role="group" aria-label={g.judul} className="rounded-xl bg-surface p-3">
              <p className="text-[12.5px] font-bold tracking-wider text-slate uppercase">{g.judul}</p>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {g.halaman.map((p) => (
                  <Switch
                    key={p.kunci}
                    isSelected={!ditutup.includes(p.kunci)}
                    isDisabled={sibuk !== ''}
                    onChange={(v) => void simpan(p.kunci, () => ubahHalamanAkun(orang.id, p.kunci, v), v ? `${p.label} dibuka.` : `${p.label} ditutup.`)}
                  >
                    {p.label}
                  </Switch>
                ))}
              </div>
            </div>
          ))}
        </section>
        )}

      </div>
    </LembarBawah>
  );
}

export default KelolaAkses;
