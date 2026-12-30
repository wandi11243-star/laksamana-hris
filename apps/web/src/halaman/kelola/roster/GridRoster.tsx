import type { DwJadwalRow, RosterBulan } from '@laksamana/api';
import { Link } from 'react-router';
import { Button as TombolRac, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import type { KeyboardEvent } from 'react';
import { Check, Eraser, Lock } from '@phosphor-icons/react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import type { PointerEvent } from 'react';
import { BingkaiGeser } from '@/komponen/BingkaiGeser';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { cn } from '@/lib/utils';
import { inisial, tintDivisi } from '../organisasi/warna';
import { hitungCakupan } from './cakupan';
import { tanggalDalamCakupan } from './cakupan-tanggal';
import { isSelCutiTerlindungi } from './kode-terkunci';
import { warnaShift } from './warna-shift';
import { HADIR_DW, kodeShiftDw, labelDivisiDw } from '../../../lib/dw';
import type { SelRoster, StagedRoster } from '../roster-batch';
import { buttonVariants } from '@/komponen/ui/button';
import type { AturHalaman } from '../../../lib/halaman';
import { Paginasi } from '../../../komponen/Paginasi';

interface GridRosterProps {
  /** Every crew member loaded so far; `baris` is the page on screen. */
  data: RosterBulan;
  baris: RosterBulan['kru'];
  hal: AturHalaman;
  total: number;
  sibuk?: boolean;
  /** Saved cells per day and shift over the whole division. */
  cakupanSemua?: Record<string, Record<string, number>>;
  /** Approved DW shifts of this division: shown below the crew, read-only. */
  dw?: DwJadwalRow[];
  today?: string;
  visibleDays: string[];
  editable: boolean;
  multiSelect: boolean;
  selected: Set<string>;
  activeCell?: string;
  staged: StagedRoster;
  quickFill?: boolean;
  paintTrail?: ReadonlyMap<string, SelRoster | null>;
  keyOf: (u: string, d: string) => string;
  effective: (u: string, d: string) => SelRoster | undefined;
  label: (u: string, d: string) => string;
  locked: (d: string) => boolean;
  allowRestrictedTarget?: boolean;
  onCellClick: (u: string, d: string) => void;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>, u: string, d: string) => void;
  onPointerEnter: (u: string, d: string) => void;
  onPointerUp: () => void;
  onCellKeyDown: (event: KeyboardEvent<HTMLButtonElement>, u: string, d: string) => void;
  onDragDrop: (sumber: { u: string; d: string }, tujuan: { u: string; d: string }) => void;
  onPaletteDrop: (kode: string, tujuan: { u: string; d: string }) => void;
}

const HARI_NAMA = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function GridRoster(props: GridRosterProps) {
  const shifts = new Map(props.data.shift.map((shift) => [shift.kode, shift]));
  const dwPerOrang = [...(props.dw ?? []).reduce((peta, r) => {
    const o = peta.get(r.dwId) ?? { dwId: r.dwId, nama: r.nama, posisi: r.posisi, baris: [] as DwJadwalRow[] };
    o.baris.push(r);
    return peta.set(r.dwId, o);
  }, new Map<string, { dwId: string; nama: string; posisi: string; baris: DwJadwalRow[] }>()).values()];
  const kruIds = props.data.kru.map((crew) => crew.user_id);
  const crewById = new Map(props.data.kru.map((crew) => [crew.user_id, crew]));
  const isAllowed = (user: string, day: string) => {
    const dates = crewById.get(user)?.allowed_dates;
    return tanggalDalamCakupan(dates, day);
  };
  // Coverage counts stay over every person: the server's saved totals, with the
  // loaded crew's saved cells swapped for what is on screen.
  const tersimpan = new Map(props.data.sel.map((s) => [`${s.u}|${s.d}`, s]));
  const dimuat = hitungCakupan(props.data.hari, kruIds, props.data.shift, props.effective, isAllowed);
  const awal = hitungCakupan(props.data.hari, kruIds, props.data.shift, (u, d) => tersimpan.get(`${u}|${d}`), isAllowed);
  const cakupan = dimuat.map((c, i) => ({
    hari: c.hari,
    jumlah: c.jumlah.map((j, n) => ({
      kode: j.kode,
      jumlah: props.cakupanSemua ? (props.cakupanSemua[c.hari]?.[j.kode] ?? 0) - (awal[i]?.jumlah[n]?.jumlah ?? 0) + j.jumlah : j.jumlah,
    })),
  }));
  const kelompokMinggu = props.data.hari.reduce<string[][]>((kelompok, hari, indeks) => {
    const minggu = Math.floor(indeks / 7);
    if (!kelompok[minggu]) kelompok[minggu] = [];
    kelompok[minggu]?.push(hari);
    return kelompok;
  }, []);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const selesaiDrag = (event: DragEndEvent) => {
    const source = event.active.data.current as { u: string; d: string } | undefined;
    const target = event.over?.data.current as { u: string; d: string } | undefined;
    if (source && target) props.onDragDrop(source, target);
  };
  return (
    <DndContext sensors={sensors} onDragEnd={selesaiDrag}>
    <BingkaiGeser label="Jadwal roster, geser horizontal" petunjuk="Geser ke samping untuk melihat semua tanggal">
      {(diAwal) => (
      <Table className="min-w-[76rem] border-separate border-spacing-0">
        <TableHeader>
          <TableRow>
            <TableHead rowSpan={props.dw !== undefined ? 4 : 3} className={cn('sticky left-0 z-20 min-w-48 bg-surface', !diAwal && 'drop-shadow-sm')}>Kru</TableHead>
            {kelompokMinggu.map((week, index) => <TableHead
              key={`minggu-${index}`}
              colSpan={week.length}
              className={cn('bg-surface text-left text-xs font-semibold', !week.some((day) => props.visibleDays.includes(day)) && 'hidden md:table-cell')}
            >
              Minggu {index + 1}
            </TableHead>)}
          </TableRow>
          <TableRow>
            {props.data.hari.map((day) => {
              const date = new Date(`${day}T12:00:00`);
              const weekend = date.getDay() === 0 || date.getDay() === 6;
              const isToday = day === props.today;
              return <TableHead
                key={day}
                className={cn('min-w-20 px-1 text-center', weekend && 'bg-yellow-light/50', isToday && 'bg-yellow-light', !props.visibleDays.includes(day) && 'hidden md:table-cell')}
              >
                <span className="block text-xs text-steel">{HARI_NAMA[date.getDay()]}</span>
                <span className="block text-sm font-semibold text-ink">{date.getDate()}</span>
                <span className="block text-[12.5px] text-steel">{date.toLocaleDateString('id-ID', { month: 'short' })}</span>
                {isToday && <span className="sr-only">Hari ini</span>}
                {props.locked(day) && (
                  <span className="flex items-center justify-center gap-1 text-[12px] text-steel">
                    <Lock size={12} aria-hidden />Terkunci
                  </span>
                )}
              </TableHead>;
            })}
          </TableRow>
          <TableRow aria-label="Cakupan per shift">
            {cakupan.map(({ hari, jumlah }) => <TableHead
              key={hari}
              className={cn('min-w-20 px-1 text-center text-[12.5px] font-medium text-steel', !props.visibleDays.includes(hari) && 'hidden md:table-cell')}
            >
              {jumlah.filter((j) => j.jumlah > 0).map((j, index) => <span key={j.kode}>{index > 0 ? ' · ' : ''}{j.kode.slice(0, 1)} {j.jumlah}</span>)}
            </TableHead>)}
          </TableRow>
          {props.dw !== undefined && (
            <TableRow aria-label="Total per hari">
              {cakupan.map(({ hari, jumlah }) => <TableHead
                key={hari}
                className={cn('min-w-20 px-1 pb-2 text-center text-[12.5px] font-semibold text-ink', !props.visibleDays.includes(hari) && 'hidden md:table-cell')}
              >
                Kru {jumlah.reduce((n, j) => n + j.jumlah, 0)} + DW {(props.dw ?? []).filter((r) => r.tgl === hari).length}
              </TableHead>)}
            </TableRow>
          )}
        </TableHeader>
        <TableBody>
          {props.baris.map((crew) => <TableRow key={crew.user_id}>
            <TableHead scope="row" className={cn('sticky left-0 z-10 min-w-48 bg-canvas align-middle whitespace-normal text-ink', !diAwal && 'drop-shadow-sm')}>
              {(() => {
                const assignments = props.data.hari.flatMap((day) => {
                  if (!isAllowed(crew.user_id, day)) return [];
                  const cell = props.effective(crew.user_id, day);
                  return cell ? [cell] : [];
                });
                // Sum whole minutes, then convert once: adding span / 60 per block piles up float error (59.9333…).
                const minutes = assignments.reduce((total, cell) => {
                  const shift = shifts.get(cell.t);
                  if (!shift || shift.libur) return total;
                  const toMinutes = (value: string) => { const [h = 0, m = 0] = value.split(':').map(Number); return h * 60 + m; };
                  const blocks = shift.blok.length > 0 ? shift.blok : [{ mulai: shift.mulai || cell.m, selesai: shift.selesai || cell.s }];
                  return total + blocks.reduce((sum, block) => {
                    if (!block.mulai || !block.selesai) return sum;
                    let span = toMinutes(block.selesai) - toMinutes(block.mulai);
                    if (span < 0) span += 1440;
                    return sum + span;
                  }, 0);
                }, 0);
                const hours = (minutes / 60).toLocaleString('id-ID', { maximumFractionDigits: 1 });
                const days = assignments.filter((cell) => !shifts.get(cell.t)?.libur).length;
                return <span className="block pl-11 text-[12px] font-normal text-steel">{hours} jam · {days} hari</span>;
              })()}
              <div className="flex items-center gap-2">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold', tintDivisi(props.data.divisi))}>
                  {inisial(crew.nama)}
                </span>
                <span>
                  {crew.nama}
                  {crew.jabatan != null && crew.jabatan !== '' && (
                    <span className="block text-xs font-normal text-steel">{crew.jabatan}</span>
                  )}
                </span>
              </div>
            </TableHead>
            {props.data.hari.map((day) => {
              const bolehTanggal = tanggalDalamCakupan(crew.allowed_dates, day);
              const key = props.keyOf(crew.user_id, day);
              const painted = props.paintTrail?.has(key) ?? false;
              const cell = painted ? props.paintTrail?.get(key) ?? undefined : props.effective(crew.user_id, day);
              const definition = cell ? shifts.get(cell.t) : undefined;
              const selected = props.selected.has(key) || props.activeCell === key;
              const changed = props.staged.has(key);
              const date = new Date(`${day}T12:00:00`);
              const weekend = date.getDay() === 0 || date.getDay() === 6;
              const isLocked = props.locked(day);
              const isToday = day === props.today;
              const restricted = !!cell && isSelCutiTerlindungi(cell);
              const tint = cell ? warnaShift(cell.t, definition?.libur) : null;
              const jam = definition?.libur
                ? ''
                : definition && definition.mulai
                  ? `${definition.mulai}–${definition.selesai}`
                  : [cell?.m, cell?.s].filter(Boolean).join('–');
              return <TableCell
                key={day}
                className={cn('p-1 text-center align-middle', weekend && 'bg-yellow-light/25', isToday && 'bg-yellow-light/50', !props.visibleDays.includes(day) && 'hidden md:table-cell')}
              >
              <TargetCell u={crew.user_id} d={day} enabled={props.editable && bolehTanggal && !isLocked && !props.quickFill} draggable={bolehTanggal && cell != null && !restricted} kode={cell?.t ?? ''}>
                <button
                  type="button"
                  onClick={() => props.onCellClick(crew.user_id, day)}
                  onPointerDown={(event) => props.onPointerDown(event, crew.user_id, day)}
                  onPointerEnter={() => props.onPointerEnter(crew.user_id, day)}
                  onPointerUp={props.onPointerUp}
                  onKeyDown={(event) => props.onCellKeyDown(event, crew.user_id, day)}
                  onDragOver={(event) => { if (event.dataTransfer.types.includes('text/roster-shift')) event.preventDefault(); }}
                  onDrop={(event) => {
                    const kode = event.dataTransfer.getData('text/roster-shift');
                    if (kode) { event.preventDefault(); props.onPaletteDrop(kode, { u: crew.user_id, d: day }); }
                  }}
                  data-roster-cell
                  data-roster-user={crew.user_id}
                  data-roster-date={day}
                  tabIndex={0}
                  disabled={!props.editable || !bolehTanggal || isLocked || (restricted && !props.allowRestrictedTarget)}
                  aria-label={`${props.label(crew.user_id, day)}${!bolehTanggal ? ', di luar Divisi kru pada tanggal ini' : ''}${painted ? cell ? `, dipilih untuk shift ${cell.t}` : ', dipilih untuk dikosongkan' : ''}`}
                  aria-pressed={props.multiSelect ? selected : undefined}
                  className={cn(
                    'relative grid h-14 w-full min-w-16 place-content-center rounded-lg border px-1 text-xs leading-tight transition-colors',
                    tint ? `${tint.latar} ${tint.teks} border-transparent` : 'border-dashed border-hairline-strong bg-canvas text-steel',
                    isLocked && 'cursor-not-allowed opacity-60',
                    !bolehTanggal && 'cursor-not-allowed opacity-45',
                    restricted && 'cursor-not-allowed bg-[repeating-linear-gradient(135deg,#f7f8fa,#f7f8fa_5px,#e8ebef_5px,#e8ebef_9px)] text-steel',
                    changed && 'outline outline-2 outline-offset-[-2px] outline-yellow-deep',
                    isToday && 'ring-1 ring-inset ring-yellow-deep/60',
                    selected && 'outline outline-2 outline-offset-[-2px] outline-primary',
                    painted && 'outline outline-2 outline-offset-[-2px] outline-primary',
                    props.quickFill && !isLocked && !restricted && 'cursor-crosshair select-none',
                    props.editable && bolehTanggal && !isLocked && !restricted && 'hover:border-yellow-deep',
                  )}
                >
                  {painted && <span aria-hidden className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-primary text-on-primary">{cell ? <Check size={11} weight="bold" /> : <Eraser size={11} weight="bold" />}</span>}
                  {restricted ? (
                    <>
                      <Lock size={15} aria-hidden />
                      <span className="max-w-20 truncate">{cell?.n || cell?.t}</span>
                    </>
                  ) : !bolehTanggal ? (
                    <span className="max-w-20 text-[12px]">{cell?.t ? `${cell.t} · Divisi lain` : 'Divisi lain'}</span>
                  ) : cell ? (
                    <>
                      <span className="text-base font-bold leading-none">
                        {definition?.libur ? 'OFF' : cell.t.slice(0, 2)}
                      </span>
                      {jam && (
                        <>
                          <span className="mt-1 hidden max-w-20 truncate text-[12px] md:block">{jam}</span>
                          <span className="mt-1 max-w-20 truncate text-[12px] md:hidden">
                            {jam.replace(/:00/g, '')}
                          </span>
                        </>
                      )}
                      {cell.n && <span className="sr-only">{cell.n}</span>}
                    </>
                  ) : (
                    <span className="text-[12px]">kosong</span>
                  )}
                </button>
                </TargetCell>
              </TableCell>;
            })}
          </TableRow>)}
          {dwPerOrang.length > 0 && (
            <>
              <TableRow>
                <TableHead colSpan={props.data.hari.length + 1} className="bg-surface text-left text-xs font-semibold">
                  Pekerja harian · hanya dibaca, kelola di Jadwal Parttime
                </TableHead>
              </TableRow>
              {dwPerOrang.map((o) => <TableRow key={o.dwId}>
                <TableHead scope="row" className={cn('sticky left-0 z-10 min-w-48 bg-canvas align-middle whitespace-normal text-ink', !diAwal && 'drop-shadow-sm')}>
                  <Link to={`/kelola/karyawan/dw/${o.dwId}`} className="flex items-center gap-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-ink bg-surface text-[12px] font-semibold text-ink">DW</span>
                    <span>
                      {o.nama}
                      <span className="block text-xs font-normal text-steel">{o.posisi}</span>
                    </span>
                  </Link>
                </TableHead>
                {props.data.hari.map((day) => {
                  const shiftHari = o.baris.filter((r) => r.tgl === day);
                  return <TableCell key={day} className={cn('p-1 text-center align-middle', !props.visibleDays.includes(day) && 'hidden md:table-cell')}>
                    {shiftHari.map((r) => {
                      const tint = warnaShift(kodeShiftDw(r.m));
                      return (
                        <DialogTrigger key={r.id}>
                          <TombolRac
                            aria-label={`${o.nama}, DW, ${r.m} sampai ${r.s}`}
                            className={cn('relative mb-0.5 grid h-14 w-full min-w-16 place-content-center rounded-lg border border-dashed border-ink px-1 text-[12px] leading-tight outline-none focus-visible:outline-2 focus-visible:outline-ring', tint.latar, tint.teks)}
                          >
                            <span className="absolute right-0.5 top-0.5 rounded bg-primary px-1 text-[9px] font-bold text-on-primary">DW</span>
                            <span className="max-w-20 truncate font-semibold">{r.m}–{r.s}</span>
                          </TombolRac>
                          <Popover placement="bottom" className="w-60 rounded-xl border border-hairline bg-canvas p-3 shadow-md">
                            <Dialog aria-label={`Shift DW ${o.nama}`} className="flex flex-col gap-1 text-sm outline-none">
                              <p className="font-semibold text-ink">{o.nama}</p>
                              <p className="text-steel">{r.m}–{r.s} · {labelDivisiDw(r.divisi)}{r.posisi ? ` · ${r.posisi}` : ''}</p>
                              <p className="text-ink">Disetujui · {r.hadir ? HADIR_DW[r.hadir] ?? r.hadir : 'Belum dikonfirmasi'}</p>
                              <Link to={`/kelola/dw?tgl=${r.tgl}`} className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-1 self-start`}>Buka di Jadwal Parttime</Link>
                            </Dialog>
                          </Popover>
                        </DialogTrigger>
                      );
                    })}
                  </TableCell>;
                })}
              </TableRow>)}
            </>
          )}
        </TableBody>
      </Table>
      )}
    </BingkaiGeser>
    <Paginasi {...props.hal} total={props.total} satuan="kru" sibuk={props.sibuk} className="mt-3" />
    <GhostShift />
    </DndContext>
  );
}

function TargetCell({ u, d, enabled, draggable, kode, children }: {
  u: string;
  d: string;
  enabled: boolean;
  draggable: boolean;
  kode: string;
  children: React.ReactNode;
}) {
  const { setNodeRef: setTargetRef, isOver } = useDroppable({ id: `target|${u}|${d}`, data: { u, d }, disabled: !enabled });
  const drag = useDraggable({ id: `shift|${u}|${d}`, data: { u, d, kode }, disabled: !enabled || !draggable });
  const setRef = (node: HTMLDivElement | null) => { setTargetRef(node); drag.setNodeRef(node); };
  return <div
    ref={setRef}
    {...(enabled && draggable ? drag.attributes : {})}
    {...(enabled && draggable ? drag.listeners : {})}
    className={cn(isOver && 'rounded-lg outline outline-2 outline-yellow-deep', drag.isDragging && 'opacity-40')}
  >
    {children}
  </div>;
}

function GhostShift() {
  const { active } = useDndContext();
  const kode = (active?.data.current as { kode?: string } | undefined)?.kode;
  return (
    <DragOverlay dropAnimation={null}>
      {kode ? (
        <div className="rounded-lg border border-yellow-deep bg-yellow-light px-5 py-3 text-base font-bold text-ink">
          {kode}
        </div>
      ) : null}
    </DragOverlay>
  );
}
