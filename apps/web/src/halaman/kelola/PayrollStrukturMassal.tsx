import { InputUang } from '@/komponen/ui/isian-uang';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { FloppyDisk } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { useSaklarNominal } from '../../komponen/SaklarNominal';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import {
  muatPengaturan,
  muatFormMassal,
  simpanStrukturMassal,
  type BarisTunjangan,
  type IsianMassal,
  type StrukturKaryawan,
} from '../../lib/payroll-api';
import type { KomponenGajiAtur } from '../../lib/payroll/pengaturan';
import { useQueryAman } from '../../lib/query-aman';
import { gajiTerisi } from './struktur/helpers';
import { useHalaman } from '../../lib/halaman';
import { Paginasi } from '../../komponen/Paginasi';

// Fill many salary structures on one table. Only rows HR touched are sent, and
// allowances not shown (legacy lines without codes, inactive components) are
// preserved intact so they are never lost. Empty meal rate cell means division rate.

interface Isian {
  pokok: string;
  komponen: Record<string, string>;
  tarifMakan: string;
  bank: string;
  rekening: string;
}

interface UbahanBaris {
  pokok?: string;
  komponen?: Record<string, string>;
  tarifMakan?: string;
  bank?: string;
  rekening?: string;
}

function isianDari(
  s: StrukturKaryawan | undefined,
  bankUtama: string,
  komponenAktif: KomponenGajiAtur[],
): Isian {
  const komponen: Record<string, string> = {};
  for (const k of komponenAktif) {
    const barisK = (s?.tunjangan ?? []).find((t) => t.kode === k.kode);
    komponen[k.kode] = barisK ? String(barisK.nominal) : '0';
  }

  const barisMakan = (s?.tunjangan ?? []).find((t) => t.kode === 'makan');
  const tarifMakan =
    barisMakan && barisMakan.tarifHarian !== null && barisMakan.tarifHarian !== undefined
      ? String(barisMakan.tarifHarian)
      : '';

  return {
    pokok: String(s?.struktur.pokok ?? 0),
    komponen,
    tarifMakan,
    bank: s && s.bank !== '' ? s.bank : bankUtama,
    rekening: s?.rekening ?? '',
  };
}

export function PayrollStrukturMassal() {
  const [ubahan, setUbahan] = useState<Record<string, UbahanBaris>>({});
  const [cari, setCari] = useState('');
  const [belumSaja, setBelumSaja] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const daring = useDaring();
  const { tampil: nominalTampil, penutup } = useSaklarNominal();

  const hal = useHalaman();
  // Search hits the server; one request per pause, not per letter.
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQ(cari.trim()), 300);
    return () => window.clearTimeout(t);
  }, [cari]);
  const formQ = useQueryAman(
    ['payroll-massal', q, belumSaja ? '1' : '', String(hal.halaman), String(hal.per)],
    () => muatFormMassal({ q, belum: belumSaja, page: hal.halaman, per: hal.per }),
    { tahanData: true },
  );
  // What is stored for each person HR typed into, kept so saving works across pages.
  const [asal, setAsal] = useState<Record<string, StrukturKaryawan | undefined>>({});
  const pengaturanQ = useQueryAman(['payroll-pengaturan'], muatPengaturan);

  const baris = useMemo(() => formQ.data?.data ?? [], [formQ.data]);
  const peta = useMemo(() => new Map(baris.map((b) => [b.karyawan.user_id, b.struktur])), [baris]);
  const bankUtama = pengaturanQ.data?.bankUtama ?? '';
  const komponenAktif = useMemo(
    () => (pengaturanQ.data?.komponenGaji ?? []).filter((k) => k.aktif),
    [pengaturanQ.data?.komponenGaji],
  );
  const meta = formQ.data?.meta;
  const jumlahUbah = Object.keys(ubahan).length;
  const catatAsal = (uid: string) => setAsal((a) => (uid in a ? a : { ...a, [uid]: peta.get(uid) }));

  const ubah = (uid: string, patch: Partial<UbahanBaris>) => {
    catatAsal(uid);
    setUbahan((s) => ({ ...s, [uid]: { ...s[uid], ...patch } }));
    setOk('');
  };

  const ubahKomponen = (uid: string, kode: string, nilai: string) => {
    catatAsal(uid);
    setUbahan((s) => ({
      ...s,
      [uid]: {
        ...s[uid],
        komponen: {
          ...(s[uid]?.komponen ?? {}),
          [kode]: nilai.replace(/[^0-9]/g, ''),
        },
      },
    }));
    setOk('');
  };

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const kodeAktifSet = new Set(komponenAktif.map((k) => k.kode));
      const baris: IsianMassal[] = Object.entries(ubahan).map(([uid, u]) => {
        const lama = asal[uid];
        const isiAwal = isianDari(lama, bankUtama, komponenAktif);
        const pokok = Number(u.pokok !== undefined ? u.pokok : isiAwal.pokok);
        const bank = u.bank !== undefined ? u.bank : isiAwal.bank;
        const rekening = u.rekening !== undefined ? u.rekening : isiAwal.rekening;

        // 1. Tunjangan yang tidak ditampilkan: baris lama tanpa kode dan komponen nonaktif
        const tunjanganTersembunyi: BarisTunjangan[] = (lama?.tunjangan ?? []).filter((t) => {
          if (!t.kode) return true;
          if (t.kode === 'makan') return false;
          return !kodeAktifSet.has(t.kode);
        });

        // 2. Komponen aktif dari katalog
        const tunjanganAktif: BarisTunjangan[] = komponenAktif.map((k) => {
          const tLama = (lama?.tunjangan ?? []).find((t) => t.kode === k.kode);
          const rawNominal = u.komponen?.[k.kode] !== undefined ? u.komponen[k.kode] : isiAwal.komponen[k.kode];
          const nominal = Math.max(0, Number(rawNominal || 0));
          return {
            kode: k.kode,
            nama: k.nama,
            nominal,
            kenaPajak: tLama?.kenaPajak ?? true,
            kenaBpjs: tLama?.kenaBpjs ?? true,
          };
        });

        // 3. Uang makan per hari
        const tMakanLama = (lama?.tunjangan ?? []).find((t) => t.kode === 'makan');
        const rawTarif = u.tarifMakan !== undefined ? u.tarifMakan : isiAwal.tarifMakan;
        const tarifHarian = rawTarif.trim() === '' ? null : Math.max(0, Number(rawTarif));
        const tunjanganMakan: BarisTunjangan = {
          kode: 'makan',
          nama: tMakanLama?.nama || 'Uang makan',
          nominal: 0,
          tarifHarian,
          kenaPajak: tMakanLama?.kenaPajak ?? false,
          kenaBpjs: tMakanLama?.kenaBpjs ?? false,
        };

        const daftarTunjangan: BarisTunjangan[] = [
          ...tunjanganTersembunyi,
          ...tunjanganAktif,
          tunjanganMakan,
        ];

        return {
          userId: uid,
          pokok,
          tunjangan: daftarTunjangan,
          bank,
          rekening,
        };
      });

      const totalTersimpan = await simpanStrukturMassal(baris);
      setUbahan({});
      setAsal({});
      // The button stays busy until the saved figures are back on screen.
      await formQ.refetch();
      setOk(`Struktur gaji ${totalTersimpan} karyawan tersimpan.`);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan struktur gaji. Tidak ada yang tersimpan.');
    } finally {
      setSibuk(false);
    }
  };

  const gagal = formQ.isError;
  const memuat = formQ.isPending;

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Isi struktur sekaligus" className={cardVariants({ variant: 'teal' })}>
        <h1 className="judul-halaman text-ink">Isi struktur gaji sekaligus</h1>
        <p className="mt-1 max-w-prose text-base text-steel">
          {memuat ? 'Memuat karyawan.' : `${meta?.belum ?? 0} dari ${meta?.semua ?? 0} karyawan aktif belum diisi gajinya.`}{' '}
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
            <Input type="search" value={cari} onChange={(e) => { setCari(e.target.value); hal.keAwal(); }} />
          </Label>
          <Checkbox isSelected={belumSaja} onChange={(on) => { setBelumSaja(on); hal.keAwal(); }}>Yang belum diisi saja</Checkbox>
        </div>
        {!nominalTampil ? <div className="mt-3">{penutup}</div> : <StatusAsync
          status={memuat ? 'memuat' : gagal ? 'gagal' : 'siap'}
          kosong={(meta?.total ?? 0) === 0}
          salah="Gagal memuat data karyawan."
          cobaLagi={() => void formQ.refetch()}
          offline={!daring}
        >
          {() => (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[1000px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-steel">
                    <th scope="col" className="py-1 pr-2 font-medium">Karyawan</th>
                    <th scope="col" className="py-1 pr-2 text-right font-medium">Gaji pokok</th>
                    {komponenAktif.map((k) => (
                      <th key={k.kode} scope="col" className="py-1 pr-2 text-right font-medium">{k.nama}</th>
                    ))}
                    <th scope="col" className="py-1 pr-2 text-right font-medium">Uang makan/hari</th>
                    <th scope="col" className="py-1 pr-2 font-medium">Bank</th>
                    <th scope="col" className="py-1 pr-2 font-medium">No. rekening</th>
                  </tr>
                </thead>
                <tbody>
                  {baris.map(({ karyawan: k, struktur: lama }) => {
                    const u = ubahan[k.user_id] ?? {};
                    const isiAwal = isianDari(lama, bankUtama, komponenAktif);
                    const pokokVal = u.pokok !== undefined ? u.pokok : isiAwal.pokok;
                    const tarifMakanVal = u.tarifMakan !== undefined ? u.tarifMakan : isiAwal.tarifMakan;
                    const bankVal = u.bank !== undefined ? u.bank : isiAwal.bank;
                    const rekeningVal = u.rekening !== undefined ? u.rekening : isiAwal.rekening;
                    const opsiBank = [...new Set([...(pengaturanQ.data?.daftarBank ?? []), bankVal])].filter((b) => b !== '');
                    return (
                      <tr key={k.user_id} className="border-t border-hairline-soft text-ink">
                        <td className="py-2 pr-2">
                          <span className="flex flex-wrap items-center gap-2">
                            {k.nama}
                            {!gajiTerisi(lama) && <Badge variant="tunggu">Belum diisi</Badge>}
                          </span>
                          <span className="block text-xs text-steel">{[k.divisi?.nama, k.jabatan?.nama].filter(Boolean).join(' · ')}</span>
                        </td>
                        <td className="py-2 pr-2">
                          <InputUang
                            className="ml-auto w-32 text-right"
                            value={pokokVal}
                            onValueChange={(n) => ubah(k.user_id, { pokok: n === null ? '' : String(n) })}
                            aria-label={`Gaji pokok ${k.nama}`}
                          />
                        </td>
                        {komponenAktif.map((c) => {
                          const nilai = u.komponen?.[c.kode] !== undefined ? u.komponen[c.kode] : isiAwal.komponen[c.kode];
                          return (
                            <td key={c.kode} className="py-2 pr-2">
                              <InputUang
                                className="ml-auto w-32 text-right"
                                value={nilai}
                                onValueChange={(n) => ubahKomponen(k.user_id, c.kode, n === null ? '' : String(n))}
                                aria-label={`${c.nama} ${k.nama}`}
                              />
                            </td>
                          );
                        })}
                        <td className="py-2 pr-2">
                          <InputUang
                            placeholder="Tarif divisi"
                            className="ml-auto w-32 text-right"
                            value={tarifMakanVal}
                            onValueChange={(n) => ubah(k.user_id, { tarifMakan: n === null ? '' : String(n) })}
                            aria-label={`Uang makan per hari ${k.nama}`}
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <NativeSelect value={bankVal} onChange={(e) => ubah(k.user_id, { bank: e.target.value })} aria-label={`Bank ${k.nama}`}>
                            <option value="">Pilih bank</option>
                            {opsiBank.map((b) => <option key={b} value={b}>{b}</option>)}
                          </NativeSelect>
                        </td>
                        <td className="py-2 pr-2">
                          <Input className="w-40" value={rekeningVal} onChange={(e) => ubah(k.user_id, { rekening: e.target.value })} aria-label={`Rekening ${k.nama}`} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </StatusAsync>}
        {(meta?.total ?? 0) > 0 && <Paginasi {...hal} total={meta?.total ?? 0} satuan="karyawan" sibuk={formQ.isFetching} className="mt-3" />}
        <div className="mt-3">
          <Button onClick={() => void simpan()} disabled={sibuk || jumlahUbah === 0}>
            <FloppyDisk size={18} aria-hidden /> {jumlahUbah > 0 ? `Simpan ${jumlahUbah} karyawan` : 'Simpan'}
          </Button>
        </div>
      </section>
    </div>
  );
}
