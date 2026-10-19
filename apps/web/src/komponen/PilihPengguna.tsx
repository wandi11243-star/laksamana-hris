import type { PenggunaResponse } from '@laksamana/api';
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
      <label className="flex flex-col gap-1 text-sm font-medium text-ink">
        {label} (isi manual)
        <input
          value={nilai}
          onChange={(e) => ubah(e.target.value)}
          placeholder="u-dwipa"
          className="input-teks"
        />
      </label>
    );
  }

  const daftar = q.data?.pengguna ?? [];
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
      {label}
      <select
        value={nilai}
        onChange={(e) => ubah(e.target.value)}
        disabled={q.isPending}
        className="input-teks"
      >
        <option value="">{q.isPending ? 'Memuat daftar orang…' : semuaLabel ?? 'Pilih orang'}</option>
        {daftar.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nama}{p.divisi !== '' ? ` · ${p.divisi}` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
