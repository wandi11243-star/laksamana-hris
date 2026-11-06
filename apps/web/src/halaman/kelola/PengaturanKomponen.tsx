import { useEffect, useMemo, useState } from 'react';
import { FloppyDisk, Plus, WarningCircle } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/komponen/ui/dialog';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/komponen/ui/table';
import { muatPengaturan, simpanPengaturan } from '../../lib/payroll-api';
import {
  type JenisHariDibayar,
  type KomponenGajiAtur,
} from '../../lib/payroll/pengaturan';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';

/**
 * Builds the human-readable summary sentence based on paid absence flags.
 */
export function susunKalimatAturan(dibayarSaat: JenisHariDibayar[]): string {
  const adaCuti = dibayarSaat.includes('cuti');
  const adaPh = dibayarSaat.includes('ph');
  const adaIzin = dibayarSaat.includes('izin_dibayar');

  if (adaCuti && adaPh && adaIzin) {
    return 'Tetap dibayar saat cuti, PH, dan izin dibayar';
  }

  const tidakDibayar: string[] = [];
  if (!adaCuti) tidakDibayar.push('cuti');
  if (!adaPh) tidakDibayar.push('PH');
  if (!adaIzin) tidakDibayar.push('izin dibayar');

  if (tidakDibayar.length === 3) {
    return 'Berkurang saat cuti, PH, dan izin dibayar';
  }
  if (tidakDibayar.length === 2) {
    return `Berkurang saat ${tidakDibayar[0]} dan ${tidakDibayar[1]}`;
  }
  return `Berkurang saat ${tidakDibayar[0]}`;
}

/**
 * Auto-generates unique technical code from component name: lowercase, numbers, underscores.
 */
export function buatKodeOtomatis(nama: string, kodeAda: string[]): string {
  const dasar = nama
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!dasar) return '';
  const sudahAda = new Set(kodeAda.map((k) => k.toLowerCase()));
  let calon = dasar;
  let urutan = 2;
  while (sudahAda.has(calon)) {
    calon = `${dasar}_${urutan}`;
    urutan++;
  }
  return calon;
}

interface BarisTerkunci {
  kode: 'pokok' | 'makan';
  nama: string;
  keterangan: string;
  cuti: boolean;
  ph: boolean;
  izinDibayar: boolean;
}

const BARIS_TERKUNCI: BarisTerkunci[] = [
  {
    kode: 'pokok',
    nama: 'Gaji pokok',
    keterangan: 'Tetap dibayar saat cuti, PH, dan izin dibayar',
    cuti: true,
    ph: true,
    izinDibayar: true,
  },
  {
    kode: 'makan',
    nama: 'Uang makan',
    keterangan: 'Dibayar per hari hadir',
    cuti: false,
    ph: false,
    izinDibayar: false,
  },
];

export interface PengaturanKomponenProps {
  initialKomponen?: KomponenGajiAtur[];
  bisaUbah?: boolean;
  onTersimpan?: (hasil: KomponenGajiAtur[]) => void;
}

export function PengaturanKomponen({
  initialKomponen,
  bisaUbah: bisaUbahProp,
  onTersimpan,
}: PengaturanKomponenProps = {}) {
  const q = useQueryAman(['payroll-pengaturan'], muatPengaturan, {
    enabled: initialKomponen === undefined,
  });
  const today = useToday();

  // Permission check: only true when explicitly allowed by bolehAturKomponen
  const bolehUbah = bisaUbahProp ?? (today.data?.bolehAturKomponen === true);

  const mentahKomponen = initialKomponen ?? q.data?.komponenGaji ?? [];
  const [asal, setAsal] = useState<KomponenGajiAtur[]>(mentahKomponen);
  const [daftar, setDaftar] = useState<KomponenGajiAtur[]>(mentahKomponen);

  // Sync state when query or prop updates and not dirty
  useEffect(() => {
    if (initialKomponen !== undefined) {
      setAsal(initialKomponen);
      setDaftar(initialKomponen);
    } else if (q.data?.komponenGaji) {
      setAsal(q.data.komponenGaji);
      setDaftar(q.data.komponenGaji);
    }
  }, [initialKomponen, q.data?.komponenGaji]);

  // Form tambah state
  const [bukaTambah, setBukaTambah] = useState(false);
  const [namaBaru, setNamaBaru] = useState('');
  const [kodeBaru, setKodeBaru] = useState('');
  const [kodeManual, setKodeManual] = useState(false);
  const [cutiBaru, setCutiBaru] = useState(true);
  const [phBaru, setPhBaru] = useState(true);
  const [izinBaru, setIzinBaru] = useState(true);
  const [galatTambah, setGalatTambah] = useState('');

  // Confirmation dialog and server state
  const [dialogBuka, setDialogBuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galatServer, setGalatServer] = useState('');
  const [okServer, setOkServer] = useState('');

  // Calculate detailed diff for confirmation dialog
  const perbedaan = useMemo(() => {
    const hasil: string[] = [];
    const asalPeta = new Map(asal.map((k) => [k.kode, k]));

    for (const k of daftar) {
      const lama = asalPeta.get(k.kode);
      if (!lama) {
        hasil.push(`Tambah komponen "${k.nama}" (${k.kode}): ${susunKalimatAturan(k.dibayarSaat)}`);
      } else {
        const lamaSet = new Set(lama.dibayarSaat);
        const baruSet = new Set(k.dibayarSaat);
        const aturanBerubah =
          lamaSet.size !== baruSet.size || [...lamaSet].some((x) => !baruSet.has(x));
        if (aturanBerubah) {
          hasil.push(`Ubah aturan "${k.nama}": ${susunKalimatAturan(k.dibayarSaat)}`);
        }
        if (lama.aktif !== k.aktif) {
          hasil.push(`${k.aktif ? 'Aktifkan' : 'Nonaktifkan'} "${k.nama}"`);
        }
      }
    }
    return hasil;
  }, [asal, daftar]);

  const kotor = perbedaan.length > 0;

  // Warn on page unload when there are unsaved changes
  useEffect(() => {
    if (!kotor) return;
    const jaga = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', jaga);
    return () => window.removeEventListener('beforeunload', jaga);
  }, [kotor]);

  const semuaKodeAda = useMemo(() => {
    return ['pokok', 'makan', ...daftar.map((k) => k.kode)];
  }, [daftar]);

  const handleUbahNamaBaru = (val: string) => {
    setNamaBaru(val);
    setGalatTambah('');
    if (!kodeManual) {
      setKodeBaru(buatKodeOtomatis(val, semuaKodeAda));
    }
  };

  const handleUbahKodeBaru = (val: string) => {
    setKodeBaru(val.toLowerCase());
    setKodeManual(true);
    setGalatTambah('');
  };

  const handleBatalTambah = () => {
    setBukaTambah(false);
    setNamaBaru('');
    setKodeBaru('');
    setKodeManual(false);
    setCutiBaru(true);
    setPhBaru(true);
    setIzinBaru(true);
    setGalatTambah('');
  };

  const handleTambahKomponen = () => {
    const namaBersih = namaBaru.trim();
    const kodeBersih = kodeBaru.trim().toLowerCase();

    if (!namaBersih) {
      setGalatTambah('Nama komponen wajib diisi.');
      return;
    }
    if (!kodeBersih) {
      setGalatTambah('Kode komponen wajib diisi.');
      return;
    }
    if (!/^[a-z0-9_]+$/.test(kodeBersih)) {
      setGalatTambah('Kode hanya boleh berupa huruf kecil, angka, dan garis bawah.');
      return;
    }
    if (kodeBersih === 'pokok' || kodeBersih === 'makan') {
      setGalatTambah(`Kode "${kodeBersih}" adalah komponen baku dan tidak boleh digunakan.`);
      return;
    }
    if (daftar.some((k) => k.kode === kodeBersih)) {
      setGalatTambah(`Kode "${kodeBersih}" sudah digunakan.`);
      return;
    }

    const dibayarSaat: JenisHariDibayar[] = [];
    if (cutiBaru) dibayarSaat.push('cuti');
    if (phBaru) dibayarSaat.push('ph');
    if (izinBaru) dibayarSaat.push('izin_dibayar');

    const itemBaru: KomponenGajiAtur = {
      kode: kodeBersih,
      nama: namaBersih,
      aktif: true,
      dibayarSaat,
    };

    setDaftar((prev) => [...prev, itemBaru]);
    handleBatalTambah();
    setOkServer('');
  };

  const toggleDibayarSaat = (kode: string, jenis: JenisHariDibayar, aktif: boolean) => {
    setDaftar((prev) =>
      prev.map((k) => {
        if (k.kode !== kode) return k;
        const sisa = k.dibayarSaat.filter((j) => j !== jenis);
        const dibayarSaat = aktif ? [...sisa, jenis] : sisa;
        return { ...k, dibayarSaat };
      }),
    );
    setOkServer('');
  };

  const toggleAktif = (kode: string, aktif: boolean) => {
    setDaftar((prev) =>
      prev.map((k) => (k.kode === kode ? { ...k, aktif } : k)),
    );
    setOkServer('');
  };

  const eksekusiSimpan = async () => {
    setSibuk(true);
    setGalatServer('');
    try {
      // Send ONLY komponenGaji as required
      const hasil = await simpanPengaturan({ komponenGaji: daftar });
      const balik = hasil.komponenGaji ?? daftar;
      setAsal(balik);
      setDaftar(balik);
      setOkServer('Aturan komponen gaji berhasil disimpan.');
      setDialogBuka(false);
      onTersimpan?.(balik);
      void q.refetch();
    } catch (e) {
      // Keep inputs intact, display server error near table
      setGalatServer(e instanceof Error ? e.message : 'Gagal menyimpan aturan komponen gaji.');
      setDialogBuka(false);
    } finally {
      setSibuk(false);
    }
  };

  const dibayarSaatBaruPreview: JenisHariDibayar[] = [];
  if (cutiBaru) dibayarSaatBaruPreview.push('cuti');
  if (phBaru) dibayarSaatBaruPreview.push('ph');
  if (izinBaru) dibayarSaatBaruPreview.push('izin_dibayar');

  return (
    <section aria-label="Komponen gaji" className={cardVariants({ variant: 'fitur' })}>
      {/* Persistent warning banner */}
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3.5 text-sm text-ink"
      >
        <WarningCircle size={20} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
        <p className="leading-snug">
          Mengubah aturan komponen akan menggugurkan persetujuan draf yang berjalan. Draf perlu disetujui ulang oleh Finance.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Komponen gaji</CardTitle>
          <p className="mt-1 text-sm text-steel">
            Katalog tunjangan dan aturan pembayaran saat karyawan tidak hadir (cuti, PH (libur pengganti), atau izin dibayar).
          </p>
          {!bolehUbah && (
            <p className="mt-1 text-xs font-medium text-steel">
              Mode hanya baca: Hanya Admin HRIS yang dapat mengubah aturan komponen gaji.
            </p>
          )}
        </div>
        {bolehUbah && !bukaTambah && (
          <Button variant="outline" size="sm" onClick={() => setBukaTambah(true)}>
            <Plus size={16} aria-hidden /> Tambah komponen
          </Button>
        )}
      </div>

      {/* Inline Add Component Form */}
      {bukaTambah && (
        <div className="mt-4 rounded-2xl border border-hairline bg-canvas p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-hairline-soft pb-2">
            <h3 className="text-sm font-semibold text-ink">Tambah komponen baru</h3>
            <Button variant="ghost" size="sm" onClick={handleBatalTambah}>
              Tutup
            </Button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <Label>
              Nama komponen
              <Input
                value={namaBaru}
                onChange={(e) => handleUbahNamaBaru(e.target.value)}
                placeholder="Contoh: TJ Internet"
                autoFocus
              />
            </Label>
            <Label>
              Kode komponen
              <Input
                value={kodeBaru}
                onChange={(e) => handleUbahKodeBaru(e.target.value)}
                placeholder="Contoh: internet"
              />
              <span className="text-xs font-normal text-steel">
                Huruf kecil, angka, garis bawah. Terkunci setelah tersimpan.
              </span>
            </Label>
          </div>

          <div className="mt-3">
            <span className="text-xs font-medium text-steel">Aturan pembayaran saat tidak hadir:</span>
            <div className="mt-1 flex flex-wrap gap-4">
              <Checkbox isSelected={cutiBaru} onChange={setCutiBaru}>
                Dibayar saat cuti
              </Checkbox>
              <Checkbox isSelected={phBaru} onChange={setPhBaru}>
                Dibayar saat PH
              </Checkbox>
              <Checkbox isSelected={izinBaru} onChange={setIzinBaru}>
                Dibayar saat izin dibayar
              </Checkbox>
            </div>
            <div className="mt-2 rounded-lg bg-surface p-2.5 text-xs text-ink">
              <span className="text-steel">Pratinjau aturan: </span>
              <strong>{susunKalimatAturan(dibayarSaatBaruPreview)}</strong>
            </div>
          </div>

          {galatTambah !== '' && (
            <p role="alert" className="mt-2 text-xs font-medium text-coral-dark">
              {galatTambah}
            </p>
          )}

          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" onClick={handleBatalTambah}>
              Batal
            </Button>
            <Button variant="default" size="sm" onClick={handleTambahKomponen}>
              Tambahkan ke daftar
            </Button>
          </div>
        </div>
      )}

      {/* Desktop Table View */}
      <div className="mt-4 hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[30%]">Komponen</TableHead>
              <TableHead className="w-[15%] text-center">Dibayar saat cuti</TableHead>
              <TableHead className="w-[15%] text-center">Dibayar saat PH</TableHead>
              <TableHead className="w-[15%] text-center">Dibayar saat izin dibayar</TableHead>
              <TableHead className="w-[10%] text-center">Status</TableHead>
              <TableHead className="w-[15%] text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {/* Locked Rows */}
            {BARIS_TERKUNCI.map((baris) => (
              <TableRow key={baris.kode} className="bg-surface/60">
                <TableCell>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5 font-medium text-ink">
                      <span>{baris.nama}</span>
                      <span className="font-mono text-xs text-steel">({baris.kode})</span>
                    </div>
                    <span className="text-xs text-steel">{baris.keterangan}</span>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    <Checkbox isSelected={baris.cuti} isDisabled aria-label={`Cuti ${baris.nama}`} />
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    <Checkbox isSelected={baris.ph} isDisabled aria-label={`PH ${baris.nama}`} />
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    <Checkbox isSelected={baris.izinDibayar} isDisabled aria-label={`Izin dibayar ${baris.nama}`} />
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <Badge variant="sukses">Aktif</Badge>
                </TableCell>
                <TableCell className="text-right">
                  <span className="text-xs text-steel">Terkunci</span>
                </TableCell>
              </TableRow>
            ))}

            {/* Catalog Rows */}
            {daftar.map((item) => (
              <TableRow key={item.kode}>
                <TableCell>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5 font-medium text-ink">
                      <span>{item.nama}</span>
                      <span className="font-mono text-xs text-steel">({item.kode})</span>
                    </div>
                    <span className="text-xs text-steel">
                      {susunKalimatAturan(item.dibayarSaat)}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    <Checkbox
                      isSelected={item.dibayarSaat.includes('cuti')}
                      onChange={(v) => toggleDibayarSaat(item.kode, 'cuti', v)}
                      isDisabled={!bolehUbah || !item.aktif}
                      aria-label={`Dibayar saat cuti untuk ${item.nama}`}
                    />
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    <Checkbox
                      isSelected={item.dibayarSaat.includes('ph')}
                      onChange={(v) => toggleDibayarSaat(item.kode, 'ph', v)}
                      isDisabled={!bolehUbah || !item.aktif}
                      aria-label={`Dibayar saat PH untuk ${item.nama}`}
                    />
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    <Checkbox
                      isSelected={item.dibayarSaat.includes('izin_dibayar')}
                      onChange={(v) => toggleDibayarSaat(item.kode, 'izin_dibayar', v)}
                      isDisabled={!bolehUbah || !item.aktif}
                      aria-label={`Dibayar saat izin dibayar untuk ${item.nama}`}
                    />
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <Badge variant={item.aktif ? 'sukses' : 'netral'}>
                    {item.aktif ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {item.aktif ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleAktif(item.kode, false)}
                      disabled={!bolehUbah}
                      aria-label={`Nonaktifkan ${item.nama}`}
                    >
                      Nonaktifkan
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleAktif(item.kode, true)}
                      disabled={!bolehUbah}
                      aria-label={`Aktifkan ${item.nama}`}
                    >
                      Aktifkan
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Stacked Cards View (no horizontal scroll) */}
      <div className="mt-4 flex flex-col gap-3 md:hidden">
        {/* Mobile Locked Cards */}
        {BARIS_TERKUNCI.map((baris) => (
          <div
            key={baris.kode}
            className="flex flex-col gap-2 rounded-2xl border border-hairline-soft bg-surface/60 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 font-medium text-ink">
                <span>{baris.nama}</span>
                <span className="font-mono text-xs text-steel">({baris.kode})</span>
              </div>
              <Badge variant="sukses">Aktif</Badge>
            </div>
            <p className="text-xs text-steel">{baris.keterangan}</p>
            <div className="flex flex-col gap-1 border-t border-hairline-soft pt-2">
              <Checkbox isSelected={baris.cuti} isDisabled aria-label={`Cuti ${baris.nama}`}>
                Dibayar saat cuti
              </Checkbox>
              <Checkbox isSelected={baris.ph} isDisabled aria-label={`PH ${baris.nama}`}>
                Dibayar saat PH
              </Checkbox>
              <Checkbox isSelected={baris.izinDibayar} isDisabled aria-label={`Izin dibayar ${baris.nama}`}>
                Dibayar saat izin dibayar
              </Checkbox>
            </div>
            <div className="flex justify-end pt-1">
              <span className="text-xs text-steel">Terkunci</span>
            </div>
          </div>
        ))}

        {/* Mobile Catalog Cards */}
        {daftar.map((item) => (
          <div
            key={item.kode}
            className="flex flex-col gap-2.5 rounded-2xl border border-hairline bg-canvas p-3.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 font-medium text-ink">
                <span>{item.nama}</span>
                <span className="font-mono text-xs text-steel">({item.kode})</span>
              </div>
              <Badge variant={item.aktif ? 'sukses' : 'netral'}>
                {item.aktif ? 'Aktif' : 'Nonaktif'}
              </Badge>
            </div>
            <p className="text-xs text-steel">{susunKalimatAturan(item.dibayarSaat)}</p>
            <div className="flex flex-col gap-1 border-t border-hairline-soft pt-2">
              <Checkbox
                isSelected={item.dibayarSaat.includes('cuti')}
                onChange={(v) => toggleDibayarSaat(item.kode, 'cuti', v)}
                isDisabled={!bolehUbah || !item.aktif}
                aria-label={`Dibayar saat cuti untuk ${item.nama}`}
              >
                Dibayar saat cuti
              </Checkbox>
              <Checkbox
                isSelected={item.dibayarSaat.includes('ph')}
                onChange={(v) => toggleDibayarSaat(item.kode, 'ph', v)}
                isDisabled={!bolehUbah || !item.aktif}
                aria-label={`Dibayar saat PH untuk ${item.nama}`}
              >
                Dibayar saat PH
              </Checkbox>
              <Checkbox
                isSelected={item.dibayarSaat.includes('izin_dibayar')}
                onChange={(v) => toggleDibayarSaat(item.kode, 'izin_dibayar', v)}
                isDisabled={!bolehUbah || !item.aktif}
                aria-label={`Dibayar saat izin dibayar untuk ${item.nama}`}
              >
                Dibayar saat izin dibayar
              </Checkbox>
            </div>
            <div className="flex justify-end border-t border-hairline-soft pt-2">
              {item.aktif ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toggleAktif(item.kode, false)}
                  disabled={!bolehUbah}
                  aria-label={`Nonaktifkan ${item.nama}`}
                >
                  Nonaktifkan
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toggleAktif(item.kode, true)}
                  disabled={!bolehUbah}
                  aria-label={`Aktifkan ${item.nama}`}
                >
                  Aktifkan
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Explanation Note */}
      <p className="mt-3 text-xs text-steel">
        Komponen yang dinonaktifkan tidak dapat dipilih pada struktur gaji baru. Baris yang sudah ada pada karyawan tetap dibayar sampai dilepas di Struktur gaji.
      </p>

      {/* Server Feedback */}
      {galatServer !== '' && (
        <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
          {galatServer}
        </p>
      )}
      {okServer !== '' && (
        <p role="status" className="mt-2 text-sm font-medium text-moss-dark">
          {okServer}
        </p>
      )}

      {/* Save Button */}
      {bolehUbah && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            variant="default"
            onClick={() => setDialogBuka(true)}
            disabled={!kotor || sibuk}
          >
            <FloppyDisk size={18} aria-hidden /> Simpan komponen gaji
          </Button>
          {kotor && (
            <span className="text-xs text-steel">
              Ada {perbedaan.length} perubahan yang belum disimpan.
            </span>
          )}
        </div>
      )}

      {/* Confirmation Dialog */}
      <Dialog isOpen={dialogBuka} onOpenChange={setDialogBuka}>
        <DialogHeader>
          <DialogTitle>Konfirmasi perubahan komponen gaji</DialogTitle>
          <DialogDescription>
            Periksa kembali perubahan aturan komponen sebelum menyimpannya ke server.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 flex flex-col gap-3">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
          >
            <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
            <p className="leading-snug">
              Mengubah aturan komponen akan menggugurkan persetujuan draf yang berjalan. Draf perlu disetujui ulang oleh Finance.
            </p>
          </div>

          <div>
            <span className="text-xs font-semibold text-steel uppercase tracking-wider">
              Daftar perubahan:
            </span>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink">
              {perbedaan.map((p, idx) => (
                <li key={idx}>{p}</li>
              ))}
            </ul>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setDialogBuka(false)} disabled={sibuk}>
            Batal
          </Button>
          <Button variant="default" onClick={() => void eksekusiSimpan()} disabled={sibuk}>
            {sibuk ? 'Menyimpan...' : 'Ya, simpan perubahan'}
          </Button>
        </DialogFooter>
      </Dialog>
    </section>
  );
}
