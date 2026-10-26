import type { RosterBulan } from '@laksamana/api';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Lock } from '@phosphor-icons/react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { cn } from '@/lib/utils';
import type { SelRoster, StagedRoster } from '../roster-batch';

interface GridRosterProps {
  data: RosterBulan;
  visibleDays: string[];
  editable: boolean;
  multiSelect: boolean;
  selected: Set<string>;
  staged: StagedRoster;
  keyOf: (u: string, d: string) => string;
  effective: (u: string, d: string) => SelRoster | undefined;
  label: (u: string, d: string) => string;
  locked: (d: string) => boolean;
  onCellClick: (u: string, d: string) => void;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>, u: string, d: string) => void;
  onPointerEnter: (u: string, d: string) => void;
  onPointerUp: () => void;
  onCellKeyDown: (event: KeyboardEvent<HTMLButtonElement>, u: string, d: string) => void;
}

const HARI_NAMA = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function GridRoster(props: GridRosterProps) {
  const shifts = new Map(props.data.shift.map((shift) => [shift.kode, shift]));
  return (
    <>
      <Table>
        <TableHeader><TableRow>
          <TableHead className="sticky left-0 z-10 min-w-32 bg-canvas">Kru</TableHead>
          {props.data.hari.map((day) => {
            const date = new Date(`${day}T12:00:00`);
            const weekend = date.getDay() === 0 || date.getDay() === 6;
            const hidden = !props.visibleDays.includes(day);
            return <TableHead key={day} className={cn('px-1 text-center', weekend && 'bg-surface', hidden && 'hidden md:table-cell')}>
              <span className={cn('block text-xs', weekend && 'text-coral-dark')}>{HARI_NAMA[date.getDay()]}</span>
              <span className="block text-sm font-semibold text-ink">{day.slice(8).replace(/^0/, '')}</span>
              {props.locked(day) && <span className="flex items-center justify-center gap-1 text-[10px] text-steel"><Lock size={12} aria-hidden />Terkunci</span>}
            </TableHead>;
          })}
        </TableRow></TableHeader>
        <TableBody>{props.data.kru.map((crew) => <TableRow key={crew.user_id}>
          <TableHead scope="row" className="sticky left-0 z-10 min-w-32 bg-canvas align-middle whitespace-normal text-ink">
            {crew.nama}{crew.jabatan != null && crew.jabatan !== '' && <span className="block font-normal text-steel">{crew.jabatan}</span>}
          </TableHead>
          {props.data.hari.map((day) => {
            const key = props.keyOf(crew.user_id, day);
            const cell = props.effective(crew.user_id, day);
            const definition = cell ? shifts.get(cell.t) : undefined;
            const selected = props.selected.has(key);
            const changed = props.staged.has(key);
            const date = new Date(`${day}T12:00:00`);
            const weekend = date.getDay() === 0 || date.getDay() === 6;
            const isLocked = props.locked(day);
            return <TableCell key={day} className={cn('p-0.5 text-center align-middle', weekend && 'bg-surface', !props.visibleDays.includes(day) && 'hidden md:table-cell')}>
              <button
                type="button"
                onClick={() => props.onCellClick(crew.user_id, day)}
                onPointerDown={(event) => props.onPointerDown(event, crew.user_id, day)}
                onPointerEnter={() => props.onPointerEnter(crew.user_id, day)}
                onPointerUp={props.onPointerUp}
                onKeyDown={(event) => props.onCellKeyDown(event, crew.user_id, day)}
                data-roster-cell
                tabIndex={0}
                disabled={!props.editable || isLocked}
                aria-label={props.label(crew.user_id, day)}
                aria-pressed={props.multiSelect ? selected : undefined}
                style={definition ? { backgroundColor: `${definition.warna}38` } : undefined}
                className={`grid h-14 w-full min-w-16 place-items-center rounded-xl px-1.5 text-xs leading-tight transition-colors ${
                  cell ? 'font-semibold text-ink' : 'text-steel'
                } ${!cell && !weekend ? 'bg-canvas' : ''} ${isLocked ? 'cursor-not-allowed opacity-60' : ''} ${changed ? 'outline outline-2 outline-offset-[-2px] outline-yellow-deep' : ''} ${
                  selected ? 'outline outline-2 outline-offset-[-2px] outline-primary' : ''
                } ${props.editable ? '' : 'cursor-default'}`}
              >
                {cell ? <span className="flex max-w-full flex-col items-center">
                  <span className="max-w-full truncate">{definition?.nama ?? cell.t}</span>
                  <span className="max-w-full truncate text-[10px] font-medium">{cell.t}{definition?.libur ? ' · Libur' : ''}</span>
                  {cell.n !== '' && <span className="max-w-full truncate text-[10px] font-normal text-steel">{cell.n}</span>}
                </span> : <span className="flex flex-col text-[10px] leading-tight"><span>Belum diatur</span><span>Tidak terjadwal</span></span>}
              </button>
            </TableCell>;
          })}
        </TableRow>)}</TableBody>
      </Table>
      {props.data.shift.length > 0 && <ul aria-label="Keterangan warna shift" className="flex flex-wrap gap-2">
        {props.data.shift.map((shift) => <li key={shift.kode} className="flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 text-xs text-ink">
          <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: shift.warna }} />
          <span className="font-medium">{shift.nama} ({shift.kode})</span>
          <span className="text-steel">{shift.libur ? 'libur' : `${shift.mulai}-${shift.selesai}`}</span>
        </li>)}
      </ul>}
    </>
  );
}
