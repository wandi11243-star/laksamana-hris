import { CaretDown, Check, MagnifyingGlass, X } from '@phosphor-icons/react';
import { Button, ComboBox, Group, Input, Label, ListBox, ListBoxItem, Popover } from 'react-aria-components';
import { cn } from '@/lib/utils';

export interface OpsiCombobox {
  id: string;
  nama: string;
  keterangan?: string;
}

export function Combobox({ label, opsi, nilai, ubah, hapus, placeholder = 'Cari pilihan…', disabled = false, filter = false }: {
  label: string;
  opsi: OpsiCombobox[];
  nilai: string | null;
  ubah: (nilai: string) => void;
  hapus?: () => void;
  placeholder?: string;
  disabled?: boolean;
  filter?: boolean;
}) {
  return (
    <ComboBox
      selectedKey={nilai}
      onSelectionChange={(key) => { if (key !== null) ubah(String(key)); }}
      defaultItems={opsi}
      defaultFilter={(text, query) => text.toLocaleLowerCase('id').includes(query.toLocaleLowerCase('id'))}
      allowsEmptyCollection
      isDisabled={disabled}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <Label className="text-sm font-medium text-slate">{label}</Label>
      <Group className={cn('flex min-h-11 items-center gap-2 rounded-xl border border-input bg-canvas px-3 transition-colors data-focus-within:border-ink data-focus-within:ring-2 data-focus-within:ring-ink/15 data-disabled:bg-surface', filter && 'md:min-h-9')}>
        <MagnifyingGlass size={18} aria-hidden className="shrink-0 text-steel" />
        <Input placeholder={placeholder} className={cn('-my-px min-h-11 w-full min-w-0 bg-transparent py-2 text-base text-ink outline-none placeholder:text-steel disabled:cursor-not-allowed disabled:text-steel md:text-sm', filter && 'md:min-h-8 md:py-1.5')} />
        {hapus && <button type="button" onClick={hapus} disabled={disabled} aria-label={`Hapus pilihan ${label.toLocaleLowerCase('id')}`} className={cn('-my-px grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-steel hover:bg-surface focus-visible:outline-2 focus-visible:outline-ink', filter && 'md:min-h-8 md:min-w-8')}><X size={16} aria-hidden /></button>}
        <Button aria-label={`Buka pilihan ${label.toLocaleLowerCase('id')}`} className={cn('-my-px -mr-2 grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-slate outline-none hover:bg-surface data-focus-visible:ring-2 data-focus-visible:ring-ink', filter && 'md:min-h-8 md:min-w-9')}>
          <CaretDown size={16} aria-hidden />
        </Button>
      </Group>
      <Popover offset={6} className="z-50 w-(--trigger-width) max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-hairline bg-popover shadow-[0_8px_24px_rgb(0_0_0/0.12)]">
        <ListBox className="max-h-72 overflow-auto overscroll-contain p-1 outline-none" renderEmptyState={() => <p className="px-3 py-4 text-sm text-steel">Tidak ada pilihan yang cocok.</p>}>
          {(item: OpsiCombobox) => (
            <ListBoxItem id={item.id} textValue={`${item.nama}${item.keterangan ? ` · ${item.keterangan}` : ''}`} className="relative flex min-h-11 cursor-default flex-col justify-center rounded-lg py-2 pl-3 pr-9 text-sm text-ink outline-none data-focused:bg-surface data-selected:bg-yellow-light">
              {({ isSelected }) => <>
                <span className="font-medium">{item.nama}</span>
                {item.keterangan && <span className="text-xs text-steel">{item.keterangan}</span>}
                {isSelected && <Check size={16} weight="bold" aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2" />}
              </>}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
