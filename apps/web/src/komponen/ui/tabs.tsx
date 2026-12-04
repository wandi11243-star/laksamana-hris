import type { ComponentProps } from 'react';
import {
  TabList as TabListPrimitive,
  TabPanel as TabPanelPrimitive,
  Tab as TabPrimitive,
  Tabs as TabsPrimitive,
} from 'react-aria-components';
import { cn } from '@/lib/utils';

// The two Office tab looks. Page tabs (AppTabKelompok): a white track, the
// open part washed gold. Segmented choice (AppSeg): a paper track, the chosen
// segment a white tile with deep gold words. RAC wires roles and arrow keys.
const kelasJalurHalaman = 'inline-flex w-max items-center gap-1 rounded-field border border-hairline bg-canvas p-1 shadow-panel';

const kelasTabHalaman = (aktif: boolean) =>
  cn(
    'tinggi-isian inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap capitalize',
    aktif ? 'bg-gold-soft text-gold-deep' : 'text-slate hover:bg-surface hover:text-ink',
  );

const kelasRel = 'inline-flex max-w-full flex-wrap items-center gap-0.5 self-start rounded-field border border-hairline bg-surface p-1';
const kelasPil =
  'tinggi-segmen inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-center text-sm font-semibold whitespace-nowrap text-slate outline-none hover:text-ink data-disabled:pointer-events-none data-disabled:text-pudar data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-ring';
const kelasPilTerpilih = 'data-selected:bg-canvas data-selected:text-gold-deep data-selected:shadow-sm data-selected:ring-1 data-selected:ring-hairline data-selected:hover:text-gold-deep';
/** The segmented look for plain buttons, which carry no data-selected. */
const kelasSegmen = (aktif: boolean) => cn(kelasPil, aktif && 'bg-canvas text-gold-deep shadow-sm ring-1 ring-hairline hover:text-gold-deep');

type Kelas = { className?: string };

function Tabs({ className, ...props }: Omit<ComponentProps<typeof TabsPrimitive>, 'className'> & Kelas) {
  return <TabsPrimitive data-slot="tabs" className={cn('flex flex-col gap-4', className)} {...props} />;
}

function TabsList({ className, ...props }: Omit<ComponentProps<typeof TabListPrimitive>, 'className'> & Kelas) {
  return <TabListPrimitive data-slot="tabs-list" className={cn(kelasRel, className)} {...props} />;
}

function TabsTrigger({ className, ...props }: Omit<ComponentProps<typeof TabPrimitive>, 'className'> & Kelas) {
  return (
    <TabPrimitive
      data-slot="tabs-trigger"
      className={cn(kelasPil, kelasPilTerpilih, className)}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: Omit<ComponentProps<typeof TabPanelPrimitive>, 'className'> & Kelas) {
  return <TabPanelPrimitive data-slot="tabs-content" className={cn('flex flex-col gap-4 outline-none', className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger, kelasJalurHalaman, kelasPil, kelasPilTerpilih, kelasRel, kelasSegmen, kelasTabHalaman };
