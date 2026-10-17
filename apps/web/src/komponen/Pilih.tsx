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
      className="flex min-h-11 items-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-2 text-sm text-ink"
    >
      <Label className="text-xs text-steel">{label}</Label>
      <Button className="flex flex-1 items-center justify-between gap-2 py-2 text-left">
        <SelectValue />
        <span aria-hidden>▾</span>
      </Button>
      <Popover className="min-w-48 rounded-xl border border-hairline bg-canvas shadow-lg">
        <ListBox items={opsi} className="max-h-64 overflow-auto p-1">
          {(item) => (
            <ListBoxItem id={item.kunci} textValue={item.label} className="rounded-lg px-2 py-2 text-sm text-ink data-[selected]:bg-surface data-[focused]:bg-surface">
              {item.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}
