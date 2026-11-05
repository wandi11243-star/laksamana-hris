import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { FloppyDisk } from '@phosphor-icons/react';
import type { Karyawan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { klien } from '../../lib/api';
import { muatPengaturan, muatStrukturSemua, simpanStrukturMassal, type StrukturKaryawan } from '../../lib/payroll-api';
import { useQueryAman } from '../../lib/query-aman';

// Fill many salary structures on one table. Only rows HR touched are sent, and
// the server saves them all or none. Tax flags stay as they are on each row.

interface Isian {
  pokok: string;
  jabatan: string;
  transport: string;
  kehadiran: string;
  bank: string;
  rekening: string;
}

const KOLOM_RUPIAH: { kunci: 'pokok' | 'jabatan' | 'transport' | 'kehadiran'; label: string }[] = [
  { kunci: 'pokok', label: 'Gaji pokok' },
  { kunci: 'jabatan', label: 'Tunj. jabatan' },
  { kunci: 'transport', label: 'Tunj. transport' },
  { kunci: 'kehadiran', label: 'Tunj. kehadiran' },
];

function isianDari(s: StrukturKaryawan | undefined, bankUtama: string): Isian {
  return {
    pokok: String(s?.struktur.pokok ?? 0),
    jabatan: String(s?.struktur.tunjanganJabatan.nilai ?? 0),
    transport: String(s?.struktur.tunjanganTransport.nilai ?? 0),
    kehadiran: String(s?.struktur.tunjanganKehadiran.nilai ?? 0),
    bank: s && s.bank !== '' ? s.bank : bankUtama,
    rekening: s?.rekening ?? '',
  };
}

export function PayrollStrukturMassal() {
  const [ubahan, setUbahan] = useState<Record<string, Partial<Isian>>>({});
  const [cari, setCari] = useState('');
  const [belumSaja, setBelumSaja] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const daring = useDaring();

  const karyawanQ = useQueryAman(['payroll-massal-karyawan'], () => klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'));
  const strukturQ = useQueryAman(['payroll-massal-struktur'], muatStrukturSemua);
  const pengaturanQ = useQueryAman(['payroll-pengaturan'], muatPengaturan);

  const peta = useMemo(() => new Map((strukturQ.data ?? []).map((s) => [s.userId, s])), [strukturQ.data]);
  const karyawan = useMemo(() => (Array.isArray(karyawanQ.data) ? karyawanQ.data : []), [karyawanQ.data]);
  const bankUtama = pengaturanQ.data?.bankUtama ?? '';
  const belum = karyawan.filter((k) => !peta.has(k.user_id)).length;
  const tampil = karyawan.filter((k) =>
    (!belumSaja || !peta.has(k.user_id)) && k.nama.toLowerCase().includes(cari.trim().toLowerCase()));
  const jumlahUbah = Object.keys(ubahan).length;

  const ubah = (uid: string, patch: Partial<Isian>) => {
    setUbahan((s) => ({ ...s, [uid]: { ...s[uid], ...patch } }));
    setOk('');
  };

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await simpanStrukturMassal(Object.entries(ubahan).map(([uid, u]) => {
        const lama = peta.get(uid);
        const isi = { ...isianDari(lama, bankUtama), ...u };
        return { userId: uid, lama, pokok: Number(isi.pokok), jabatan: Number(isi.jabatan), transport: Number(isi.transport), kehadiran: Number(isi.kehadiran), bank: isi.bank, rekening: isi.rekening };
      }));
      setUbahan({});
      setOk(`Struktur gaji ${hasil} karyawan tersimpan.`);
      void strukturQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan struktur gaji. Tidak ada yang tersimpan.');
    } finally {
      setSibuk(false);
    }
  };

  const gagal = karyawanQ.isError || strukturQ.isError;
  const memuat = karyawanQ.isPending || strukturQ.isPending;

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Isi struktur sekaligus" className={cardVariants({ variant: 'teal' })}>
        <h1 className="text-[26px] font-semibold tracking-tight text-ink">Isi struktur gaji sekaligus</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          {memuat ? 'Memuat karyawan.' : `${belum} dari ${karyawan.length} karyawan aktif belum punya struktur gaji.`}{' '}
          NPWP, PTKP, dan rincian lain diisi di <Link className="underline" to="/kelola/payroll/struktur">Struktur gaji</Link>.
        </p>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Daftar karyawan" className={cardVariants()}>
        <CardTitle>Karyawan</CardTitle>
        <div className="mt-2 flex flex-col gap-3 md:flex-row md:items-end">
          <Label className="md:max-w-xs">
            Cari nama
            <Input value={cari} onChange={(e) => setCari(e.target.value)} />
          </Label>
          <Checkbox isSelected={belumSaja} onChange={setBelumSaja}>Yang belum diisi saja</Checkbox>
        </div>
        <StatusAsync
          status={memuat ? 'memuat' : gagal ? 'gagal' : 'siap'}
          kosong={tampil.length === 0}
          salah="Gagal memuat data karyawan."
          cobaLagi={() => { void karyawanQ.refetch(); void strukturQ.refetch(); }}
          offline={!daring}
        >
          {() => (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[1000px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-steel">
                    <th scope="col" className="py-1 pr-2 font-medium">Karyawan</th>
                    {KOLOM_RUPIAH.map((k) => <th key={k.kunci} scope="col" className="py-1 pr-2 text-right font-medium">{k.label}</th>)}
                    <th scope="col" className="py-1 pr-2 font-medium">Bank</th>
                    <th scope="col" className="py-1 pr-2 font-medium">No. rekening</th>
                  </tr>
                </thead>
                <tbody>
                  {tampil.map((k) => {
                    const lama = peta.get(k.user_id);
                    const isi = { ...isianDari(lama, bankUtama), ...ubahan[k.user_id] };
                    const opsiBank = [...new Set([...(pengaturanQ.data?.daftarBank ?? []), isi.bank])].filter((b) => b !== '');
                    return (
                      <tr key={k.user_id} className="border-t border-hairline-soft text-ink">
                        <td className="py-2 pr-2">
                          <span className="flex flex-wrap items-center gap-2">
                            {k.nama}
                            {!lama && <Badge variant="tunggu">Belum diisi</Badge>}
                          </span>
                          <span className="block text-xs text-steel">{[k.divisi?.nama, k.jabatan?.nama].filter(Boolean).join(' · ')}</span>
                        </td>
                        {KOLOM_RUPIAH.map((c) => (
                          <td key={c.kunci} className="py-2 pr-2">
                            <Input
                              inputMode="numeric"
                              className="ml-auto w-28 text-right"
                              value={isi[c.kunci]}
                              onChange={(e) => ubah(k.user_id, { [c.kunci]: e.target.value.replace(/[^0-9]/g, '') })}
                              aria-label={`${c.label} ${k.nama}`}
                            />
                          </td>
                        ))}
                        <td className="py-2 pr-2">
                          <NativeSelect value={isi.bank} onChange={(e) => ubah(k.user_id, { bank: e.target.value })} aria-label={`Bank ${k.nama}`}>
                            <option value="">Pilih bank</option>
                            {opsiBank.map((b) => <option key={b} value={b}>{b}</option>)}
                          </NativeSelect>
                        </td>
                        <td className="py-2 pr-2">
                          <Input className="w-40" value={isi.rekening} onChange={(e) => ubah(k.user_id, { rekening: e.target.value })} aria-label={`Rekening ${k.nama}`} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </StatusAsync>
        <div className="mt-3">
          <Button onClick={() => void simpan()} disabled={sibuk || jumlahUbah === 0}>
            <FloppyDisk size={18} aria-hidden /> {jumlahUbah > 0 ? `Simpan ${jumlahUbah} karyawan` : 'Simpan'}
          </Button>
        </div>
      </section>
    </div>
  );
}
