import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type ComponentProps, type ReactNode, type Ref } from 'react';
import { parseDate, today, type CalendarDate } from '@internationalized/date';
import { CalendarBlank, CalendarDots, CaretDoubleLeft, CaretDoubleRight, CaretDown, CaretLeft, CaretRight, Check, Clock, X } from '@phosphor-icons/react';
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Dialog,
  DialogTrigger,
  Heading,
  I18nProvider,
  Input as InputPrimitive,
  Popover,
} from 'react-aria-components';
import { cn } from '@/lib/utils';

// Office's date, month and time fields (AppTanggal, AppBulan, AppJam): a
// field-looking button with a gold icon that opens the app's own picker. The
// native input stays underneath as the labelled control that holds the value,
// so forms, min/max, required and onChange behave as with a plain input.

export type JenisWaktu = 'date' | 'month' | 'time';

type PropsInput = Omit<ComponentProps<typeof InputPrimitive>, 'className' | 'type'>;

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const ZONA = 'Asia/Jakarta';
/** From this field width on, a date is written out with its weekday. */
const LEBAR_PANJANG = 240;

const dua = (n: number) => String(n).padStart(2, '0');

function keTanggal(v: unknown): CalendarDate | undefined {
  if (typeof v !== 'string' || v === '') return undefined;
  try {
    return parseDate(v);
  } catch {
    return undefined;
  }
}

function uraiBulan(v: unknown): { y: number; m: number } | null {
  const c = /^(\d{4})-(\d{2})/.exec(String(v ?? ''));
  return c ? { y: Number(c[1]), m: Number(c[2]) } : null;
}

function teksNilai(jenis: JenisWaktu, v: string, panjang: boolean): string {
  if (jenis === 'time') return v.slice(0, 5);
  if (jenis === 'month') {
    const b = uraiBulan(v);
    return b ? `${BULAN[b.m - 1] ?? ''} ${b.y}` : '';
  }
  const t = keTanggal(v);
  if (!t) return '';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    day: 'numeric',
    year: 'numeric',
    ...(panjang ? { weekday: 'long', month: 'long' } : { month: 'short' }),
  }).format(new Date(Date.UTC(t.year, t.month - 1, t.day)));
}

const RUPA = {
  date: { nama: 'tanggal', kosong: 'Pilih tanggal', Ikon: CalendarBlank, bisaKosong: true },
  // A period filter always has a month, so Office offers no × there.
  month: { nama: 'bulan', kosong: 'Pilih bulan', Ikon: CalendarDots, bisaKosong: false },
  time: { nama: 'jam', kosong: '--:--', Ikon: Clock, bisaKosong: true },
} as const;

function IsianWaktu({ jenis, className, ringkas = false, ref, onChange, ...props }: PropsInput & { jenis: JenisWaktu; className?: string; ringkas?: boolean; ref?: Ref<HTMLInputElement> }) {
  const asli = useRef<HTMLInputElement | null>(null);
  const bingkai = useRef<HTMLSpanElement | null>(null);
  const [nilai, setNilai] = useState(() => String(props.value ?? props.defaultValue ?? ''));
  const [buka, setBuka] = useState(false);
  const [lebar, setLebar] = useState(true);
  const [judul, setJudul] = useState<string>();
  const rupa = RUPA[jenis];
  const mati = Boolean(props.disabled || props.readOnly);

  // The native input is the source of truth, whoever changed it.
  useLayoutEffect(() => {
    const kini = asli.current?.value ?? '';
    if (kini !== nilai) setNilai(kini);
  });

  // The button names its value; the field's own label describes it.
  useEffect(() => {
    const input = asli.current;
    setJudul(props['aria-label'] ?? input?.labels?.[0]?.textContent?.trim() ?? undefined);
  }, [props['aria-label']]);

  useEffect(() => {
    const el = bingkai.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const amati = new ResizeObserver(([e]) => {
      if (e && e.contentRect.width > 0) setLebar(e.contentRect.width >= LEBAR_PANJANG);
    });
    amati.observe(el);
    return () => amati.disconnect();
  }, []);

  const tetapkan = (v: string) => {
    const input = asli.current;
    if (!input) return;
    // Through the prototype setter so React sees a real change and calls onChange.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setNilai(input.value);
  };
  const pilih = (v: string) => {
    tetapkan(v);
    setBuka(false);
  };

  const teks = teksNilai(jenis, nilai, lebar && !ringkas);
  const bisaKosong = rupa.bisaKosong && !props.required && !mati && nilai !== '';
  const min = props.min === undefined ? undefined : String(props.min);
  const max = props.max === undefined ? undefined : String(props.max);

  return (
    <span ref={bingkai} data-slot="isian-waktu" className={cn('relative flex w-full min-w-0 font-normal', className)}>
      <InputPrimitive
        {...props}
        ref={(el: HTMLInputElement | null) => {
          asli.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        type={jenis}
        tabIndex={-1}
        className="peer pointer-events-none absolute inset-0 h-full w-full opacity-0"
        onClick={(e) => {
          props.onClick?.(e);
          if (!mati) setBuka(true);
        }}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          setNilai(e.target.value);
          onChange?.(e);
        }}
      />
      <DialogTrigger isOpen={buka} onOpenChange={setBuka}>
        <Button
          isDisabled={mati}
          aria-label={teks || rupa.kosong}
          aria-description={judul}
          data-buka={buka || undefined}
          className="tinggi-isian relative flex w-full min-w-0 items-center gap-2 rounded-field border border-input bg-canvas py-2 pr-9 pl-3 text-left text-base text-ink transition-colors outline-none peer-focus:border-primary peer-aria-invalid:border-destructive data-buka:border-gold data-buka:outline-2 data-buka:-outline-offset-2 data-buka:outline-gold data-disabled:cursor-not-allowed data-disabled:bg-surface data-disabled:text-steel data-focus-visible:border-primary data-focus-visible:outline-2 data-focus-visible:-outline-offset-2 data-focus-visible:outline-ring data-hovered:border-gold md:text-sm lg:py-1.5"
        >
          <rupa.Ikon size={16} aria-hidden className="shrink-0 text-gold-deep" />
          {/* Drawn from an attribute so the wrapping <label> keeps its own text. */}
          <span
            data-teks={teks || rupa.kosong}
            className={cn('min-w-0 flex-1 truncate before:content-[attr(data-teks)]', !teks && 'text-stone', jenis === 'time' && teks && 'font-semibold tabular-nums')}
          />
        </Button>
        <Popover placement="bottom start" offset={6} className="z-50 max-w-[calc(100vw-1rem)] rounded-xl border border-hairline bg-popover text-popover-foreground shadow-xl shadow-ink/10">
          <Dialog aria-label={`Pilih ${rupa.nama}`} className="outline-none">
            {jenis === 'date' && <PilihTanggal nilai={nilai} min={min} max={max} pilih={pilih} />}
            {jenis === 'month' && <PilihBulan nilai={nilai} min={min} max={max} pilih={pilih} />}
            {jenis === 'time' && <PilihJam nilai={nilai} tetapkan={tetapkan} pilih={pilih} />}
          </Dialog>
        </Popover>
      </DialogTrigger>
      {bisaKosong ? (
        <button
          type="button"
          onClick={() => pilih('')}
          aria-label={`Kosongkan ${rupa.nama}`}
          title="Kosongkan"
          className="absolute inset-y-0 right-0 grid w-9 place-items-center rounded-field text-stone hover:text-ink"
        >
          <X size={14} aria-hidden />
        </button>
      ) : (
        <CaretDown size={16} aria-hidden className={cn('pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-stone transition-transform', buka && 'rotate-180')} />
      )}
    </span>
  );
}

const kelasPanah = 'grid size-8 shrink-0 cursor-pointer place-items-center rounded-field text-ink outline-none hover:bg-surface disabled:opacity-40 data-disabled:opacity-40 data-focus-visible:outline-2 data-focus-visible:outline-ring';

function Panah({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={kelasPanah}>
      {children}
    </button>
  );
}

function PilihTanggal({ nilai, min, max, pilih }: { nilai: string; min?: string; max?: string; pilih: (v: string) => void }) {
  const hariIni = today(ZONA);
  const terpilih = keTanggal(nilai);
  const awal = keTanggal(min);
  const akhir = keTanggal(max);
  const [fokus, setFokus] = useState<CalendarDate>(() => {
    const t = terpilih ?? hariIni;
    if (awal && t.compare(awal) < 0) return awal;
    if (akhir && t.compare(akhir) > 0) return akhir;
    return t;
  });
  return (
    <I18nProvider locale="id-ID">
      <Calendar
        aria-label="Kalender"
        autoFocus
        value={terpilih ?? null}
        onChange={(t) => pilih(t.toString())}
        focusedValue={fokus}
        onFocusChange={setFokus}
        minValue={awal}
        maxValue={akhir}
        className="p-2"
      >
        <header className="flex items-center gap-0.5">
          <Panah label="Tahun sebelumnya" onClick={() => setFokus(fokus.subtract({ years: 1 }))}><CaretDoubleLeft size={16} aria-hidden /></Panah>
          <Button slot="previous" aria-label="Bulan sebelumnya" className={kelasPanah}><CaretLeft size={16} aria-hidden /></Button>
          <Heading className="min-w-0 flex-1 truncate text-center font-sans text-sm font-semibold tracking-normal text-ink capitalize" />
          <Button slot="next" aria-label="Bulan berikutnya" className={kelasPanah}><CaretRight size={16} aria-hidden /></Button>
          <Panah label="Tahun berikutnya" onClick={() => setFokus(fokus.add({ years: 1 }))}><CaretDoubleRight size={16} aria-hidden /></Panah>
        </header>
        <CalendarGrid className="mt-2 border-collapse">
          <CalendarGridHeader>{(hari) => <CalendarHeaderCell className="pb-1 text-xs font-semibold text-primary">{hari}</CalendarHeaderCell>}</CalendarGridHeader>
          <CalendarGridBody>
            {(t) => (
              <CalendarCell
                date={t}
                className={({ isSelected, isOutsideMonth, isDisabled, isFocusVisible }) =>
                  cn(
                    'm-0.5 grid size-8 cursor-pointer place-items-center rounded-full text-sm tabular-nums outline-none',
                    isSelected
                      ? 'bg-primary font-bold text-white shadow-md shadow-gold/30'
                      : t.compare(hariIni) === 0
                        ? 'bg-gold-soft font-bold text-gold-deep ring-2 ring-gold ring-inset'
                        : 'text-ink hover:bg-gold-soft/70',
                    isOutsideMonth && 'invisible',
                    isDisabled && 'pointer-events-none opacity-35',
                    isFocusVisible && 'outline-2 outline-offset-1 outline-ring',
                  )
                }
              />
            )}
          </CalendarGridBody>
        </CalendarGrid>
      </Calendar>
    </I18nProvider>
  );
}

function PilihBulan({ nilai, min, max, pilih }: { nilai: string; min?: string; max?: string; pilih: (v: string) => void }) {
  const kini = today(ZONA);
  const bulanIni = `${kini.year}-${dua(kini.month)}`;
  const [tahun, setTahun] = useState(() => uraiBulan(nilai)?.y ?? kini.year);
  const diLuar = (k: string) => (!!min && k < min.slice(0, 7)) || (!!max && k > max.slice(0, 7));
  return (
    <div className="w-64 p-3">
      <div className="mb-2 flex items-center justify-between">
        <Panah label="Tahun sebelumnya" onClick={() => setTahun(tahun - 1)}><CaretLeft size={16} aria-hidden /></Panah>
        <b className="font-display text-sm text-ink tabular-nums" aria-live="polite">{tahun}</b>
        <Panah label="Tahun berikutnya" onClick={() => setTahun(tahun + 1)}><CaretRight size={16} aria-hidden /></Panah>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {BULAN.map((nama, i) => {
          const k = `${tahun}-${dua(i + 1)}`;
          const aktif = nilai.slice(0, 7) === k;
          return (
            <button
              key={nama}
              type="button"
              aria-label={`${nama} ${tahun}`}
              aria-pressed={aktif}
              disabled={diLuar(k)}
              onClick={() => pilih(k)}
              className={cn(
                'rounded-field px-2 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40',
                aktif ? 'bg-primary font-semibold text-white' : k === bulanIni ? 'font-semibold text-gold-deep ring-1 ring-gold ring-inset hover:bg-gold-soft' : 'text-ink hover:bg-gold-soft hover:text-gold-deep',
              )}
            >
              {nama.slice(0, 3)}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex justify-end">
        <button type="button" disabled={diLuar(bulanIni)} onClick={() => pilih(bulanIni)} className="rounded-md px-1 py-1 text-xs font-semibold text-gold-deep hover:underline disabled:opacity-40">
          Bulan ini
        </button>
      </div>
    </div>
  );
}

/** "7:5", "0705", "07.05" become "07:05"; anything unreadable becomes ''. */
function rapikanJam(v: string): string {
  const c = /^(\d{1,2})[:.]?(\d{2})?$/.exec(v.trim());
  if (!c) return '';
  const j = Number(c[1]);
  const m = Number(c[2] ?? 0);
  return j > 23 || m > 59 ? '' : `${dua(j)}:${dua(m)}`;
}

function KolomJam({ judul, daftar, terpilih, pilih }: { judul: string; daftar: number[]; terpilih: number | null; pilih: (n: number) => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  // Bring the chosen entry into view by scrolling only this list.
  useEffect(() => {
    const kotak = ref.current;
    const aktif = kotak?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (kotak && aktif) kotak.scrollTop = aktif.offsetTop - kotak.offsetTop - kotak.clientHeight / 2 + aktif.clientHeight / 2;
  }, []);
  return (
    <div>
      <p className="mb-1 text-center text-[10px] font-bold tracking-wider text-slate uppercase">{judul}</p>
      <div ref={ref} role="group" aria-label={judul} className="flex max-h-48 flex-col gap-0.5 overflow-y-auto overscroll-contain pr-0.5">
        {daftar.map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${judul} ${dua(n)}`}
            aria-pressed={terpilih === n}
            onClick={() => pilih(n)}
            className={cn('shrink-0 rounded-md py-1.5 text-sm tabular-nums', terpilih === n ? 'bg-gold-deep font-bold text-white' : 'text-ink hover:bg-gold-soft/60')}
          >
            {dua(n)}
          </button>
        ))}
      </div>
    </div>
  );
}

function PilihJam({ nilai, tetapkan, pilih }: { nilai: string; tetapkan: (v: string) => void; pilih: (v: string) => void }) {
  const bagian = /^(\d{2}):(\d{2})/.exec(nilai);
  const jam = bagian ? Number(bagian[1]) : null;
  const menit = bagian ? Number(bagian[2]) : null;
  const [ketik, setKetik] = useState(nilai.slice(0, 5));
  const daftarMenit = Array.from({ length: 12 }, (_, i) => i * 5);
  // A saved minute between the steps (07:07) still shows as chosen.
  if (menit !== null && !daftarMenit.includes(menit)) daftarMenit.push(menit);
  daftarMenit.sort((a, b) => a - b);
  const pakai = () => {
    const rapi = rapikanJam(ketik);
    if (rapi) pilih(rapi);
  };
  return (
    <div className="w-52 p-2">
      <div className="mb-2 flex gap-1.5">
        <input
          aria-label="Ketik jam"
          placeholder="HH:MM"
          inputMode="numeric"
          autoFocus
          value={ketik}
          onChange={(e) => setKetik(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            pakai();
          }}
          className="h-8 min-w-0 flex-1 rounded-field border border-input bg-canvas px-2 text-center text-base tabular-nums md:text-sm"
        />
        <button type="button" aria-label="Pakai jam ini" onClick={pakai} className="grid size-8 shrink-0 place-items-center rounded-field bg-primary text-white hover:bg-gold-hover">
          <Check size={16} weight="bold" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <KolomJam judul="Jam" daftar={Array.from({ length: 24 }, (_, i) => i)} terpilih={jam} pilih={(j) => { tetapkan(`${dua(j)}:${dua(menit ?? 0)}`); setKetik(`${dua(j)}:${dua(menit ?? 0)}`); }} />
        <KolomJam judul="Menit" daftar={daftarMenit} terpilih={menit} pilih={(m) => pilih(`${dua(jam ?? 0)}:${dua(m)}`)} />
      </div>
    </div>
  );
}

export { IsianWaktu };
