import { useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FloppyDisk } from '@phosphor-icons/react';
import {
  pesanError,
  type BarisTimOtomatis,
  type DampakTim,
  type HasilTerapkanTim,
  type JabatanResponse,
  type TimOtomatisResponse,
} from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useHalaman } from '../../lib/halaman';
import { Paginasi } from '../../komponen/Paginasi';

// Tim from Divisi + Jabatan labels. HR edits the labels, reviews each
// person's proposed Tim next to what it takes away, and applies per person.
// Nothing is written until "Terapkan"; a row that loses access needs its own
// confirmation, and the server enforces the same rule.

const KUNCI_TIM = ['kelola-tim-otomatis'] as const;

const galat = (e: unknown, cadangan: string) => (e instanceof ApiError ? pesanError(e.code, e.message) : cadangan);

/** Every loss of one change, as short Indonesian phrases. */
export function daftarHilang(d: DampakTim | null): string[] {
  if (!d) return [];
  return [
    ...d.akses_hilang.map((a) => `Akses ${a}`),
    ...d.tim_hilang.map((t) => `Tim beranda ${t}`),
    ...d.stock_hilang.map((s) => `Stok ${s}`),
    ...(d.jadwal ? [`Divisi jadwal ${d.jadwal.dari} → ${d.jadwal.ke}`] : []),
  ];
}

function daftarBaru(d: DampakTim | null): string[] {
  if (!d) return [];
  return [
    ...d.akses_baru.map((a) => `Akses ${a}`),
    ...d.tim_baru.map((t) => `Tim beranda ${t}`),
    ...d.stock_baru.map((s) => `Stok ${s}`),
  ];
}

type Pilihan = { nama: string; hilang: boolean };
interface MetaTim {
  total: number;
  semua: number;
  berbeda: number;
  /** Differing rows that lose no access, across every page. */
  aman: { user_id: string; nama: string }[];
}

const bisaDiterapkan = (b: BarisTimOtomatis) => b.tim_usulan !== null && !b.sama;

function LabelJabatan({ label, tersimpan }: { label: Record<string, string>; tersimpan: () => void }) {
  const jabatan = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'));
  const [ubahan, setUbahan] = useState<Record<string, string>>({});
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const daftar = [...(jabatan.data?.jabatan ?? [])]
    .filter((j) => j.aktif)
    .sort((a, b) => b.level_urutan - a.level_urutan || a.nama.localeCompare(b.nama));
  const jumlah = Object.keys(ubahan).length;

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.put('/hris/kelola/tim-otomatis/label', { label: ubahan });
      setUbahan({});
      setOk('Label tersimpan. Tim belum berubah; cek pratinjau lalu terapkan.');
      tersimpan();
    } catch (e) {
      setSalah(galat(e, 'Label belum tersimpan.'));
    } finally {
      setSibuk(false);
    }
  };

  return (
    <section aria-label="Label per jabatan" className={cardVariants()}>
      <CardTitle>Label per jabatan</CardTitle>
      <p className="mt-1 max-w-prose text-sm text-steel">
        Tim usulan = Divisi (Office untuk divisi kantor) + label jabatan. Pisahkan beberapa label dengan koma, misalnya{' '}
        <span className="font-medium text-ink">CEO</span> atau <span className="font-medium text-ink">Kasir, Head</span>.
        Kosongkan bila jabatan itu tidak perlu label.
      </p>
      <StatusAsync
        status={jabatan.isPending ? 'memuat' : jabatan.isError ? 'gagal' : 'siap'}
        kosong={daftar.length === 0}
        salah="Daftar jabatan belum dapat dimuat."
        cobaLagi={() => void jabatan.refetch()}
        offline={!navigator.onLine}
      >
        {() => (
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {daftar.map((j) => {
              const id = String(j.id);
              const nilai = ubahan[id] ?? label[id] ?? '';
              return (
                <li key={id} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="text-sm text-ink sm:w-48 sm:shrink-0">
                    {j.nama}
                    {j.level && <span className="block text-xs text-steel">{j.level}</span>}
                  </span>
                  <Input
                    value={nilai}
                    maxLength={120}
                    placeholder="Tanpa label"
                    aria-label={`Label Tim ${j.nama}`}
                    onChange={(e) => {
                      const v = e.target.value;
                      setOk('');
                      setUbahan((s) => {
                        const n = { ...s };
                        if (v === (label[id] ?? '')) delete n[id];
                        else n[id] = v;
                        return n;
                      });
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </StatusAsync>
      {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="mt-2 text-sm font-medium text-moss-dark">{ok}</p>}
      <div className="mt-3">
        <Button onClick={() => void simpan()} disabled={sibuk || jumlah === 0}>
          <FloppyDisk size={18} aria-hidden /> {jumlah > 0 ? `Simpan ${jumlah} label` : 'Simpan label'}
        </Button>
      </div>
    </section>
  );
}

function SelDampak({ b }: { b: BarisTimOtomatis }) {
  if (b.tim_usulan === null) return <Badge variant="tunggu">Divisi belum diisi</Badge>;
  if (b.sama) return <Badge variant="sukses">Sudah sesuai</Badge>;
  const hilang = daftarHilang(b.dampak);
  const baru = daftarBaru(b.dampak);
  if (hilang.length === 0 && baru.length === 0) return <span className="text-steel">Tidak ada akses yang berubah</span>;
  return (
    <ul className="flex flex-col gap-1">
      {hilang.map((h) => <li key={h}><Badge variant="tolak">Hilang: {h}</Badge></li>)}
      {baru.map((h) => <li key={h}><Badge variant="info">Baru: {h}</Badge></li>)}
    </ul>
  );
}

export function TimOtomatis() {
  const qc = useQueryClient();
  const daring = useDaring();
  const [bedaSaja, setBedaSaja] = useState(true);
  const hal = useHalaman();
  const jalur = `/hris/kelola/tim-otomatis?page=${hal.halaman}&per_page=${hal.per}${bedaSaja ? '&beda=1' : ''}`;
  const data = useQueryAman([...KUNCI_TIM, jalur], () => klien.halaman<TimOtomatisResponse, MetaTim>(jalur), { tahanData: true });
  // Picks survive a page change, so each keeps what the screen must still say about it.
  const [pilih, setPilih] = useState<Map<string, Pilihan>>(new Map());
  const [paham, setPaham] = useState<Set<string>>(new Set());
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [hasil, setHasil] = useState<HasilTerapkanTim[] | null>(null);

  const baris = data.data?.data.baris ?? [];
  const meta = data.data?.meta ?? null;
  const dipilih = [...pilih].map(([user_id, p]) => ({ user_id, ...p }));
  const belumPaham = dipilih.filter((b) => b.hilang && !paham.has(b.user_id));

  const ganti = (set: Set<string>, id: string, on: boolean) => {
    const n = new Set(set);
    if (on) n.add(id);
    else n.delete(id);
    return n;
  };
  const gantiPilih = (id: string, p: Pilihan | null) => setPilih((lama) => {
    const n = new Map(lama);
    if (p) n.set(id, p);
    else n.delete(id);
    return n;
  });
  const muatUlang = () => void qc.invalidateQueries({ queryKey: [...KUNCI_TIM] });

  const terapkan = async () => {
    setSibuk(true);
    setSalah('');
    setHasil(null);
    try {
      const ids = dipilih.map((b) => b.user_id);
      const r = await klien.post<{ hasil: HasilTerapkanTim[] }>('/hris/kelola/tim-otomatis/terapkan', {
        user_ids: ids,
        izinkan_hilang: ids.filter((id) => paham.has(id)),
      });
      setHasil(r.hasil);
      setPilih(new Map());
      setPaham(new Set());
      muatUlang();
    } catch (e) {
      setSalah(galat(e, 'Tim belum diterapkan. Tidak ada yang berubah untuk baris yang gagal.'));
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Tim otomatis" className={cardVariants({ variant: 'teal' })}>
        <Link to="/kelola/organisasi" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mb-2`}>
          <ArrowLeft size={16} aria-hidden /> Organisasi
        </Link>
        <h1 className="judul-halaman text-ink">Tim dari jabatan</h1>
        <p className="mt-1 max-w-prose text-base text-steel">
          Tim menentukan akses modul Jadwal, DW, stok, dan tim di beranda. Tim orang tidak berubah sampai kamu menekan
          Terapkan. Bila ada akses yang hilang, kamu harus mencentang konfirmasi untuk orang itu.
        </p>
      </section>

      <LabelJabatan label={data.data?.data.label ?? {}} tersimpan={muatUlang} />

      <section aria-label="Pratinjau Tim" className={cardVariants()}>
        <CardTitle>Pratinjau</CardTitle>
        <p className="mt-1 text-sm text-steel">
          {data.isPending ? 'Memuat karyawan.' : `${meta?.berbeda ?? 0} dari ${meta?.semua ?? 0} karyawan aktif punya Tim yang berbeda dari usulan.`}
        </p>
        <div className="mt-2 flex flex-col gap-3 md:flex-row md:items-center">
          <Checkbox isSelected={bedaSaja} onChange={(on) => { setBedaSaja(on); hal.keAwal(); }}>Yang berbeda saja</Checkbox>
          <Button
            variant="outline"
            onClick={() => setPilih(new Map((meta?.aman ?? []).map((b) => [b.user_id, { nama: b.nama, hilang: false }])))}
            disabled={(meta?.aman.length ?? 0) === 0}
          >
            Pilih yang tanpa akses hilang
          </Button>
        </div>
        <StatusAsync
          status={data.isPending ? 'memuat' : data.isError ? 'gagal' : 'siap'}
          kosong={(meta?.total ?? 0) === 0}
          salah={data.error ? galat(data.error, 'Pratinjau belum dapat dimuat.') : ''}
          cobaLagi={() => void data.refetch()}
          offline={!daring}
        >
          {() => (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-steel">
                    <th scope="col" className="w-10 py-1 pr-2 font-medium"><span className="sr-only">Pilih</span></th>
                    <th scope="col" className="py-1 pr-2 font-medium">Karyawan</th>
                    <th scope="col" className="py-1 pr-2 font-medium">Tim sekarang</th>
                    <th scope="col" className="py-1 pr-2 font-medium">Tim usulan</th>
                    <th scope="col" className="py-1 pr-2 font-medium">Yang berubah</th>
                  </tr>
                </thead>
                <tbody>
                  {baris.map((b) => {
                    const bisa = bisaDiterapkan(b);
                    const terpilih = pilih.has(b.user_id);
                    const hilang = b.dampak?.ada_yang_hilang === true;
                    return (
                      <tr key={b.user_id} className="border-t border-hairline-soft align-top text-ink">
                        <td className="py-2 pr-2">
                          {bisa && (
                            <Checkbox
                              isSelected={terpilih}
                              onChange={(on) => gantiPilih(b.user_id, on ? { nama: b.nama, hilang } : null)}
                              aria-label={`Pilih ${b.nama}`}
                            />
                          )}
                        </td>
                        <td className="py-2 pr-2">
                          {b.nama}
                          <span className="block text-xs text-steel">{[b.divisi, b.jabatan].filter(Boolean).join(' · ') || 'Tanpa divisi'}</span>
                        </td>
                        <td className="py-2 pr-2">{b.tim_sekarang || <span className="text-steel">Kosong</span>}</td>
                        <td className="py-2 pr-2">{b.tim_usulan ?? <span className="text-steel">-</span>}</td>
                        <td className="py-2 pr-2">
                          <SelDampak b={b} />
                          {bisa && hilang && terpilih && (
                            <div className="mt-2">
                              <Checkbox
                                isSelected={paham.has(b.user_id)}
                                onChange={(on) => setPaham((s) => ganti(s, b.user_id, on))}
                              >
                                Saya paham akses ini hilang
                              </Checkbox>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </StatusAsync>
        {(meta?.total ?? 0) > 0 && <Paginasi {...hal} total={meta?.total ?? 0} satuan="orang" sibuk={data.isFetching} className="mt-3" />}
        {belumPaham.length > 0 && (
          <p role="alert" className="mt-3 text-sm font-medium text-coral-dark">
            Centang konfirmasi untuk {belumPaham.map((b) => b.nama).join(', ')}, atau batalkan pilihannya.
          </p>
        )}
        {salah !== '' && <p role="alert" className="mt-3 text-sm font-medium text-coral-dark">{salah}</p>}
        <div className="mt-3">
          <Button onClick={() => void terapkan()} disabled={sibuk || dipilih.length === 0 || belumPaham.length > 0}>
            {dipilih.length > 0 ? `Terapkan ke ${dipilih.length} orang` : 'Terapkan'}
          </Button>
        </div>
        {hasil !== null && (
          <section aria-label="Hasil" className="mt-4">
            <CardTitle>Hasil</CardTitle>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {hasil.map((h) => (
                <li key={h.user_id} className="flex flex-wrap items-center gap-2">
                  <Badge variant={h.status === 'diterapkan' ? 'sukses' : h.status === 'sama' ? 'netral' : 'tunggu'}>
                    {h.status === 'diterapkan' ? 'Diterapkan' : h.status === 'sama' ? 'Sudah sesuai' : 'Dilewati'}
                  </Badge>
                  <span className="text-ink">{h.nama}</span>
                  <span className="text-steel">{h.pesan}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
    </div>
  );
}
