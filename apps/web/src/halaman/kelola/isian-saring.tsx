import type { Lowongan, PendidikanMin, PengaturanSaring } from '@laksamana/api';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';

/** The screening settings as typed: one keyword per line. */
export interface IsianSaring {
  cocok: string;
  berkaitan: string;
  pendidikan: PendidikanMin | '';
  kota: string;
  wajib: boolean;
}

const PENDIDIKAN: PendidikanMin[] = ['SMP', 'SMA/SMK', 'D3', 'S1', 'S2'];

export function isianSaringDari(l: Pick<Lowongan, 'saring'>): IsianSaring {
  const s = l.saring;
  return {
    // Words taken from the title are shown as a hint, not as if HR had chosen them.
    cocok: s && !s.bawaan ? s.kata_cocok.join('\n') : '',
    berkaitan: s?.kata_berkaitan.join('\n') ?? '',
    pendidikan: s?.pendidikan_min ?? '',
    kota: s?.kota ?? 'Pekanbaru',
    wajib: s?.wajib_domisili ?? false,
  };
}

const baris = (v: string) => v.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);

export function isianSaringKePayload(v: IsianSaring): PengaturanSaring {
  return {
    kata_cocok: baris(v.cocok),
    kata_berkaitan: baris(v.berkaitan),
    pendidikan_min: v.pendidikan || null,
    kota: v.kota.trim(),
    wajib_domisili: v.wajib,
  };
}

export const isianSaringBerbeda = (a: IsianSaring, b: IsianSaring) =>
  JSON.stringify(isianSaringKePayload(a)) !== JSON.stringify(isianSaringKePayload(b));

export function FormIsianSaring({ nilai, ubah, lowongan }: { nilai: IsianSaring; ubah: (v: IsianSaring) => void; lowongan: Lowongan }) {
  const bawaan = lowongan.saring?.bawaan ? lowongan.saring.kata_cocok : [];
  const dilewati = lowongan.kriteria_dilewati ?? [];
  return (
    <section aria-labelledby="judul-isian-saring" className="flex flex-col gap-3 rounded-xl border border-hairline p-3">
      <div>
        <h3 id="judul-isian-saring" className="font-semibold text-ink">Saring cepat</h3>
        <p className="text-xs text-steel">Untuk nilai di Daftar Calon. Hanya dilihat HR. Pelamar tidak ditolak otomatis.</p>
      </div>
      {dilewati.length > 0 && (
        <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">
          Tidak ikut dinilai karena menyangkut data pribadi: {dilewati.map((d) => `${d.teks} (${d.jenis})`).join('; ')}.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label>
            Kata kunci cocok (nilai 9)
            <Textarea
              value={nilai.cocok}
              onChange={(e) => ubah({ ...nilai, cocok: e.target.value })}
              rows={4}
              aria-describedby="bantuan-kata-cocok"
              placeholder={'waiter\npramusaji'}
            />
          </Label>
          <p id="bantuan-kata-cocok" className="text-xs text-steel">
            Satu kata per baris.{bawaan.length > 0 && ` Kalau kosong, dipakai nama posisi: ${bawaan.join(', ')}.`}
          </p>
        </div>
        <Label>
          Kata kunci berkaitan (nilai 5)
          <Textarea value={nilai.berkaitan} onChange={(e) => ubah({ ...nilai, berkaitan: e.target.value })} rows={4} placeholder={'kasir\nrunner'} />
        </Label>
        <Label>
          Pendidikan minimal
          <NativeSelect value={nilai.pendidikan} onChange={(e) => ubah({ ...nilai, pendidikan: e.target.value as PendidikanMin | '' })}>
            <option value="">Tidak disyaratkan</option>
            {PENDIDIKAN.map((p) => <option key={p} value={p}>{p}</option>)}
          </NativeSelect>
        </Label>
        <Label>
          Kota domisili
          <Input value={nilai.kota} maxLength={60} onChange={(e) => ubah({ ...nilai, kota: e.target.value })} />
        </Label>
      </div>
      <Checkbox isSelected={nilai.wajib} onChange={(wajib) => ubah({ ...nilai, wajib })}>
        Wajib berdomisili di kota ini
      </Checkbox>
    </section>
  );
}
