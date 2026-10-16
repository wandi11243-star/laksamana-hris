import { Button, Label, ListBox, ListBoxItem, Popover, Select, SelectValue } from 'react-aria-components';

export interface Pilihan {
  kunci: string;
  label: string;
}

// Accessible select (React Aria): label, popover list, full keyboard support.
export function Pilih({
  label,
  nilai,
  ubah,
  opsi,
}: {
  label: string;
  nilai: string;
  ubah: (kunci: string) => void;
  opsi: Pilihan[];
}) {
  return (
    <Select
      selectedKey={nilai}
      onSelectionChange={(k) => ubah(String(k))}
      aria-label={label}
      className="flex min-h-11 items-center gap-2 rounded border border-garis bg-white px-2 text-sm"
    >
      <Label className="text-xs text-bisik">{label}</Label>
      <Button className="flex flex-1 items-center justify-between gap-2 py-2 text-left">
        <SelectValue />
        <span aria-hidden>▾</span>
      </Button>
      <Popover className="min-w-48 rounded border border-garis bg-white shadow-lg">
        <ListBox items={opsi} className="max-h-64 overflow-auto p-1">
          {(item) => (
            <ListBoxItem id={item.kunci} textValue={item.label} className="rounded px-2 py-2 text-sm data-[selected]:bg-latar data-[focused]:bg-latar">
              {item.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}
