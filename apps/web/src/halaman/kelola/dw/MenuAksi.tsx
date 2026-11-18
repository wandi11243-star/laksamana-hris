import { DotsThree } from '@phosphor-icons/react';
import { Button as TombolRac, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';

export interface AksiMenu {
  id: string;
  label: string;
  bahaya?: boolean;
  aksi: () => void;
}

// The "⋯" menu of a table row: one small popover instead of a button strip.
export function MenuAksi({ label, item }: { label: string; item: AksiMenu[] }) {
  if (item.length === 0) return null;
  return (
    <MenuTrigger>
      <TombolRac
        aria-label={label}
        className="baris-tekan grid size-9 place-items-center rounded-lg text-slate outline-none hover:bg-surface data-focus-visible:outline-2 data-focus-visible:outline-ring"
      >
        <DotsThree size={22} weight="bold" aria-hidden />
      </TombolRac>
      <Popover placement="bottom end" className="min-w-44 rounded-xl border border-hairline bg-canvas p-1 shadow-md">
        <Menu aria-label={label} className="flex flex-col outline-none" onAction={(k) => item.find((i) => i.id === String(k))?.aksi()}>
          {item.map((i) => (
            <MenuItem
              key={i.id}
              id={i.id}
              className={`flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm outline-none data-focused:bg-surface ${i.bahaya ? 'text-coral-dark' : 'text-ink'}`}
            >
              {i.label}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
