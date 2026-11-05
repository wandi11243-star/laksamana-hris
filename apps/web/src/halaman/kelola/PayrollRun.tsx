import { useMemo, useState } from 'react';
import { Bank, Download, FileText, Lock } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { KonfirmasiBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import {
  bacaRun,
  daftarKlaim,
  daftarLembur,
  kunciRun,
  muatPengaturan,
  rapelRun,
  setujuRun,
  susunRun,
  unduhExportRun,
  unduhFileBank,
  type MasukanBaris,
  type RunBaca,
} from '../../lib/payroll-api';
import { useQueryAman } from '../../lib/query-aman';

// Payroll run: HR drafts, Finance approves, the owner locks. Every figure comes
// from the server. Opening the screen only reads; a draft is written when HR
// presses Susun draf, so looking at a month can never void its approval.

export interface KehadiranBaris {
  hadir: number;
  hariKerja: number;
  alpa: number;
  telat: number;
  masaKerja: number;
  /** Empty = THR follows the feast-date window; a figure overrides it. */
  thrManual: string;
}

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

/** Editable row values: what HR typed, else what the server stored for the month. */
export function kehadiranAwal(run: RunBaca): Record<string, KehadiranBaris> {
  const masukan = new Map(run.masukan.baris.map((m) => [m.user_id, m]));
  return Object.fromEntries(
    run.baris.map((b) => {
      const m = masukan.get(b.kru);
      return [
        b.kru,
        {
          hadir: b.hadir,
          hariKerja: b.hariKerja,
          alpa: m?.alpa_hari ?? 0,
          telat: m?.telat_kali ?? 0,
          masaKerja: b.masaKerja,
          thrManual: m?.thr_manual === null || m?.thr_manual === undefined ? '' : String(m.thr_manual),
        },
      ];
    }),
  );
}

/** Body rows for susun. Masa kerja stays null (server computes it) until HR overrides it. */
export function barisSusun(run: RunBaca, nilai: Record<string, KehadiranBaris>): MasukanBaris[] {
  const masukan = new Map(run.masukan.baris.map((m) => [m.user_id, m]));
  return run.baris.map((b) => {
    const v = nilai[b.kru];
    if (!v) return { user_id: b.kru, hadir: b.hadir, hari_kerja: b.hariKerja };
    return {
      user_id: b.kru,
      hadir: v.hadir,
      hari_kerja: v.hariKerja,
      alpa_hari: v.alpa,
      telat_kali: v.telat,
      masa_kerja_bulan: v.masaKerja === b.masaKerja ? (masukan.get(b.kru)?.masa_kerja_bulan ?? null) : v.masaKerja,
      thr_manual: v.thrManual.trim() === '' ? null : Number(v.thrManual),
    };
  });
}

const KOLOM_HADIR: { kunci: 'hadir' | 'hariKerja' | 'alpa' | 'telat' | 'masaKerja'; label: string }[] = [
  { kunci: 'hadir', label: 'Hadir' },
  { kunci: 'hariKerja', label: 'Hari kerja' },
  { kunci: 'alpa', label: 'Alpa' },
  { kunci: 'telat', label: 'Telat' },
  { kunci: 'masaKerja', label: 'Masa kerja' },
];

export function PayrollRun() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const [hariRaya, setHariRaya] = useState<string | null>(null);
  const [ubahan, setUbahan] = useState<Record<string, KehadiranBaris>>({});
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [tanyaKunci, setTanyaKunci] = useState(false);
  const [rapelKru, setRapelKru] = useState('');
  const [rapelNominal, setRapelNominal] = useState('');
  const daring = useDaring();

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const runQ = useQueryAman(['payroll-run', bulan], () => bacaRun(bulan));
  const antreanQ = useQueryAman(['payroll-run-antrean', bulan], async () => {
    const [lembur, klaim] = await Promise.all([daftarLembur(bulan), daftarKlaim(bulan)]);
    const menunggu = (s: string) => s === 'menunggu-kepala' || s === 'menunggu-hr';
    return { lembur: lembur.filter((r) => menunggu(r.status)).length, klaim: klaim.filter((r) => menunggu(r.status)).length };
  });

  const run = runQ.data ?? null;
  const awal = useMemo(() => (run ? kehadiranAwal(run) : {}), [run]);
  const nilai = useMemo(() => ({ ...awal, ...ubahan }), [awal, ubahan]);
  const hariRayaAktif = hariRaya ?? run?.masukan.hari_raya ?? '';
  const terkunci = run?.status === 'TERKUNCI';
  const berubah = Object.keys(ubahan).length > 0 || (hariRaya !== null && hariRaya !== (run?.masukan.hari_raya ?? ''));
  const antrean = (antreanQ.data?.lembur ?? 0) + (antreanQ.data?.klaim ?? 0);

  const gantiBulan = (v: string) => {
    setBulan(v);
    setUbahan({});
    setHariRaya(null);
    setSalah('');
    setOk('');
  };

  const ubahHadir = (kru: string, patch: Partial<KehadiranBaris>) => {
    const dasar = nilai[kru];
    if (dasar) setUbahan((s) => ({ ...s, [kru]: { ...dasar, ...patch } }));
  };

  const jalankan = async (aksi: () => Promise<string>, gagal: string) => {
    if (sibuk) return;
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      setOk(await aksi());
      void runQ.refetch();
      void antreanQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : gagal);
    } finally {
      setSibuk(false);
    }
  };

  const susun = () =>
    jalankan(async () => {
      if (!run) return '';
      const tadinyaSetuju = run.disetujui_finance;
      const hasil = await susunRun(bulan, { hari_raya: hariRayaAktif === '' ? null : hariRayaAktif, baris: barisSusun(run, nilai) });
      setUbahan({});
      setHariRaya(null);
      return tadinyaSetuju && !hasil.disetujui_finance
        ? 'Draf disusun. Angkanya berubah, jadi persetujuan Finance gugur dan perlu diulang.'
        : 'Draf disusun.';
    }, 'Gagal menyusun draf.');

  const setujui = () =>
    jalankan(async () => {
      const hasil = await setujuRun(bulan);
      return `Persetujuan tercatat oleh ${hasil.disetujui_finance_oleh}.`;
    }, 'Gagal menyimpan persetujuan.');

  const kunci = () =>
    jalankan(async () => {
      const hasil = await kunciRun(bulan);
      setTanyaKunci(false);
      return `Run ${hasil.bulan} terkunci oleh ${hasil.kunci_oleh}.`;
    }, 'Gagal mengunci run.');

  const kirimRapel = () =>
    jalankan(async () => {
      const selisih = Math.round(Number(rapelNominal));
      if (rapelKru === '' || !Number.isFinite(selisih) || selisih === 0) throw new Error('Pilih kru dan isi selisih selain nol.');
      const hasil = await rapelRun(bulan, { user_id: rapelKru, selisih });
      setRapelKru('');
      setRapelNominal('');
      return `Rapel ${rp(hasil.selisih)} dibayar di run ${hasil.bulanTarget}.`;
    }, 'Gagal membuat rapel.');

  const ekspor = async () => {
    if (eksporSibuk || !run || run.baris.length === 0) return;
    setEksporSibuk(true);
    setSalah('');
    try {
      if (terkunci) {
        await unduhExportRun(bulan);
      } else {
        const lembar = run.baris.map(({ kru, nama, bank, rekening, slip }) => ({ kru, nama, bank, rekening, ...slip }));
        await eksporXlsx(`payroll-${bulan}-draft.xlsx`, [[bulan, lembar]]);
      }
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengekspor.');
    } finally {
      setEksporSibuk(false);
    }
  };

  const unduhBank = async () => {
    setEksporSibuk(true);
    setSalah('');
    try {
      await unduhFileBank(bulan);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengunduh file bank.');
    } finally {
      setEksporSibuk(false);
    }
  };

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Run payroll</h1>
        <StatusAsync
          status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan payroll."
          cobaLagi={() => pengaturanQ.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const lencana = terkunci
    ? { varian: 'sukses' as const, teks: 'Terkunci' }
    : run?.status === 'REVIEW'
      ? { varian: 'info' as const, teks: 'Disetujui Finance' }
      : run?.status === 'DRAF'
        ? { varian: 'tunggu' as const, teks: 'Draf' }
        : { varian: 'netral' as const, teks: 'Belum disusun' };

  const baris = run?.baris ?? [];
  const perluSusun = !run || run.status === 'BELUM' || run.draf_berubah || berubah;
  const alasanKunci = perluSusun
    ? 'Susun draf dulu supaya angkanya tersimpan.'
    : run.status !== 'REVIEW'
      ? 'Minta Finance menyetujui draf dulu.'
      : antrean > 0
        ? `Masih ada ${antreanQ.data?.lembur ?? 0} lembur dan ${antreanQ.data?.klaim ?? 0} klaim menunggu putusan.`
        : '';

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Run payroll" className={cardVariants({ variant: 'kuning' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Lock size={18} aria-hidden /> HR susun - Finance setuju - pemilik kunci
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-[26px] font-semibold tracking-tight text-ink">Run payroll</h1>
          <Badge variant={lencana.varian}>{lencana.teks}</Badge>
        </div>
        <p className="mt-1 max-w-prose text-sm text-steel">
          THR proporsional ikut bila bulan run dalam H-{pengaturanQ.data.thrHMinus} Hari Raya, atau isi nominal per kru.
        </p>
        <p className="mt-3 text-sm text-steel">
          Total THP {baris.length > 0 ? <span className="text-[24px] font-semibold tracking-tight text-ink">{rp(run?.total_thp ?? 0)}</span> : <span className="font-medium text-ink">belum ada baris</span>}
          {baris.length > 0 && <span> · {baris.length} kru</span>}
        </p>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Periode" className={cardVariants()}>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Periode
            <Input type="month" value={bulan} onChange={(e) => gantiBulan(e.target.value)} />
          </Label>
          <Label>
            Hari Raya (untuk THR otomatis)
            <Input type="date" value={hariRayaAktif} onChange={(e) => setHariRaya(e.target.value)} disabled={terkunci} />
            <span className="text-xs font-normal text-steel">Dibayar H-{pengaturanQ.data.thrHMinus}; kosong berarti tanpa THR otomatis.</span>
          </Label>
        </CardContent>
        {run?.draf_berubah && !berubah && (
          <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            Data bulan ini berubah sejak draf disusun, misalnya struktur gaji, lembur, atau klaim. Susun ulang sebelum dikunci.
          </p>
        )}
        {!terkunci && antrean > 0 && (
          <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            {antreanQ.data?.lembur ?? 0} lembur dan {antreanQ.data?.klaim ?? 0} klaim masih menunggu putusan. Run tidak bisa dikunci sampai antrean kosong.
          </p>
        )}
      </section>

      <StatusAsync
        status={runQ.isPending ? 'memuat' : runQ.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah="Gagal memuat run payroll."
        cobaLagi={() => runQ.refetch()}
        offline={!daring}
      >
        {() => (
          <>
            {!terkunci && baris.length > 0 && (
              <section aria-label="Kehadiran dan THR per kru" className={cardVariants()}>
                <CardTitle>Kehadiran &amp; THR per kru</CardTitle>
                <p className="mt-1 text-sm text-steel">Ketik manual per baris, lalu Susun draf. Tanpa isian, kru dihitung hadir penuh 26 hari.</p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-sm">
                    <thead>
                      <tr className="text-left text-steel">
                        <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                        {KOLOM_HADIR.map((k) => (
                          <th key={k.kunci} scope="col" className="py-1 pr-2 text-right font-medium">{k.label}</th>
                        ))}
                        <th scope="col" className="py-1 pr-2 text-right font-medium">THR manual (Rp)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baris.map((b) => (
                        <tr key={b.kru} className="border-t border-hairline-soft text-ink">
                          <td className="py-1 pr-2">{b.nama}</td>
                          {KOLOM_HADIR.map((k) => (
                            <td key={k.kunci} className="py-1 pr-2 text-right">
                              <Input
                                type="number"
                                min={0}
                                className="ml-auto w-20 text-right"
                                value={nilai[b.kru]?.[k.kunci] ?? 0}
                                onChange={(e) => ubahHadir(b.kru, { [k.kunci]: Math.max(0, Number(e.target.value) || 0) })}
                                aria-label={`${k.label} ${b.nama}`}
                              />
                            </td>
                          ))}
                          <td className="py-1 pr-2 text-right">
                            <Input
                              inputMode="numeric"
                              className="ml-auto w-28 text-right"
                              value={nilai[b.kru]?.thrManual ?? ''}
                              onChange={(e) => ubahHadir(b.kru, { thrManual: e.target.value.replace(/[^0-9]/g, '') })}
                              aria-label={`THR manual ${b.nama}`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section aria-label="Slip gaji" className={cardVariants()}>
              <CardTitle>Slip gaji · {terkunci ? 'terkunci' : 'draf'}</CardTitle>
              {baris.length === 0 ? (
                <p className="mt-2 text-sm text-steel">Belum ada data. Mulai dari mengisi struktur gaji di layar Struktur gaji.</p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[880px] border-collapse text-sm">
                    <thead>
                      <tr className="text-left text-steel">
                        <th scope="col" className="py-1 pr-2 font-medium">Kru</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Pokok</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. jabatan</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Transport + makan</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. kehadiran</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Lembur</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">THR</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Klaim</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Rapel</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Tunj. pajak</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">PPh TER</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">BPJS kry.</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">Denda</th>
                        <th scope="col" className="py-1 pr-2 text-right font-medium">THP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baris.map(({ kru, nama, slip }) => (
                        <tr key={kru} className="border-t border-hairline-soft text-ink">
                          <td className="py-1 pr-2">{nama}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.pokok)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.tunjanganJabatan)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.transportMakan)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.tunjanganKehadiran)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.lembur)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.thr)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.klaim)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.rapel)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.tunjanganPajak)}</td>
                          <td className="py-1 pr-2 text-right">{rp(slip.pphTer)}</td>
                          <td className="py-1 pr-2 text-right">−{rp(slip.bpjsKaryawan.total)}</td>
                          <td className="py-1 pr-2 text-right">−{rp(slip.dendaTelat + slip.dendaAlpa)}</td>
                          <td className="py-1 pr-2 text-right font-semibold">{rp(slip.thp)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {!terkunci && (
                  <Button onClick={() => void susun()} disabled={sibuk || baris.length === 0} variant={perluSusun ? 'default' : 'outline'}>
                    <FileText size={18} aria-hidden /> Susun draf
                  </Button>
                )}
                <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk || baris.length === 0}>
                  <Download size={18} aria-hidden /> {eksporSibuk ? 'Mengekspor…' : terkunci ? 'Ekspor Excel' : 'Ekspor Excel draf'}
                </Button>
                {terkunci && (
                  <Button variant="outline" onClick={() => void unduhBank()} disabled={eksporSibuk}>
                    <Bank size={18} aria-hidden /> Unduh file bank
                  </Button>
                )}
              </div>
            </section>

            {!terkunci && baris.length > 0 && (
              <section aria-label="Persetujuan" className={cardVariants()}>
                <CardTitle>Persetujuan</CardTitle>
                <p className="mt-1 text-sm text-steel">
                  {run?.disetujui_finance ? `Disetujui Finance oleh ${run.disetujui_finance_oleh}.` : 'Finance memeriksa draf yang sudah disusun, lalu pemilik mengunci.'}
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Button variant="outline" onClick={() => void setujui()} disabled={sibuk || perluSusun || run?.disetujui_finance === true}>
                    Setujui draf
                  </Button>
                  <Button onClick={() => setTanyaKunci(true)} disabled={sibuk || alasanKunci !== ''}>
                    <Lock size={18} aria-hidden /> Kunci run
                  </Button>
                </div>
                {alasanKunci !== '' && <p className="mt-2 text-sm text-steel">{alasanKunci}</p>}
              </section>
            )}

            {terkunci && baris.length > 0 && (
              <section aria-label="Rapel koreksi" className={cardVariants()}>
                <CardTitle>Rapel koreksi</CardTitle>
                <p className="mt-1 text-sm text-steel">Run terkunci tidak berubah. Selisih (positif kurang bayar, negatif lebih bayar) dibayar di run berikutnya.</p>
                <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Label>
                    Kru
                    <NativeSelect value={rapelKru} onChange={(e) => setRapelKru(e.target.value)} aria-label="Kru rapel">
                      <option value="">Pilih kru</option>
                      {baris.map((b) => (
                        <option key={b.kru} value={b.kru}>{b.nama}</option>
                      ))}
                    </NativeSelect>
                  </Label>
                  <Label>
                    Selisih (Rp, bisa negatif)
                    <Input inputMode="numeric" value={rapelNominal} onChange={(e) => setRapelNominal(e.target.value)} placeholder="Contoh: 50000 atau -20000" />
                  </Label>
                </CardContent>
                <div className="mt-2">
                  <Button size="sm" onClick={() => void kirimRapel()} disabled={sibuk}>
                    Kirim rapel
                  </Button>
                </div>
              </section>
            )}
          </>
        )}
      </StatusAsync>

      {/* Lock sheet: the backdrop never closes it and sibuk blocks Escape + X,
          so a double tap cannot lock twice. */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        terbuka={tanyaKunci}
        tutup={() => { if (!sibuk) setTanyaKunci(false); }}
        judul="Kunci run?"
        sibuk={sibuk}
      >
        <KonfirmasiBuang
          judul={`Kunci run ${bulan}?`}
          deskripsi="Mengunci run membekukan slip bulan ini. Perubahan setelah dikunci tidak mengubah slip; selisihnya dicatat sebagai rapel bulan berikutnya."
          teksLanjut="Kembali"
          teksBuang={sibuk ? 'Mengunci…' : 'Kunci run'}
          lanjut={() => setTanyaKunci(false)}
          buang={() => void kunci()}
          sibuk={sibuk}
        />
      </LembarBawah>
    </div>
  );
}
