import { Label } from '@/komponen/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/komponen/ui/select';

export interface Pilihan {
  kunci: string;
  label: string;
}

// '' ("Semua", "–") travels as this key: an empty RAC key reads as "no
// selection" and would show the placeholder instead of the option.
const KOSONG = '__kosong__';

// Filter select for Kelola bars: visible label over a listbox trigger,
// full keyboard support and typeahead from React Aria.
export function Pilih({
  label,
  nilai,
  ubah,
  opsi,
  ukuran = 'filter',
}: {
  label: string;
  nilai: string;
  ubah: (kunci: string) => void;
  opsi: Pilihan[];
  ukuran?: 'filter' | 'form';
}) {
  return (
    <Select
      selectedKey={nilai === '' ? KOSONG : nilai}
      onSelectionChange={(k) => {
        if (k === null) return;
        ubah(String(k) === KOSONG ? '' : String(k));
      }}
    >
      <Label>{label}</Label>
      <SelectTrigger className={ukuran === 'form' ? 'md:min-h-11 md:py-2' : undefined} />
      <SelectContent>
        {opsi.map((o) => (
          <SelectItem key={o.kunci} id={o.kunci === '' ? KOSONG : o.kunci}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
