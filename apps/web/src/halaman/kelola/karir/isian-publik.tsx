import type { Lowongan, TampilLowongan, WaktuKerjaKarir } from '@laksamana/api';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';

// Public copy HR writes for the career site. Kept as strings so the form can
// be compared with its snapshot (discard guard) and sent as a PATCH body.
export interface IsianPublik {
  tentang_peran: string;
  tanggung_jawab: string;
  kualifikasi_publik: string;
  waktu_kerja: WaktuKerjaKarir[];
  usia_min: string;
  tampil: TampilLowongan;
}

export const WAKTU_KERJA: Array<{ kunci: WaktuKerjaKarir; label: string }> = [
  { kunci: 'PAGI', label: 'Pagi' },
  { kunci: 'SORE', label: 'Sore' },
  { kunci: 'MALAM', label: 'Malam' },
  { kunci: 'BERGANTIAN', label: 'Bergantian' },
];

export const ISIAN_PUBLIK_KOSONG: IsianPublik = {
  tentang_peran: '',
  tanggung_jawab: '',
  kualifikasi_publik: '',
  waktu_kerja: [],
  usia_min: '',
  tampil: 'WEBSITE',
};

export function isianPublikDari(l: Lowongan): IsianPublik {
  return {
    tentang_peran: l.tentang_peran ?? '',
    tanggung_jawab: l.tanggung_jawab ?? '',
    kualifikasi_publik: l.kualifikasi_publik ?? '',
    waktu_kerja: l.waktu_kerja ?? [],
    usia_min: l.usia_min == null ? '' : String(l.usia_min),
    tampil: l.tampil ?? 'WEBSITE',
  };
}

export function isianPublikBerbeda(a: IsianPublik, b: IsianPublik): boolean {
  return (
    a.tentang_peran !== b.tentang_peran ||
    a.tanggung_jawab !== b.tanggung_jawab ||
    a.kualifikasi_publik !== b.kualifikasi_publik ||
    a.usia_min !== b.usia_min ||
    a.tampil !== b.tampil ||
    [...a.waktu_kerja].sort().join() !== [...b.waktu_kerja].sort().join()
  );
}

/** Request body fields; empty text becomes null so HR can clear a field. */
export function isianPublikKePayload(v: IsianPublik) {
  return {
    tentang_peran: v.tentang_peran.trim() || null,
    tanggung_jawab: v.tanggung_jawab.trim() || null,
    kualifikasi_publik: v.kualifikasi_publik.trim() || null,
    waktu_kerja: v.waktu_kerja.length ? v.waktu_kerja : null,
    usia_min: v.usia_min.trim() === '' ? null : Number(v.usia_min),
  };
}

/** Returns an error message, or '' when the age field is valid. */
export function cekUsiaMin(usia: string): string {
  if (usia.trim() === '') return '';
  const n = Number(usia);
  return Number.isInteger(n) && n >= 1 && n <= 99
    ? ''
    : 'Usia minimal berupa angka 1–99, atau kosongkan.';
}

export function PilihTampil({
  nilai,
  ubah,
  nonaktif,
}: {
  nilai: TampilLowongan;
  ubah: (v: TampilLowongan) => void;
  nonaktif?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2" disabled={nonaktif}>
      <legend className="mb-2 text-sm font-medium text-ink">
        Di mana lowongan ini tampil?
      </legend>
      <ToggleGroup
        aria-label="Tampil di website"
        selectionMode="single"
        disallowEmptySelection
        isDisabled={nonaktif}
        selectedKeys={[nilai]}
        onSelectionChange={(keys) => {
          const v = [...keys][0];
          if (v === 'WEBSITE' || v === 'LINK') ubah(v);
        }}
        className="flex-col sm:flex-row"
      >
        <ToggleGroupItem id="WEBSITE" className="flex-1">
          Tampil di website karir
        </ToggleGroupItem>
        <ToggleGroupItem id="LINK" className="flex-1">
          Hanya lewat link
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="text-xs text-steel">
        {nilai === 'WEBSITE'
          ? 'Muncul di daftar lowongan dan bisa dicari siapa saja.'
          : 'Tidak muncul di daftar. Hanya orang yang menerima link yang bisa membukanya.'}
      </p>
    </fieldset>
  );
}

export function FormIsianPublik({
  nilai,
  ubah,
  galat,
}: {
  nilai: IsianPublik;
  ubah: (v: IsianPublik) => void;
  galat?: string;
}) {
  const set = <K extends keyof IsianPublik>(k: K, v: IsianPublik[K]) =>
    ubah({ ...nilai, [k]: v });
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-steel">
        Teks ini tampil di website karir. Awali baris dengan “- ” untuk butir,
        kosongkan satu baris untuk paragraf baru. Biaya dan jumlah orang tidak
        pernah tampil.
      </p>
      <Label>
        Tentang peran
        <Textarea
          rows={4}
          value={nilai.tentang_peran}
          onChange={(e) => set('tentang_peran', e.target.value)}
        />
      </Label>
      <Label>
        Yang akan dikerjakan
        <Textarea
          rows={4}
          value={nilai.tanggung_jawab}
          onChange={(e) => set('tanggung_jawab', e.target.value)}
          placeholder={'- Membuat kopi sesuai resep\n- Menjaga bar tetap bersih'}
        />
      </Label>
      <Label>
        Kualifikasi
        <Textarea
          rows={4}
          value={nilai.kualifikasi_publik}
          onChange={(e) => set('kualifikasi_publik', e.target.value)}
        />
      </Label>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Waktu kerja</legend>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:flex sm:flex-wrap sm:gap-x-5">
          {WAKTU_KERJA.map((w) => (
            <Checkbox
              key={w.kunci}
              isSelected={nilai.waktu_kerja.includes(w.kunci)}
              onChange={(pilih) =>
                set(
                  'waktu_kerja',
                  pilih
                    ? [...nilai.waktu_kerja, w.kunci]
                    : nilai.waktu_kerja.filter((x) => x !== w.kunci),
                )
              }
            >
              {w.label}
            </Checkbox>
          ))}
        </div>
      </fieldset>
      <Label>
        Usia minimal
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={99}
          value={nilai.usia_min}
          onChange={(e) => set('usia_min', e.target.value)}
          placeholder="Boleh dikosongkan"
        />
      </Label>
      {galat && (
        <p role="alert" className="text-sm text-coral-dark">
          {galat}
        </p>
      )}
    </div>
  );
}
