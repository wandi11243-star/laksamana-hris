import { useState } from 'react';
import { FloppyDisk, GearSix, Plus, Trash } from '@phosphor-icons/react';
import type { HrisSettings, PenggunaResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { klien } from '../../lib/api';
import { muatPengaturan, simpanPengaturan } from '../../lib/payroll-api';
import {
  validasiPengaturan,
  type BarisTer,
  type KategoriKlaim,
  type PengaturanPayroll,
  type TabelBpjsTahun,
} from '../../lib/payroll/pengaturan';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { PengaturanKomponen } from './PengaturanKomponen';
import { PengaturanPergantianGaji } from './PengaturanPergantianGaji';

const LABEL_KATEGORI: Record<KategoriKlaim, string> = {
  bbm: 'BBM',
  parkir: 'Parkir',
  atk: 'ATK',
  medis: 'Medis',
  dinas: 'Dinas',
};
const KATEGORI: KategoriKlaim[] = ['bbm', 'parkir', 'atk', 'medis', 'dinas'];

// The Finance roster lives in the HRIS settings (not the payroll numbers), so
// it saves through /hris/settings. A draft is approved by Finance only, and
// the last person who drafted it cannot approve it.
function BagianFinance() {
  const settingsQ = useQueryAman(['hris-settings-finance'], () => klien.get<HrisSettings>('/hris/settings'));
  const orangQ = useQueryAman(['hris-pengguna'], () => klien.get<PenggunaResponse>('/hris/pengguna'));
  const [daftar, setDaftar] = useState<string[] | null>(null);
  const [pilih, setPilih] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const daring = useDaring();

  if (settingsQ.isPending || settingsQ.isError) {
    return (
      <section aria-label="Finance" className={cardVariants()}>
        <CardTitle>Finance</CardTitle>
        <StatusAsync
          status={settingsQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat daftar Finance."
          cobaLagi={() => settingsQ.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </section>
    );
  }

  const mentah = settingsQ.data.finance;
  const tersimpan = Array.isArray(mentah) ? mentah.map((x) => String(x)) : [];
  const aktif = daftar ?? tersimpan;
  const orang = orangQ.data?.pengguna ?? [];
  const nama = (id: string): string => orang.find((o) => o.id === id)?.nama ?? id;
  const sisa = orang.filter((o) => !aktif.includes(o.id));

  const tambah = () => {
    if (pilih === '') return;
    setDaftar([...aktif, pilih]);
    setPilih('');
    setOk('');
  };
  const hapus = (id: string) => {
    setDaftar(aktif.filter((x) => x !== id));
    setOk('');
  };
  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await klien.put<HrisSettings>('/hris/settings', { data: { finance: aktif } });
      const balik = hasil && Array.isArray(hasil.finance) ? hasil.finance.map((x) => String(x)) : aktif;
      setDaftar(balik);
      setOk('Daftar Finance tersimpan.');
      void settingsQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan daftar Finance.');
      setOk('');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <section aria-label="Finance" className={cardVariants()}>
      <CardTitle>Finance</CardTitle>
      <p className="mt-1 text-sm text-steel">
        Finance memeriksa draf gaji: menyetujui atau mengembalikannya ke HR dengan catatan. Daftar kosong membuat persetujuan ditolak.
      </p>
      <p className="mt-1 text-xs text-steel">Penyusun draf terakhir tidak bisa menyetujui drafnya sendiri.</p>
      <CardContent className="mt-3">
        {aktif.length === 0 ? (
          <p className="text-sm text-steel">Belum ada orang Finance yang ditunjuk.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm text-ink">
            {aktif.map((id) => (
              <li key={id} className="flex items-center justify-between gap-2 border-t border-hairline-soft py-1">
                <span>{nama(id)} <span className="text-steel">({id})</span></span>
                <Button size="sm" variant="link" onClick={() => hapus(id)} aria-label={`Hapus Finance ${nama(id)}`}>
                  Hapus
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Label className="min-w-[220px] flex-1">
            Tambah orang
            <NativeSelect value={pilih} onChange={(e) => setPilih(e.target.value)} aria-label="Pilih orang Finance">
              <option value="">Pilih orang</option>
              {sisa.map((o) => (
                <option key={o.id} value={o.id}>{o.nama}{o.divisi ? ` · ${o.divisi}` : ''}</option>
              ))}
            </NativeSelect>
          </Label>
          <Button variant="outline" onClick={tambah} disabled={pilih === ''}>
            <Plus size={16} aria-hidden /> Tambah
          </Button>
        </div>
        {orangQ.isError && <p className="mt-2 text-xs text-steel">Daftar orang tidak termuat, tapi orang yang sudah tersimpan tetap bisa dihapus.</p>}
        {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
        {ok !== '' && <p role="status" className="mt-2 text-sm font-medium text-moss-dark">{ok}</p>}
        <div className="mt-3">
          <Button onClick={() => void simpan()} disabled={sibuk}>
            <FloppyDisk size={18} aria-hidden /> Simpan Finance
          </Button>
        </div>
      </CardContent>
    </section>
  );
}

// Payroll settings form: every business number the engine uses is edited
// here and saved as a new server version (audited there).
export function PayrollPengaturan() {
  const q = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const [draft, setDraft] = useState<PengaturanPayroll | null>(null);
  const [jabatanTeks, setJabatanTeks] = useState<string | null>(null);
  const [bankTeks, setBankTeks] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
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

  const simpan = async () => {
    // Range rules live in validasiPengaturan; the form only shows the first
    // error, and the server checks every key again.
    const galat = validasiPengaturan(p);
    if (galat.length > 0) {
      setSalah(galat[0] ?? 'Periksa kembali isian formulir.');
      setOk('');
      return;
    }
    setSibuk(true);
    try {
      // Exclude komponenGaji from payload so the main payroll settings form never sends it.
      const muatan = { ...p };
      delete muatan.komponenGaji;
      const hasil = await simpanPengaturan(muatan);
      setDraft(null);
      setJabatanTeks(null);
      setBankTeks(null);
      setSalah('');
      setOk(`Pengaturan payroll tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
      setOk('');
    } finally {
      setSibuk(false);
    }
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
          <Badge variant="netral">{q.data.versi > 0 ? `Versi ${q.data.versi}` : 'Belum pernah disimpan'}</Badge>
          <Button onClick={() => void simpan()} disabled={sibuk}>
            <FloppyDisk size={18} aria-hidden /> Simpan pengaturan
          </Button>
        </div>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <PengaturanKomponen />

      <PengaturanPergantianGaji />

      <section aria-label="Lembur dan periode" className={cardVariants({ variant: 'fitur' })}>
        <CardTitle>Lembur &amp; pembulatan</CardTitle>
        <p className="mt-1 text-sm text-steel">Periode gaji selalu tanggal 1 sampai akhir bulan.</p>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Hari kerja sebulan
            <Input type="number" min={1} max={31} value={p.hariKerjaSebulan} onChange={(e) => ubah({ hariKerjaSebulan: angka(e.target.value) })} />
            <span className="text-xs font-normal text-steel">Dipakai untuk kru tanpa jadwal dan upah harian kompensasi cuti.</span>
          </Label>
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
        <CardTitle>Bank</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Daftar bank (pisahkan dengan koma)
            <Input
              value={bankTeks ?? p.daftarBank.join(', ')}
              onChange={(e) => {
                setBankTeks(e.target.value);
                ubah({ daftarBank: e.target.value.split(',').map((x) => x.trim()).filter((x) => x !== '') });
              }}
              placeholder="Contoh: BCA, BRI, Mandiri"
            />
            <span className="text-xs font-normal text-steel">Pilihan bank di form Struktur gaji.</span>
          </Label>
          <Label>
            Bank utama
            <NativeSelect value={p.bankUtama} onChange={(e) => ubah({ bankUtama: e.target.value })} aria-label="Bank utama">
              {[...new Set([...p.daftarBank, p.bankUtama])].filter((x) => x !== '').map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </NativeSelect>
          </Label>
        </CardContent>
      </section>

      <BagianFinance />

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
              placeholder="Contoh: Barista, Kasir"
            />
          </Label>
          <p className="mt-2 text-xs text-steel">Tulis persis seperti nama jabatan di Organisasi. Kosong berarti semua jabatan boleh lembur.</p>
        </CardContent>
      </section>

      <section aria-label="Pajak dan BPJS" className={cardVariants()}>
        <CardTitle>Pajak dan BPJS</CardTitle>
        <p className="mt-1 text-sm text-steel">Saat mati, draf gaji tidak menghitung keduanya. Slip yang sudah terkunci tidak berubah.</p>
        <div className="mt-3 flex flex-col gap-2">
          <Checkbox isSelected={p.pajakAktif} onChange={(v) => ubah({ pajakAktif: v })}>Hitung PPh 21 (TER)</Checkbox>
          <Checkbox isSelected={p.bpjsAktif} onChange={(v) => ubah({ bpjsAktif: v })}>Hitung BPJS</Checkbox>
        </div>
      </section>

      {p.pajakAktif && <section aria-label="Tabel TER per tahun" className={cardVariants()}>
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
      </section>}

      {p.bpjsAktif && <section aria-label="Tabel BPJS per tahun" className={cardVariants()}>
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
      </section>}

      <div>
        <Button onClick={() => void simpan()} disabled={sibuk}>
          <FloppyDisk size={18} aria-hidden /> Simpan pengaturan
        </Button>
      </div>

    </div>
  );
}
