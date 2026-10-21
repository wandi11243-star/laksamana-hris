import type { PenggunaResponse } from '@laksamana/api';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';

// Name picker for HR screens (Penilaian, Disiplin, Rekap): roster names,
// face or not. Falls back to a raw id input when the directory fails,
// so a server hiccup never blocks HR.
export function PilihPengguna({
  nilai,
  ubah,
  label,
  semuaLabel,
}: {
  nilai: string;
  ubah: (id: string) => void;
  label: string;
  semuaLabel?: string;
}) {
  const q = useQueryAman(['pengguna'], () => klien.get<PenggunaResponse>('/hris/pengguna'));

  if (q.isError) {
    return (
      <Label>
        {label} (isi manual)
        <Input value={nilai} onChange={(e) => ubah(e.target.value)} placeholder="u-dwipa" />
      </Label>
    );
  }

  const daftar = q.data?.pengguna ?? [];
  return (
    <Label>
      {label}
      <NativeSelect value={nilai} onChange={(e) => ubah(e.target.value)} disabled={q.isPending}>
        <option value="">{q.isPending ? 'Memuat daftar orang…' : semuaLabel ?? 'Pilih orang'}</option>
        {daftar.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nama}{p.divisi !== '' ? ` · ${p.divisi}` : ''}
          </option>
        ))}
      </NativeSelect>
    </Label>
  );
}
