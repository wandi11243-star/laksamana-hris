import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FloppyDisk, PencilSimple, Plus } from '@phosphor-icons/react';
import { pesanError, type JenisIzin } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { StatusAsync } from '../../komponen/StatusAsync';
import { ApiError, klien } from '../../lib/api';
import { KUNCI_IZIN_JENIS } from '../../lib/pengajuan';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';

type ModeBayar = 'penuh' | 'batas' | 'tidak';

interface IsiJenis {
  nama: string;
  modeBayar: ModeBayar;
  batasHari: string;
  tanpa_kepala: boolean;
  bukti_rahasia: boolean;
  bukti_galeri: boolean;
  mundur_koreksi: boolean;
  wajib_bukti: boolean;
  aktif: boolean;
}

const KOSONG: IsiJenis = {
  nama: '',
  modeBayar: 'tidak',
  batasHari: '1',
  tanpa_kepala: false,
  bukti_rahasia: false,
  bukti_galeri: false,
  mundur_koreksi: false,
  wajib_bukti: true,
  aktif: true,
};

function dariJenis(j: JenisIzin): IsiJenis {
  const batas = j.batas_dibayar_hari ?? null;
  const modeBayar: ModeBayar = !j.dibayar ? 'tidak' : batas !== null && batas > 0 ? 'batas' : 'penuh';
  return {
    nama: j.nama,
    modeBayar,
    batasHari: batas !== null && batas > 0 ? String(batas) : '1',
    tanpa_kepala: Boolean(j.tanpa_kepala),
    bukti_rahasia: Boolean(j.bukti_rahasia),
    bukti_galeri: Boolean(j.bukti_galeri),
    mundur_koreksi: Boolean(j.mundur_koreksi),
    wajib_bukti: Boolean(j.wajib_bukti),
    aktif: Boolean(j.aktif),
  };
}

function batasValid(isi: IsiJenis): boolean {
  if (isi.modeBayar !== 'batas') return true;
  return /^\d+$/.test(isi.batasHari.trim()) && Number.parseInt(isi.batasHari, 10) >= 1;
}

function keBadan(isi: IsiJenis) {
  const dibayar = isi.modeBayar !== 'tidak';
  const batas_dibayar_hari = isi.modeBayar === 'batas' ? Number.parseInt(isi.batasHari, 10) : null;
  return {
    nama: isi.nama.trim(),
    dibayar,
    batas_dibayar_hari,
    tanpa_kepala: isi.tanpa_kepala,
    bukti_rahasia: isi.bukti_rahasia,
    bukti_galeri: isi.bukti_galeri,
    mundur_koreksi: isi.mundur_koreksi,
    wajib_bukti: isi.wajib_bukti,
    aktif: isi.aktif,
  };
}

/** One-line summary of a kind's rules shown in the collapsed list row. */
export function ringkasAturanJenis(j: JenisIzin): string {
  const bagian: string[] = [];
  if (!j.dibayar) {
    bagian.push('Tidak dibayar');
  } else if (j.batas_dibayar_hari != null && j.batas_dibayar_hari > 0) {
    bagian.push(`Dibayar s.d. ${j.batas_dibayar_hari} hari/bulan`);
  } else {
    bagian.push('Dibayar penuh');
  }
  if (j.tanpa_kepala) bagian.push('Langsung ke HR');
  if (j.bukti_rahasia) bagian.push('Bukti rahasia');
  if (j.bukti_galeri) bagian.push('Bukti dari galeri');
  if (j.mundur_koreksi) bagian.push('Boleh tanggal lewat');
  if (j.wajib_bukti) bagian.push('Wajib bukti');
  if (!j.aktif) bagian.push('Nonaktif');
  return bagian.join(' · ');
}

function pesan(e: unknown, cadangan: string): string {
  return e instanceof ApiError ? pesanError(e.code, e.message) : cadangan;
}

function OpsiCentang({
  checked,
  onChange,
  label,
  petunjuk,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  petunjuk: string;
}) {
  return (
    <div className="flex flex-col">
      <Checkbox isSelected={checked} onChange={onChange}>
        {label}
      </Checkbox>
      <p className="-mt-1 pl-8 text-xs text-steel">{petunjuk}</p>
    </div>
  );
}

function BidangAturan({
  isi,
  ubah,
  tampilAktif,
  koreksiMaksHari,
  labelNama,
  placeholderNama,
}: {
  isi: IsiJenis;
  ubah: (patch: Partial<IsiJenis>) => void;
  tampilAktif: boolean;
  koreksiMaksHari: number | undefined;
  labelNama: string;
  placeholderNama?: string;
}) {
  const petunjukMundur = koreksiMaksHari != null
    ? `Mengikuti batas koreksi absen di Pengaturan (${koreksiMaksHari} hari ke belakang).`
    : 'Mengikuti batas koreksi absen di Pengaturan.';
  const validBatas = batasValid(isi);

  return (
    <div className="flex flex-col gap-4">
      <Label>
        {labelNama}
        <Input value={isi.nama} onChange={(e) => ubah({ nama: e.target.value })} placeholder={placeholderNama} />
      </Label>

      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-medium text-ink">Pengaruh ke gaji</p>
        <ToggleGroup
          aria-label="Pengaruh ke gaji"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[isi.modeBayar]}
          onSelectionChange={(keys) => {
            const nilai = [...keys][0];
            if (nilai === 'penuh' || nilai === 'batas' || nilai === 'tidak') ubah({ modeBayar: nilai });
          }}
          className="flex-wrap"
        >
          <ToggleGroupItem id="penuh">Dibayar penuh</ToggleGroupItem>
          <ToggleGroupItem id="batas">Dibayar sampai … hari per bulan</ToggleGroupItem>
          <ToggleGroupItem id="tidak">Tidak dibayar</ToggleGroupItem>
        </ToggleGroup>

        {isi.modeBayar === 'batas' && (
          <Label className="mt-1 max-w-xs">
            Batas hari dibayar per bulan
            <Input
              type="number"
              min={1}
              inputMode="numeric"
              value={isi.batasHari}
              onChange={(e) => ubah({ batasHari: e.target.value })}
            />
            <span className="text-xs font-normal text-steel">
              Hari selebihnya di bulan yang sama dihitung izin tidak dibayar.
            </span>
            {!validBatas && (
              <span role="alert" className="text-xs font-medium text-coral-dark">
                Isi jumlah hari minimal 1.
              </span>
            )}
          </Label>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <OpsiCentang
          checked={isi.wajib_bukti}
          onChange={(v) => ubah({ wajib_bukti: v })}
          label="Wajib bukti"
          petunjuk="Kru harus melampirkan foto saat mengajukan."
        />
        <OpsiCentang
          checked={isi.tanpa_kepala}
          onChange={(v) => ubah({ tanpa_kepala: v })}
          label="Langsung ke HR (tanpa Kepala Divisi)"
          petunjuk="Pengajuan langsung diputus HR; Kepala Divisi hanya melihat status dan tanggal."
        />
        <OpsiCentang
          checked={isi.bukti_rahasia}
          onChange={(v) => ubah({ bukti_rahasia: v })}
          label="Bukti hanya untuk HR dan pemohon"
          petunjuk="Lampiran disembunyikan dari Kepala Divisi dan peran lain."
        />
        <OpsiCentang
          checked={isi.bukti_galeri}
          onChange={(v) => ubah({ bukti_galeri: v })}
          label="Bukti boleh dari galeri"
          petunjuk="Kru dapat memilih foto yang tersimpan di ponsel, tidak harus kamera."
        />
        <OpsiCentang
          checked={isi.mundur_koreksi}
          onChange={(v) => ubah({ mundur_koreksi: v })}
          label="Boleh diajukan untuk tanggal lewat"
          petunjuk={petunjukMundur}
        />
        {tampilAktif && (
          <OpsiCentang
            checked={isi.aktif}
            onChange={(v) => ubah({ aktif: v })}
            label="Aktif"
            petunjuk="Jenis nonaktif tidak muncul lagi di formulir pengajuan kru."
          />
        )}
      </div>
    </div>
  );
}

function BarisJenis({
  jenis,
  simpan,
  sibuk,
  koreksiMaksHari,
}: {
  jenis: JenisIzin;
  simpan: (id: string, isi: IsiJenis) => Promise<boolean>;
  sibuk: boolean;
  koreksiMaksHari: number | undefined;
}) {
  const [buka, setBuka] = useState(false);
  const [draf, setDraf] = useState<IsiJenis | null>(null);
  const isi = draf ?? dariJenis(jenis);
  const ubah = (patch: Partial<IsiJenis>) => setDraf({ ...isi, ...patch });

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-hairline-soft bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{jenis.nama}</p>
          <p className="mt-0.5 text-xs text-steel">{ringkasAturanJenis(jenis)}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          aria-expanded={buka}
          onClick={() => {
            if (buka) {
              setBuka(false);
              setDraf(null);
            } else {
              setBuka(true);
            }
          }}
        >
          <PencilSimple size={16} aria-hidden />
          {buka ? 'Tutup' : 'Ubah'}
        </Button>
      </div>

      {buka && (
        <div className="flex flex-col gap-4 border-t border-hairline-soft pt-4">
          <BidangAturan
            isi={isi}
            ubah={ubah}
            tampilAktif
            koreksiMaksHari={koreksiMaksHari}
            labelNama="Nama izin"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={sibuk}
              onClick={() => {
                setBuka(false);
                setDraf(null);
              }}
            >
              Batal
            </Button>
            <Button
              size="sm"
              disabled={draf === null || sibuk || isi.nama.trim() === '' || !batasValid(isi)}
              onClick={() => {
                void simpan(jenis.id, isi).then((ok) => {
                  if (ok) {
                    setDraf(null);
                    setBuka(false);
                  }
                });
              }}
            >
              <FloppyDisk size={16} aria-hidden /> Simpan
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

// HR decides per izin kind how it affects pay, approval routing, proof privacy,
// gallery upload, and backdating. A change only reaches izin approved
// afterwards so past pay never moves.
export function JenisIzinKelola() {
  const qc = useQueryClient();
  const today = useToday();
  const koreksiMaksHari = today.data?.aturan?.koreksiMaksHari;
  const daftar = useQueryAman(['izin-jenis-semua'], () => klien.get<JenisIzin[]>('/hris/izin-jenis?semua=1'));
  const [baru, setBaru] = useState<IsiJenis>(KOSONG);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const simpan = async (id: string, isi: IsiJenis): Promise<boolean> => {
    if (!batasValid(isi)) {
      setSalah('Isi batas hari dibayar minimal 1.');
      return false;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const body = keBadan(isi);
      if (id === '') await klien.post('/hris/izin-jenis', body);
      else await klien.put(`/hris/izin-jenis/${encodeURIComponent(id)}`, body);
      setOk(`Jenis izin ${body.nama} tersimpan.`);
      void daftar.refetch();
      void qc.invalidateQueries({ queryKey: [...KUNCI_IZIN_JENIS] });
      return true;
    } catch (e) {
      setSalah(pesan(e, 'Gagal menyimpan jenis izin.'));
      return false;
    } finally {
      setSibuk(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Jenis izin</CardTitle>
        <CardDescription>
          Atur pengaruh gaji, jalur persetujuan, dan ketentuan bukti per jenis izin. Perubahan berlaku untuk izin yang disetujui setelahnya.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
        <StatusAsync
          status={daftar.isPending ? 'memuat' : daftar.isError ? 'gagal' : 'siap'}
          kosong={false}
          salah="Gagal memuat jenis izin."
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >
          {() => (
            <ul className="flex flex-col gap-2">
              {(daftar.data ?? []).map((j) => (
                <BarisJenis
                  key={`${j.id}-${j.berubah}`}
                  jenis={j}
                  simpan={simpan}
                  sibuk={sibuk}
                  koreksiMaksHari={koreksiMaksHari}
                />
              ))}
            </ul>
          )}
        </StatusAsync>
        <section aria-label="Tambah jenis izin baru" className="flex flex-col gap-4 rounded-2xl border border-dashed border-hairline p-4">
          <p className="text-sm font-semibold text-ink">Tambah jenis izin baru</p>
          <BidangAturan
            isi={baru}
            ubah={(patch) => setBaru((lama) => ({ ...lama, ...patch }))}
            tampilAktif={false}
            koreksiMaksHari={koreksiMaksHari}
            labelNama="Jenis izin baru"
            placeholderNama="Contoh: Duka"
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              disabled={sibuk || baru.nama.trim() === '' || !batasValid(baru)}
              onClick={() => {
                void simpan('', baru).then((berhasil) => {
                  if (berhasil) setBaru(KOSONG);
                });
              }}
            >
              <Plus size={16} aria-hidden /> Tambah
            </Button>
          </div>
        </section>
      </CardContent>
    </Card>
  );
}
