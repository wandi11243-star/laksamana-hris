import { useEffect, useMemo, useState } from 'react';
import { FloppyDisk, MagnifyingGlass, Wallet } from '@phosphor-icons/react';
import type { Karyawan, KaryawanDetail } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { hitungGaji, type StatusKaryawan } from '../../lib/payroll/hitung';
import { getPengaturan } from '../../lib/payroll-store/pengaturan';
import { muatStrukturServer, simpanStrukturServer } from '../../lib/payroll-api';
import { ambilStruktur, simpanStruktur, strukturDummy } from '../../lib/payroll-store/simpan';
import type { StrukturGaji } from '../../lib/payroll-store/tipe';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';

// Extra identity/bank fields the engine never reads: kept in a tiny
// per-employee localStorage record next to the saved structure.
export interface MetaStruktur {
  rekening: string;
  bank: string;
  npwp: string;
  ptkp: string;
  status: StatusKaryawan;
}

const META_AWAL: MetaStruktur = { rekening: '', bank: 'BCA', npwp: '', ptkp: 'TK/0', status: 'tetap' };
const KUNCI_META = 'hris_payroll_meta_v1';
const PTKP_OPSI = ['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'];

export function bacaMeta(id: string): MetaStruktur {
  try {
    const semua = JSON.parse(localStorage.getItem(KUNCI_META) ?? '{}') as Record<string, MetaStruktur>;
    const m = semua[id];
    if (typeof m !== 'object' || m === null) return { ...META_AWAL };
    return {
      rekening: typeof m.rekening === 'string' ? m.rekening : '',
      bank: typeof m.bank === 'string' && m.bank !== '' ? m.bank : 'BCA',
      npwp: typeof m.npwp === 'string' ? m.npwp : '',
      ptkp: typeof m.ptkp === 'string' && m.ptkp !== '' ? m.ptkp : 'TK/0',
      status: m.status === 'probation' ? 'probation' : 'tetap',
    };
  } catch {
    return { ...META_AWAL };
  }
}

function simpanMeta(id: string, m: MetaStruktur): void {
  try {
    const semua = JSON.parse(localStorage.getItem(KUNCI_META) ?? '{}') as Record<string, MetaStruktur>;
    semua[id] = m;
    localStorage.setItem(KUNCI_META, JSON.stringify(semua));
  } catch {
    // Preview-only persistence: a full disk never blocks the salary save.
  }
}

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

const rp = (n: number): string => `Rp${n.toLocaleString('id-ID')}`;

type KunciKomponen = 'tunjanganJabatan' | 'tunjanganTransport' | 'tunjanganMakan' | 'tunjanganKehadiran';

const KOMPONEN: { kunci: KunciKomponen; label: string; pendek: string }[] = [
  { kunci: 'tunjanganJabatan', label: 'Tunjangan jabatan (Rp)', pendek: 'Jabatan' },
  { kunci: 'tunjanganTransport', label: 'Tunjangan transport (Rp)', pendek: 'Transport' },
  { kunci: 'tunjanganMakan', label: 'Tunjangan makan (Rp)', pendek: 'Makan' },
  { kunci: 'tunjanganKehadiran', label: 'Tunjangan kehadiran (Rp)', pendek: 'Kehadiran' },
];

// Itemized salary structure (Task 3): base pay + four allowances with the
// A3 tax/BPJS matrix, TER category, probation toggle, bank/NPWP/PTKP, and a
// live net-up preview. Dummy Rp 3jt until HR types a real figure.
export function PayrollStruktur() {
  const [userId, setUserId] = useState('');
  const [dimuat, setDimuat] = useState<string | null>(null);
  const [draft, setDraft] = useState<StrukturGaji | null>(null);
  const [meta, setMeta] = useState<MetaStruktur>(META_AWAL);
  const [telat, setTelat] = useState('0');
  const [alpa, setAlpa] = useState('0');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [cari, setCari] = useState('');
  const [q, setQ] = useState('');
  const [dipilih, setDipilih] = useState<Karyawan | KaryawanDetail | null>(null);
  const daring = useDaring();

  // Cari nama menyusul tiap jeda ketik (pola sama seperti DaftarKaryawan).
  useEffect(() => {
    const t = window.setTimeout(() => setQ(cari.trim()), 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  // Deep-link dari Tab Gaji profil (?id=:userId): isi otomatis + auto-Muat.
  // Dibaca dari window.location agar tidak butuh Router (tes render polos).
  useEffect(() => {
    try {
      const idAwal = new URLSearchParams(window.location.search).get('id')?.trim() ?? '';
      if (idAwal !== '') {
        setUserId(idAwal);
        setDimuat(idAwal);
      }
    } catch {
      // Tanpa query: HR memakai kolom cari nama di bawah.
    }
    // Sekali saat mount saja; pilihan berikutnya milik HR.
  }, []);

  const cariQ = useQueryAman(
    ['payroll-struktur-cari', q],
    () => klien.get<Karyawan[]>(`/hris/kelola/karyawan?status=aktif${q !== '' ? `&q=${encodeURIComponent(q)}` : ''}`),
    { enabled: q.length >= 2 },
  );

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());
  // Server switch is part of the key so flipping sumberData refetches.
  const server = pengaturanQ.data?.sumberData === 'server';

  const strukturQ = useQueryAman(
    ['payroll-struktur', dimuat ?? '', server ? 'server' : 'lokal'],
    async () => {
      const id = dimuat ?? '';
      if (server) {
        // Snapshot read: tunjangan[] + bank/PTKP mapped, never recomputed.
        const hasil = await muatStrukturServer(id);
        return {
          struktur: hasil.struktur,
          meta: {
            rekening: hasil.rekening,
            bank: hasil.bank !== '' ? hasil.bank : 'BCA',
            npwp: hasil.npwp,
            ptkp: hasil.ptkp,
            status: (hasil.probation ? 'probation' : 'tetap') as StatusKaryawan,
          } satisfies MetaStruktur,
        };
      }
      return { struktur: ambilStruktur(id), meta: bacaMeta(id) };
    },
    { enabled: dimuat !== null && dimuat !== '' },
  );

  useEffect(() => {
    if (dimuat && strukturQ.data) {
      setDraft(strukturQ.data.struktur);
      setMeta(strukturQ.data.meta);
      setSalah('');
      setOk('');
    }
  }, [dimuat, strukturQ.data]);

  // Kepala identitas untuk keyakinan HR: nama + divisi/jabatan + status.
  // Gagal diam-diam saat luring; struktur tetap bisa dimuat via ID manual.
  const karyawanQ = useQueryAman(
    ['payroll-struktur-karyawan', dimuat ?? ''],
    () => klien.get<KaryawanDetail>(`/hris/kelola/karyawan/${encodeURIComponent(dimuat ?? '')}`),
    { enabled: dimuat !== null && dimuat !== '' },
  );
  const kepala: Karyawan | KaryawanDetail | null = karyawanQ.data ?? dipilih;
  const pilihHasil = (k: Karyawan) => {
    setDipilih(k);
    setCari(k.nama);
    setUserId(k.user_id);
    setSalah('');
    setOk('');
    setDraft(null);
    setDimuat(k.user_id);
  };

  const p: StrukturGaji = draft ?? strukturQ.data?.struktur ?? strukturDummy();
  const ubah = (patch: Partial<StrukturGaji>) => {
    setDraft({ ...p, ...patch });
    setOk('');
  };
  const angka = (v: string): number => (v.trim() === '' ? 0 : Number(v));

  const slip = useMemo(() => {
    const pengaturan = pengaturanQ.data;
    if (!pengaturan) return null;
    const bulan = bulanBerjalan();
    return hitungGaji(
      {
        ...p,
        hadir: 26,
        hariKerja: 26,
        lemburJam: 0,
        klaimDisetujui: 0,
        alpaHari: angka(alpa),
        sakitHari: 0,
        telatKali: angka(telat),
        statusKaryawan: meta.status,
        rapel: 0,
        bulan,
        tahun: Number(bulan.slice(0, 4)),
      },
      pengaturan,
    );
  }, [pengaturanQ.data, p, meta.status, telat, alpa]);

  const muat = () => {
    const id = userId.trim();
    if (id === '') {
      setSalah('Cari nama karyawan dulu, lalu pilih dari hasil.');
      setOk('');
      return;
    }
    setSalah('');
    setOk('');
    setDraft(null);
    setDimuat(id);
  };

  const simpan = async () => {
    const id = (dimuat ?? userId).trim();
    if (id === '') {
      setSalah('Cari nama karyawan dulu, lalu pilih dari hasil.');
      setOk('');
      return;
    }
    const semua = [p.pokok, p.tunjanganJabatan.nilai, p.tunjanganTransport.nilai, p.tunjanganMakan.nilai, p.tunjanganKehadiran.nilai];
    if (!semua.every((n) => Number.isFinite(n) && n >= 0)) {
      setSalah('Nominal rupiah tidak boleh negatif.');
      setOk('');
      return;
    }
    try {
      if (server) {
        // PUT /struktur/:id: tunjangan[] + bank/PTKP in one write.
        const hasil = await simpanStrukturServer(id, p, {
          bank: meta.bank,
          rekening: meta.rekening,
          npwp: meta.npwp,
          ptkp: meta.ptkp,
          probation: meta.status === 'probation',
        });
        setDraft(hasil.struktur);
      } else {
        simpanStruktur(id, p);
        simpanMeta(id, meta);
      }
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan struktur.');
      setOk('');
      return;
    }
    setSalah('');
    setOk(`Struktur gaji ${id} tersimpan.`);
    setDimuat(id);
    void strukturQ.refetch();
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Struktur gaji" className={cardVariants({ variant: 'teal' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Wallet size={18} aria-hidden /> Langkah 1: muat karyawan, Langkah 2: isi komponen
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Struktur gaji</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Gaji pokok dan tunjangan per karyawan. Centang matriks pajak/BPJS per komponen; semua ikut keduanya secara bawaan.
        </p>
        {slip && (
          <p className="mt-3 text-sm text-steel">
            Perkiraan bersih (hadir penuh 26 hari): <span className="text-[22px] font-semibold tracking-tight text-ink">{rp(slip.thp)}</span>
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => void simpan()}>
            <FloppyDisk size={18} aria-hidden /> Simpan struktur
          </Button>
        </div>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Karyawan" className={cardVariants()}>
        <CardContent className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]">
            <Label>
              Cari nama karyawan
              <Input
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Ketik nama, minimal 2 huruf"
                role="combobox"
                aria-expanded={(cariQ.data ?? []).length > 0}
                aria-controls="payroll-cari-hasil"
                aria-autocomplete="list"
              />
            </Label>
            <Button onClick={muat} variant="outline" className="self-end">
              <MagnifyingGlass size={18} aria-hidden /> Muat
            </Button>
          </div>
          {q.length >= 2 && (cariQ.isPending || cariQ.isError) && (
            <p role="status" className="text-sm text-steel">
              {cariQ.isPending ? 'Mencari karyawan…' : 'Pencarian gagal. Coba lagi atau pakai ID manual di bawah.'}
            </p>
          )}
          {q.length >= 2 && cariQ.data && (
            cariQ.data.length === 0 ? (
              <p role="status" className="text-sm text-steel">Tidak ada karyawan aktif dengan nama itu.</p>
            ) : (
              <ul id="payroll-cari-hasil" role="listbox" aria-label="Hasil cari karyawan" className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {cariQ.data.slice(0, 20).map((k) => (
                  <li key={k.user_id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={dimuat === k.user_id}
                      onClick={() => pilihHasil(k)}
                      className={`baris-tekan flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left ${dimuat === k.user_id ? 'bg-yellow-light' : 'hover:bg-surface'}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">{k.nama}</span>
                        <span className="block truncate text-xs text-steel">
                          {[k.divisi?.nama, k.jabatan?.nama].filter(Boolean).join(' · ') || 'Belum dipetakan'}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-medium text-steel">{dimuat === k.user_id ? 'Dipilih' : 'Pilih'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
          {kepala && dimuat && (
            <div className="rounded-xl bg-surface px-3 py-2 text-sm" aria-live="polite">
              <p className="font-semibold text-ink">{kepala.nama}</p>
              <p className="text-steel">
                {[kepala.divisi?.nama, kepala.jabatan?.nama].filter(Boolean).join(' · ') || 'Belum dipetakan'}
                {' · '}{kepala.status_kerja || 'Status belum diisi'}
              </p>
            </div>
          )}
          <details className="rounded-xl border border-hairline-soft px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium text-steel">Cari pakai ID manual</summary>
            <Label className="mt-2 block">
              ID karyawan
              <Input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="mis. u9" />
            </Label>
            <p className="mt-1 text-xs text-steel">Cadangan saat pencarian nama tidak ketemu atau saat luring.</p>
          </details>
        </CardContent>
        {dimuat && (strukturQ.isPending || strukturQ.isError) && (
          <StatusAsync
            status={strukturQ.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah="Gagal memuat struktur tersimpan."
            cobaLagi={() => strukturQ.refetch()}
            offline={!daring}
          >{() => null}</StatusAsync>
        )}
      </section>

      <section aria-label="Komponen gaji" className={cardVariants()}>
        <CardTitle>Komponen gaji</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Gaji pokok (Rp)
            <Input type="number" min={0} value={p.pokok} onChange={(e) => ubah({ pokok: angka(e.target.value) })} />
          </Label>
          <Label>
            Kategori TER
            <NativeSelect
              value={p.kategoriTer}
              onChange={(e) => ubah({ kategoriTer: e.target.value as StrukturGaji['kategoriTer'] })}
              aria-label="Kategori TER"
            >
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
            </NativeSelect>
          </Label>
          {KOMPONEN.map((k) => (
            <div key={k.kunci} className="flex flex-col gap-2 rounded-xl border border-hairline-soft p-3">
              <Label>
                {k.label}
                <Input
                  type="number"
                  min={0}
                  value={p[k.kunci].nilai}
                  onChange={(e) => ubah({ [k.kunci]: { ...p[k.kunci], nilai: angka(e.target.value) } })}
                />
              </Label>
              <div className="flex flex-wrap gap-x-4">
                <Checkbox
                  isSelected={p[k.kunci].kenaPajak}
                  onChange={(v) => ubah({ [k.kunci]: { ...p[k.kunci], kenaPajak: v } })}
                >
                  {k.pendek} kena pajak
                </Checkbox>
                <Checkbox
                  isSelected={p[k.kunci].kenaBpjs}
                  onChange={(v) => ubah({ [k.kunci]: { ...p[k.kunci], kenaBpjs: v } })}
                >
                  {k.pendek} kena BPJS
                </Checkbox>
              </div>
            </div>
          ))}
        </CardContent>
      </section>

      <section aria-label="Status dan bank" className={cardVariants()}>
        <CardTitle>Status &amp; bank</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Status karyawan
            <NativeSelect
              value={meta.status}
              onChange={(e) => { setMeta({ ...meta, status: e.target.value as StatusKaryawan }); setOk(''); }}
              aria-label="Status karyawan"
            >
              <option value="probation">Probation (denda aktif)</option>
              <option value="tetap">Lulus (tetap)</option>
            </NativeSelect>
            <span className="text-xs font-normal text-steel">Denda telat/alpa hanya untuk probation.</span>
          </Label>
          <Label>
            Bank
            <NativeSelect
              value={meta.bank}
              onChange={(e) => { setMeta({ ...meta, bank: e.target.value }); setOk(''); }}
              aria-label="Bank rekening"
            >
              <option value="BCA">BCA</option>
              <option value="BRI">BRI</option>
              <option value="Mandiri">Mandiri</option>
              <option value="BNI">BNI</option>
            </NativeSelect>
          </Label>
          <Label>
            Nomor rekening
            <Input value={meta.rekening} onChange={(e) => setMeta({ ...meta, rekening: e.target.value })} placeholder="No. rekening" />
          </Label>
          <Label>
            NPWP
            <Input value={meta.npwp} onChange={(e) => setMeta({ ...meta, npwp: e.target.value })} placeholder="16 digit" />
          </Label>
          <Label>
            PTKP
            <NativeSelect
              value={meta.ptkp}
              onChange={(e) => { setMeta({ ...meta, ptkp: e.target.value }); setOk(''); }}
              aria-label="PTKP"
            >
              {PTKP_OPSI.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </NativeSelect>
          </Label>
        </CardContent>
      </section>

      <section aria-label="Simulasi denda" className={cardVariants()}>
        <CardTitle>Simulasi denda probation</CardTitle>
        <p className="mt-1 text-sm text-steel">Untuk melihat pengaruh denda di preview; bukan potongan yang tersimpan.</p>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Simulasi telat (kali)
            <Input type="number" min={0} value={telat} onChange={(e) => setTelat(e.target.value)} />
          </Label>
          <Label>
            Simulasi alpa (hari)
            <Input type="number" min={0} value={alpa} onChange={(e) => setAlpa(e.target.value)} />
          </Label>
        </CardContent>
      </section>

      <section aria-label="Preview gaji" className={cardVariants({ variant: 'kuning' })}>
        <CardTitle>Preview gaji</CardTitle>
        {pengaturanQ.isPending || pengaturanQ.isError ? (
          <StatusAsync
            status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah="Gagal memuat pengaturan payroll."
            cobaLagi={() => pengaturanQ.refetch()}
            offline={!daring}
          >{() => null}</StatusAsync>
        ) : slip && (
          <>
            <p className="mt-2 text-sm text-steel">
              Perkiraan bersih (net-up, hadir penuh 26 hari{pengaturanQ.data ? `, pembulatan ${pengaturanQ.data.pembulatan}` : ''}):
            </p>
            <p data-testid="preview-thp" className="text-[28px] font-semibold tracking-tight text-ink">{rp(slip.thp)}</p>
            <ul className="mt-2 flex flex-col gap-1 text-sm text-ink">
              <li className="flex justify-between"><span>Pokok</span><span>{rp(slip.pokok)}</span></li>
              <li className="flex justify-between"><span>Tunjangan jabatan</span><span>{rp(slip.tunjanganJabatan)}</span></li>
              <li className="flex justify-between"><span>Transport + makan</span><span>{rp(slip.transportMakan)}</span></li>
              <li className="flex justify-between"><span>Tunjangan kehadiran</span><span>{rp(slip.tunjanganKehadiran)}</span></li>
              <li className="flex justify-between"><span>Tunjangan pajak (PPh TER)</span><span>{rp(slip.tunjanganPajak)}</span></li>
              <li className="flex justify-between"><span>BPJS karyawan</span><span>−{rp(slip.bpjsKaryawan.total)}</span></li>
              {(slip.dendaTelat > 0 || slip.dendaAlpa > 0) && (
                <li className="flex justify-between text-coral-dark"><span>Denda probation</span><span>−{rp(slip.dendaTelat + slip.dendaAlpa)}</span></li>
              )}
            </ul>
          </>
        )}
      </section>

      <div>
        <Button onClick={() => void simpan()}>
          <FloppyDisk size={18} aria-hidden /> Simpan struktur
        </Button>
      </div>
    </div>
  );
}
