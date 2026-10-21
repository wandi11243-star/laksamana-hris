import type { ComponentProps } from 'react';
import {
  TabList as TabListPrimitive,
  TabPanel as TabPanelPrimitive,
  Tab as TabPrimitive,
  Tabs as TabsPrimitive,
} from 'react-aria-components';
import { cn } from '@/lib/utils';

// Tab pills (DESIGN.md tab-pill): the selected tab is the black pill, the
// rest stay outlined with steel text. RAC wires roles, roving focus and
// arrow keys; selectedKey/onSelectionChange carry the tab id.
const kelasPil =
  'inline-grid min-h-11 cursor-pointer place-items-center rounded-full border border-hairline bg-canvas px-4 py-2 text-sm font-medium whitespace-nowrap text-steel outline-none hover:text-ink data-disabled:pointer-events-none data-disabled:text-pudar data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-ring';

type Kelas = { className?: string };

function Tabs({ className, ...props }: Omit<ComponentProps<typeof TabsPrimitive>, 'className'> & Kelas) {
  return <TabsPrimitive data-slot="tabs" className={cn('flex flex-col gap-4', className)} {...props} />;
}

function TabsList({ className, ...props }: Omit<ComponentProps<typeof TabListPrimitive>, 'className'> & Kelas) {
  return <TabListPrimitive data-slot="tabs-list" className={cn('flex gap-2', className)} {...props} />;
}

function TabsTrigger({ className, ...props }: Omit<ComponentProps<typeof TabPrimitive>, 'className'> & Kelas) {
  return (
    <TabPrimitive
      data-slot="tabs-trigger"
      className={cn(
        kelasPil,
        'data-selected:border-primary data-selected:bg-primary data-selected:text-primary-foreground data-selected:hover:text-primary-foreground',
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: Omit<ComponentProps<typeof TabPanelPrimitive>, 'className'> & Kelas) {
  return <TabPanelPrimitive data-slot="tabs-content" className={cn('flex flex-col gap-4 outline-none', className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger, kelasPil };
