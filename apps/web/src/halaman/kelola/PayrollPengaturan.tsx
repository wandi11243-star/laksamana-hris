import { useState } from 'react';
import { FloppyDisk, GearSix, Plus, Trash } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import {
  getAuditPengaturan,
  getPengaturan,
  simpanPengaturan,
  validasiPengaturan,
  type BarisTer,
  type JejakAuditPengaturan,
  type KategoriKlaim,
  type PengaturanPayroll,
  type TabelBpjsTahun,
} from '../../lib/payroll-store/pengaturan';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';

const LABEL_KATEGORI: Record<KategoriKlaim, string> = {
  bbm: 'BBM',
  parkir: 'Parkir',
  atk: 'ATK',
  medis: 'Medis',
  dinas: 'Dinas',
};
const KATEGORI: KategoriKlaim[] = ['bbm', 'parkir', 'atk', 'medis', 'dinas'];

// Payroll settings form: every business number the engine uses is edited
// here and saved through simpanPengaturan (versioned + audited). Nothing
// on this screen talks to the network; the store is local-first.
export function PayrollPengaturan() {
  const q = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());
  const [draft, setDraft] = useState<PengaturanPayroll | null>(null);
  const [jabatanTeks, setJabatanTeks] = useState<string | null>(null);
  const [audit, setAudit] = useState<JejakAuditPengaturan[]>(() => getAuditPengaturan());
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const daring = useDaring();

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengaturan payroll</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan payroll."
          cobaLagi={() => q.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const p: PengaturanPayroll = draft ?? q.data;
  const ubah = (patch: Partial<PengaturanPayroll>) => {
    setDraft({ ...p, ...patch });
    setOk('');
  };
  const angka = (v: string): number => (v.trim() === '' ? 0 : Number(v));

  const simpan = () => {
    // Range rules live in the store (validasiPengaturan); the form only
    // shows the first store error. The store write itself can still fail
    // (quota) — surface that message instead of a silent save.
    const galat = validasiPengaturan(p);
    if (galat.length > 0) {
      setSalah(galat[0] ?? 'Periksa kembali isian formulir.');
      setOk('');
      return;
    }
    try {
      simpanPengaturan(p);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
      setOk('');
      return;
    }
    // Read back: the store merges over defaults on save, so the form
    // should show exactly what the engine will later read.
    setDraft(getPengaturan());
    setJabatanTeks(null);
    setAudit(getAuditPengaturan());
    setSalah('');
    setOk('Pengaturan payroll tersimpan.');
    void q.refetch();
  };

  const ubahTer = (ti: number, bi: number, patch: Partial<BarisTer>) =>
    ubah({
      terPerTahun: p.terPerTahun.map((t, i) =>
        i === ti ? { ...t, baris: t.baris.map((b, j) => (j === bi ? { ...b, ...patch } : b)) } : t,
      ),
    });
  const ubahBpjs = (ti: number, patch: Partial<TabelBpjsTahun>) =>
    ubah({ bpjsPerTahun: p.bpjsPerTahun.map((t, i) => (i === ti ? { ...t, ...patch } : t)) });

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Pengaturan payroll" className={cardVariants({ variant: 'fitur' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <GearSix size={18} aria-hidden /> Mesin hitung membaca angka dari halaman ini
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Pengaturan payroll</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Semua angka gaji diatur di sini. Mesin hitung membaca angka dari halaman ini, bukan dari angka tetap di program.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge variant={p.sumberData === 'server' ? 'info' : 'netral'}>
            {p.sumberData === 'server' ? 'Mode server' : 'Mode lokal'}
          </Badge>
          <Button onClick={simpan}>
            <FloppyDisk size={18} aria-hidden /> Simpan pengaturan
          </Button>
        </div>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Sumber data" className={cardVariants()}>
        <CardTitle>Sumber data</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Mode payroll
            <NativeSelect
              value={p.sumberData}
              onChange={(e) => ubah({ sumberData: e.target.value as PengaturanPayroll['sumberData'] })}
              aria-label="Mode sumber data payroll"
            >
              <option value="lokal">Lokal (perangkat ini)</option>
              <option value="server">Server (API HRIS)</option>
            </NativeSelect>
            <span className="text-xs font-normal text-steel">Mode server memakai token masuk (hris_token) dan butuh koneksi.</span>
          </Label>
          <div className="flex items-end pb-1">
            <Badge variant={p.sumberData === 'server' ? 'info' : 'netral'}>
              {p.sumberData === 'server' ? 'Mode server' : 'Mode lokal'}
            </Badge>
          </div>
        </CardContent>
      </section>

      <section aria-label="Lembur dan periode" className={cardVariants({ variant: 'fitur' })}>
        <CardTitle>Lembur &amp; periode</CardTitle>
        <p className="mt-1 text-sm text-steel">Kelompok yang paling sering berubah tiap bulan. Cek ulang sebelum run.</p>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Tarif lembur per jam (Rp)
            <Input type="number" min={0} value={p.tarifLemburJam} onChange={(e) => ubah({ tarifLemburJam: angka(e.target.value) })} />
          </Label>
          <Label>
            Maks lembur per hari (jam)
            <Input type="number" min={1} value={p.maksLemburJamHari} onChange={(e) => ubah({ maksLemburJamHari: angka(e.target.value) })} />
          </Label>
          <Label>
            Pembagi gaji per jam
            <Input type="number" min={1} value={p.pembagiJam} onChange={(e) => ubah({ pembagiJam: angka(e.target.value) })} />
            <span className="text-xs font-normal text-steel">Untuk validasi/audit, bukan tarif bayar lembur.</span>
          </Label>
          <Label>
            Jam lembur untuk 1 hari off
            <Input type="number" min={1} value={p.overtimeLeaveJam} onChange={(e) => ubah({ overtimeLeaveJam: angka(e.target.value) })} />
          </Label>
          <Label>
            Masa berlaku off (bulan)
            <Input type="number" min={1} value={p.overtimeLeaveBerlakuBulan} onChange={(e) => ubah({ overtimeLeaveBerlakuBulan: angka(e.target.value) })} />
          </Label>
          <Label>
            Tanggal cut-off
            <Input type="number" min={1} max={31} value={p.cutOffTanggal} onChange={(e) => ubah({ cutOffTanggal: angka(e.target.value) })} />
            <span className="text-xs font-normal text-steel">Lembur/klaim setelah tanggal ini ikut bulan depan.</span>
          </Label>
          <Label>
            Pembulatan gaji
            <NativeSelect
              value={p.pembulatan}
              onChange={(e) => ubah({ pembulatan: e.target.value as PengaturanPayroll['pembulatan'] })}
              aria-label="Pembulatan gaji"
            >
              <option value="ratusan">Ratusan (Rp 100)</option>
              <option value="ribu">Ribu (Rp 1.000)</option>
              <option value="tanpa">Tanpa pembulatan</option>
            </NativeSelect>
          </Label>
          <Label>
            THR cair H- (hari)
            <Input type="number" min={0} max={30} value={p.thrHMinus} onChange={(e) => ubah({ thrHMinus: angka(e.target.value) })} />
          </Label>
        </CardContent>
      </section>

      <section aria-label="Bank" className={cardVariants()}>
        <CardTitle>Bank &amp; file transfer</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Bank utama
            <NativeSelect value={p.bankUtama} onChange={(e) => ubah({ bankUtama: e.target.value })} aria-label="Bank utama">
              <option value="BCA">BCA</option>
              <option value="BRI">BRI</option>
              <option value="Mandiri">Mandiri</option>
              <option value="BNI">BNI</option>
            </NativeSelect>
          </Label>
          <Label>
            Format file bank
            <NativeSelect
              value={p.formatFileBank}
              onChange={(e) => ubah({ formatFileBank: e.target.value as PengaturanPayroll['formatFileBank'] })}
              aria-label="Format file bank"
            >
              <option value="csv">CSV</option>
              <option value="xlsx">XLSX</option>
            </NativeSelect>
          </Label>
        </CardContent>
      </section>

      <section aria-label="Plafon klaim" className={cardVariants()}>
        <CardTitle>Plafon klaim per bulan</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {KATEGORI.map((k) => (
            <Label key={k}>
              {LABEL_KATEGORI[k]} (Rp)
              <Input
                type="number"
                min={0}
                value={p.plafonKlaim[k]}
                onChange={(e) => ubah({ plafonKlaim: { ...p.plafonKlaim, [k]: angka(e.target.value) } })}
              />
            </Label>
          ))}
        </CardContent>
        <p className="mt-2 text-xs text-steel">Plafon 0 berarti belum diatur.</p>
      </section>

      <section aria-label="Denda probation" className={cardVariants()}>
        <CardTitle>Denda probation</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Denda aktif
            <NativeSelect
              value={p.dendaProbation.aktif ? 'ya' : 'tidak'}
              onChange={(e) => ubah({ dendaProbation: { ...p.dendaProbation, aktif: e.target.value === 'ya' } })}
              aria-label="Denda probation aktif"
            >
              <option value="ya">Ya, hanya kru probation</option>
              <option value="tidak">Tidak</option>
            </NativeSelect>
          </Label>
          <Label>
            Telat per kejadian (Rp)
            <Input
              type="number"
              min={0}
              value={p.dendaProbation.telatPerKejadian}
              onChange={(e) => ubah({ dendaProbation: { ...p.dendaProbation, telatPerKejadian: angka(e.target.value) } })}
            />
          </Label>
          <Label>
            Alpa per hari (Rp)
            <Input
              type="number"
              min={0}
              value={p.dendaProbation.alpaPerHari}
              onChange={(e) => ubah({ dendaProbation: { ...p.dendaProbation, alpaPerHari: angka(e.target.value) } })}
            />
          </Label>
        </CardContent>
        <p className="mt-2 text-xs text-steel">Denda hanya untuk kru probation; kru yang sudah lulus tidak dikenai denda ini.</p>
      </section>

      <section aria-label="Jabatan eligible lembur" className={cardVariants()}>
        <CardTitle>Jabatan boleh lembur</CardTitle>
        <CardContent>
          <Label>
            Daftar jabatan (pisahkan dengan koma)
            <Input
              value={jabatanTeks ?? p.jabatanEligible.join(', ')}
              onChange={(e) => {
                setJabatanTeks(e.target.value);
                ubah({
                  jabatanEligible: e.target.value
                    .split(',')
                    .map((j) => j.trim())
                    .filter((j) => j !== ''),
                });
              }}
              placeholder="Contoh: kru, barista"
            />
          </Label>
          <p className="mt-2 text-xs text-steel">Kosong berarti belum ada jabatan yang boleh lembur.</p>
        </CardContent>
      </section>

      <section aria-label="Tabel TER per tahun" className={cardVariants()}>
        <CardTitle>Tabel TER per tahun</CardTitle>
        <p className="mt-1 text-sm text-steel">Cek baris ini ke konsultan pajak sebelum run asli; baris awal hanya titik mulai.</p>
        <div className="mt-3 flex flex-col gap-4">
          {p.terPerTahun.map((t, ti) => (
            <div key={ti} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-end gap-2">
                <Label className="max-w-32">
                  Tahun
                  <Input
                    type="number"
                    value={t.tahun}
                    onChange={(e) =>
                      ubah({ terPerTahun: p.terPerTahun.map((x, i) => (i === ti ? { ...x, tahun: angka(e.target.value) } : x)) })
                    }
                  />
                </Label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => ubah({ terPerTahun: p.terPerTahun.filter((_, i) => i !== ti) })}
                  aria-label={`Hapus TER tahun ${t.tahun}`}
                >
                  <Trash size={16} aria-hidden /> Hapus tahun
                </Button>
              </div>
              {t.baris.map((b, bi) => (
                <div key={bi} className="grid grid-cols-1 gap-2 md:grid-cols-[140px_1fr_140px_auto]">
                  <Label>
                    Kategori
                    <NativeSelect
                      value={b.kategori}
                      onChange={(e) => ubahTer(ti, bi, { kategori: e.target.value as BarisTer['kategori'] })}
                      aria-label={`Kategori TER ${t.tahun} baris ${bi + 1}`}
                    >
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                    </NativeSelect>
                  </Label>
                  <Label>
                    Penghasilan sampai (Rp)
                    <Input type="number" min={0} value={b.penghasilanSampai} onChange={(e) => ubahTer(ti, bi, { penghasilanSampai: angka(e.target.value) })} />
                  </Label>
                  <Label>
                    Tarif (%)
                    <Input type="number" min={0} max={100} step="any" value={b.tarifPersen} onChange={(e) => ubahTer(ti, bi, { tarifPersen: angka(e.target.value) })} />
                  </Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-end text-destructive"
                    onClick={() => ubah({ terPerTahun: p.terPerTahun.map((x, i) => (i === ti ? { ...x, baris: x.baris.filter((_, j) => j !== bi) } : x)) })}
                    aria-label={`Hapus baris TER ${t.tahun} ${bi + 1}`}
                  >
                    <Trash size={16} aria-hidden /> Hapus
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() =>
                  ubah({
                    terPerTahun: p.terPerTahun.map((x, i) =>
                      i === ti ? { ...x, baris: [...x.baris, { kategori: 'A' as const, penghasilanSampai: 0, tarifPersen: 0 }] } : x,
                    ),
                  })
                }
              >
                <Plus size={16} aria-hidden /> Tambah baris
              </Button>
            </div>
          ))}
        </div>
        <Button
          variant="outline"
          className="mt-3"
          onClick={() =>
            ubah({
              terPerTahun: [
                ...p.terPerTahun,
                {
                  tahun: (p.terPerTahun.reduce((m, t) => Math.max(m, t.tahun), 2025) || 2025) + 1,
                  baris: [{ kategori: 'A' as const, penghasilanSampai: 0, tarifPersen: 0 }],
                },
              ],
            })
          }
        >
          <Plus size={16} aria-hidden /> Tambah tahun TER
        </Button>
      </section>

      <section aria-label="Tabel BPJS per tahun" className={cardVariants()}>
        <CardTitle>Tabel BPJS per tahun</CardTitle>
        <p className="mt-1 text-sm text-steel">Cek persen dan batas upah ke aturan BPJS tahun berjalan sebelum run asli.</p>
        <div className="mt-3 flex flex-col gap-4">
          {p.bpjsPerTahun.map((t, ti) => (
            <div key={ti} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-end gap-2">
                <Label className="max-w-32">
                  Tahun
                  <Input type="number" value={t.tahun} onChange={(e) => ubahBpjs(ti, { tahun: angka(e.target.value) })} />
                </Label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => ubah({ bpjsPerTahun: p.bpjsPerTahun.filter((_, i) => i !== ti) })}
                  aria-label={`Hapus BPJS tahun ${t.tahun}`}
                >
                  <Trash size={16} aria-hidden /> Hapus tahun
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Label>Kesehatan karyawan (%)<Input type="number" step="any" value={t.kesehatanPersenKaryawan} onChange={(e) => ubahBpjs(ti, { kesehatanPersenKaryawan: angka(e.target.value) })} /></Label>
                <Label>Kesehatan perusahaan (%)<Input type="number" step="any" value={t.kesehatanPersenPerusahaan} onChange={(e) => ubahBpjs(ti, { kesehatanPersenPerusahaan: angka(e.target.value) })} /></Label>
                <Label>Batas upah kesehatan (Rp)<Input type="number" min={0} value={t.batasUpahKesehatan} onChange={(e) => ubahBpjs(ti, { batasUpahKesehatan: angka(e.target.value) })} /></Label>
                <Label>JHT karyawan (%)<Input type="number" step="any" value={t.jhtPersenKaryawan} onChange={(e) => ubahBpjs(ti, { jhtPersenKaryawan: angka(e.target.value) })} /></Label>
                <Label>JHT perusahaan (%)<Input type="number" step="any" value={t.jhtPersenPerusahaan} onChange={(e) => ubahBpjs(ti, { jhtPersenPerusahaan: angka(e.target.value) })} /></Label>
                <Label>JP karyawan (%)<Input type="number" step="any" value={t.jpPersenKaryawan} onChange={(e) => ubahBpjs(ti, { jpPersenKaryawan: angka(e.target.value) })} /></Label>
                <Label>JP perusahaan (%)<Input type="number" step="any" value={t.jpPersenPerusahaan} onChange={(e) => ubahBpjs(ti, { jpPersenPerusahaan: angka(e.target.value) })} /></Label>
                <Label>Batas upah JP (Rp)<Input type="number" min={0} value={t.batasUpahJp} onChange={(e) => ubahBpjs(ti, { batasUpahJp: angka(e.target.value) })} /></Label>
                <Label>JKK perusahaan (%)<Input type="number" step="any" value={t.jkkPersenPerusahaan} onChange={(e) => ubahBpjs(ti, { jkkPersenPerusahaan: angka(e.target.value) })} /></Label>
                <Label>JKM perusahaan (%)<Input type="number" step="any" value={t.jkmPersenPerusahaan} onChange={(e) => ubahBpjs(ti, { jkmPersenPerusahaan: angka(e.target.value) })} /></Label>
              </div>
            </div>
          ))}
        </div>
        <Button
          variant="outline"
          className="mt-3"
          onClick={() => {
            const terakhir = p.bpjsPerTahun[p.bpjsPerTahun.length - 1];
            ubah({
              bpjsPerTahun: [
                ...p.bpjsPerTahun,
                terakhir
                  ? { ...terakhir, tahun: terakhir.tahun + 1 }
                  : {
                      tahun: new Date().getFullYear() + 1,
                      kesehatanPersenKaryawan: 0,
                      kesehatanPersenPerusahaan: 0,
                      batasUpahKesehatan: 0,
                      jhtPersenKaryawan: 0,
                      jhtPersenPerusahaan: 0,
                      jpPersenKaryawan: 0,
                      jpPersenPerusahaan: 0,
                      batasUpahJp: 0,
                      jkkPersenPerusahaan: 0,
                      jkmPersenPerusahaan: 0,
                    },
              ],
            });
          }}
        >
          <Plus size={16} aria-hidden /> Tambah tahun BPJS
        </Button>
      </section>

      <div>
        <Button onClick={simpan}>
          <FloppyDisk size={18} aria-hidden /> Simpan pengaturan
        </Button>
      </div>

      <section aria-label="Riwayat perubahan" className={cardVariants()}>
        <CardTitle>Riwayat perubahan</CardTitle>
        {audit.length === 0 ? (
          <p className="mt-2 text-sm text-steel">Belum ada data - mulai dari menyimpan pengaturan pertama.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1">
            {[...audit].reverse().map((a, i) => (
              <li key={`${a.kapan}-${i}`} className="text-sm text-ink">
                {a.oleh} · {a.aksi} · {new Date(a.kapan).toLocaleString('id-ID')}
                {a.ubah.length > 0 && (
                  <span className="text-steel"> · {a.ubah.slice(0, 3).join('; ')}{a.ubah.length > 3 ? `; +${a.ubah.length - 3} lagi` : ''}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
