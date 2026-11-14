import type { PenggunaResponse } from '@laksamana/api';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Combobox, type OpsiCombobox } from '@/komponen/ui/combobox';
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
  filter = false,
}: {
  nilai: string;
  ubah: (id: string) => void;
  label: string;
  semuaLabel?: string;
  filter?: boolean;
}) {
  const q = useQueryAman(['pengguna'], () => klien.get<PenggunaResponse>('/hris/pengguna'));

  if (q.isError) {
    return (
      <Label>
        {label} (isi manual)
        <Input ukuran={filter || semuaLabel !== undefined ? 'filter' : 'form'} value={nilai} onChange={(e) => ubah(e.target.value)} placeholder="u-dwipa" />
      </Label>
    );
  }

  const opsi: OpsiCombobox[] = (q.data?.pengguna ?? []).map((p) => ({ id: p.id, nama: p.nama, keterangan: p.divisi || undefined }));
  if (semuaLabel) opsi.unshift({ id: '__semua__', nama: semuaLabel });
  return (
    <Combobox label={label} opsi={opsi} nilai={nilai || (semuaLabel ? '__semua__' : null)} ubah={(id) => ubah(id === '__semua__' ? '' : id)} hapus={nilai ? () => ubah('') : undefined} placeholder={q.isPending ? 'Memuat daftar orang…' : 'Cari nama atau divisi…'} disabled={q.isPending} filter={filter || semuaLabel !== undefined} />
  );
}
