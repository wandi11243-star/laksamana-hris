import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { ArrowRight, CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react';
import type { LamaranBaris, RingkasanLamaran } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { NativeSelect } from '@/komponen/ui/native-select';
import { cn } from '@/lib/utils';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { LencanaAnalisa } from './AnalisaCv';
import { LencanaBelumDianalisa } from './SaringCepat';
import { labelStatusRekrutmen, LABEL_AKSI_REKRUTMEN } from './rekrutmen-status';
import { LencanaSla } from './waktu-rekrutmen';

export const TAHAP_PAPAN = ['BARU', 'DISARING', 'INTERVIEW', 'DITAWARI', 'DITERIMA'] as const;
export type TahapPapan = (typeof TAHAP_PAPAN)[number];

/** Each column shows at most one server page; the rest is reached through the table. */
const PER_KOLOM = 30;

interface MetaKolom {
  total: number;
  halaman: number;
  ringkasan: RingkasanLamaran;
}

/**
 * Why a card may not be dropped on a stage; null means it may. The server applies
 * the same rule (forward only, except Disaring back to Baru), this only answers before a request is made.
 */
export function alasanTakBisaPindah(l: Pick<LamaranBaris, 'nama' | 'tahap'>, ke: TahapPapan): string | null {
  const dari = TAHAP_PAPAN.indexOf(l.tahap as TahapPapan);
  if (dari < 0 || l.tahap === 'DITERIMA') return `${l.nama} sudah selesai diproses, jadi tahapnya tidak bisa digeser.`;
  if (l.tahap === 'DISARING' && ke === 'BARU') return null;
  if (TAHAP_PAPAN.indexOf(ke) <= dari)
    return `Tahap hanya bisa maju. ${l.nama} sudah di ${labelStatusRekrutmen(l.tahap)}.`;
  return null;
}

export function inisial(nama: string): string {
  const kata = nama.trim().split(/\s+/).filter(Boolean);
  if (kata.length === 0) return '?';
  const awal = kata[0]?.[0] ?? '';
  const akhir = kata.length > 1 ? (kata[kata.length - 1]?.[0] ?? '') : (kata[0]?.[1] ?? '');
  return `${awal}${akhir}`.toUpperCase();
}

function waktuJadwal(mulai: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Jakarta',
  }).format(mulai);
}

/** Below lg only one column shows, so there is nowhere to drop a card. */
class SensorPapan extends PointerSensor {
  static override activators = PointerSensor.activators.map(({ eventName, handler }) => ({
    eventName,
    handler: ((e, o) => window.matchMedia('(min-width: 1024px)').matches && handler(e, o)) as typeof handler,
  }));
}

interface PropsPapan {
  lowonganId: string;
  batasHari?: Partial<Record<string, number>>;
  sibuk: string | null;
  aksi: (l: LamaranBaris) => void;
  /** A card was dropped on a stage it may move to: the move is saved right away. */
  pindah: (l: LamaranBaris, ke: TahapPapan) => void;
  buka: (e: MouseEvent, id: string) => void;
  pesan: (teks: string) => void;
  /** The stage shown below lg, where the board is one column at a time. */
  tahapAktif: TahapPapan;
  gantiTahap: (t: TahapPapan) => void;
}

export function PapanLamaran({
  lowonganId,
  batasHari,
  sibuk,
  aksi,
  pindah,
  buka,
  pesan,
  tahapAktif,
  gantiTahap,
}: PropsPapan) {
  const sensors = useSensors(useSensor(SensorPapan, { activationConstraint: { distance: 6 } }));
  const [seret, setSeret] = useState<LamaranBaris | null>(null);
  const [jumlah, setJumlah] = useState<Partial<Record<TahapPapan, number>>>({});
  const jalur = useRef<HTMLDivElement>(null);
  const geser = (arah: -1 | 1) => jalur.current?.scrollBy({ left: arah * 336, behavior: 'smooth' });

  /** Dragging an empty part of the board with the mouse pans it; cards keep their own drag. */
  const tarikPapan = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (e.pointerType !== 'mouse' || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
    if ((e.target as HTMLElement).closest('article, a, button')) return;
    // A press on the board's own scrollbar must keep scrolling it.
    if (e.clientY > el.getBoundingClientRect().top + el.clientHeight) return;
    e.preventDefault();
    const x = e.clientX;
    const awal = el.scrollLeft;
    const tarik = (g: globalThis.PointerEvent) => {
      el.scrollLeft = awal - (g.clientX - x);
    };
    const lepas = () => {
      window.removeEventListener('pointermove', tarik);
      window.removeEventListener('pointerup', lepas);
      window.removeEventListener('pointercancel', lepas);
    };
    window.addEventListener('pointermove', tarik);
    window.addEventListener('pointerup', lepas);
    window.addEventListener('pointercancel', lepas);
  };

  const catatJumlah = useCallback((t: TahapPapan, n: number) => {
    setJumlah((lama) => (lama[t] === n ? lama : { ...lama, [t]: n }));
  }, []);

  const mulai = (e: DragStartEvent) => setSeret((e.active.data.current?.lamaran as LamaranBaris) ?? null);
  const selesai = (e: DragEndEvent) => {
    const l = seret;
    setSeret(null);
    const ke = e.over?.id as TahapPapan | undefined;
    if (!l || !ke || ke === l.tahap) return;
    const alasan = alasanTakBisaPindah(l, ke);
    pesan(alasan ?? '');
    if (!alasan) pindah(l, ke);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Below lg one stage at a time; the board needs the width of five columns. */}
      <NativeSelect
        aria-label="Pilih tahap"
        value={tahapAktif}
        onChange={(e) => gantiTahap(e.target.value as TahapPapan)}
        className="lg:hidden"
      >
        {TAHAP_PAPAN.map((t) => (
          <option key={t} value={t}>
            {labelStatusRekrutmen(t)} ({jumlah[t] ?? '—'})
          </option>
        ))}
      </NativeSelect>
      <div className="hidden items-center justify-between gap-3 lg:flex">
        <p className="text-xs text-steel">Tarik kartu untuk pindah tahap. Dari Disaring bisa dikembalikan ke Baru. Geser ke samping: tombol panah, tarik area kosong, atau Shift + scroll.</p>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" aria-label="Geser ke kiri" onClick={() => geser(-1)}>
            <CaretLeft aria-hidden size={16} />
          </Button>
          <Button type="button" size="sm" variant="outline" aria-label="Geser ke kanan" onClick={() => geser(1)}>
            <CaretRight aria-hidden size={16} />
          </Button>
        </div>
      </div>
      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={mulai} onDragEnd={selesai} onDragCancel={() => setSeret(null)}>
        <div ref={jalur} onPointerDown={tarikPapan} className="grid gap-4 lg:flex lg:overflow-x-auto lg:p-0.5 lg:pb-2">
          {TAHAP_PAPAN.map((t) => (
            <KolomPapan
              key={t}
              tahap={t}
              lowonganId={lowonganId}
              batas={batasHari?.[t]}
              tampil={t === tahapAktif}
              seret={seret}
              sibuk={sibuk}
              aksi={aksi}
              buka={buka}
              catatJumlah={catatJumlah}
            />
          ))}
        </div>
        {/* The columns scroll, so a card moved in place would be cut off at the column edge. */}
        <DragOverlay dropAnimation={null}>
          {seret && (
            <div className={cn(KELAS_KARTU, 'cursor-grabbing shadow-lg ring-2 ring-gold-bright')}>
              <IsiKartu l={seret} nama={<p className="truncate text-sm font-semibold text-ink">{seret.nama}</p>} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function KolomPapan({
  tahap,
  lowonganId,
  batas,
  tampil,
  seret,
  sibuk,
  aksi,
  buka,
  catatJumlah,
}: {
  tahap: TahapPapan;
  lowonganId: string;
  batas?: number | undefined;
  tampil: boolean;
  seret: LamaranBaris | null;
  sibuk: string | null;
  aksi: (l: LamaranBaris) => void;
  buka: (e: MouseEvent, id: string) => void;
  catatJumlah: (t: TahapPapan, n: number) => void;
}) {
  const q = useQueryAman(['kelola-lamaran-papan', lowonganId, tahap], () => {
    const p = new URLSearchParams({ tahap, halaman: '1' });
    if (lowonganId) p.set('lowongan', lowonganId);
    return klien.halaman<LamaranBaris[], MetaKolom>(`/hris/lamaran?${p}`);
  });
  const baris = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;
  useEffect(() => {
    if (q.data) catatJumlah(tahap, q.data.meta.total);
  }, [q.data, tahap, catatJumlah]);
  const { setNodeRef, isOver } = useDroppable({ id: tahap });
  const sah = seret !== null && alasanTakBisaPindah(seret, tahap) === null;
  return (
    <section
      ref={setNodeRef}
      aria-label={labelStatusRekrutmen(tahap)}
      className={cn(
        'min-w-0 flex-col overflow-hidden rounded-panel border border-hairline bg-shell transition-shadow lg:w-80 lg:shrink-0',
        tampil ? 'flex' : 'hidden lg:flex',
        sah && 'border-gold-bright ring-1 ring-gold-bright',
        sah && isOver && 'bg-gold-soft',
        seret && !sah && seret.tahap !== tahap && 'opacity-60',
      )}
    >
      <header className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold uppercase tracking-wider text-ink">
            {labelStatusRekrutmen(tahap)}
          </h2>
          {batas != null && <p className="text-xs text-steel">batas {batas} hari</p>}
        </div>
        <span className="grid min-w-7 shrink-0 place-items-center rounded-full bg-canvas border border-hairline px-2.5 py-0.5 text-xs font-bold tabular-nums text-ink">
          {q.isPending ? '—' : total}
        </span>
      </header>
      <div className="flex min-h-0 flex-col gap-2 p-3 lg:min-h-40">
      {q.isError ? (
        <p role="alert" className="px-1 py-3 text-sm text-coral-dark">
          Kolom ini belum bisa dimuat.
        </p>
      ) : q.isPending ? (
        <p role="status" className="px-1 py-3 text-sm text-steel">
          Memuat…
        </p>
      ) : baris.length === 0 ? (
        <p className="rounded-lg border border-dashed border-hairline-strong px-3 py-6 text-center text-xs text-steel">
          Belum ada kandidat
        </p>
      ) : (
        <ul className="flex flex-col gap-3 lg:-mr-2 lg:max-h-[calc(100vh-20rem)] lg:overflow-y-auto lg:p-0.5 lg:pr-2 lg:[scrollbar-width:thin]">
          {baris.map((l) => (
            <li key={l.id}>
              <KartuKandidat l={l} sibuk={sibuk === l.id} aksi={aksi} buka={buka} />
            </li>
          ))}
        </ul>
      )}
      {total > PER_KOLOM && (
        <Link
          to={`/kelola/rekrutmen/lamaran?tampil=tabel&tahap=${tahap}${lowonganId ? `&lowongan=${encodeURIComponent(lowonganId)}` : ''}`}
          className="px-1 pb-1 text-xs font-medium text-gold-deep hover:underline"
        >
          Menampilkan {PER_KOLOM} dari {total}. Lihat semuanya di Tabel.
        </Link>
      )}
      </div>
    </section>
  );
}

const KELAS_KARTU = 'relative flex flex-col gap-2 rounded-2xl bg-canvas p-4 shadow-panel';

function KartuKandidat({
  l,
  sibuk,
  aksi,
  buka,
}: {
  l: LamaranBaris;
  sibuk: boolean;
  aksi: (l: LamaranBaris) => void;
  buka: (e: MouseEvent, id: string) => void;
}) {
  const bisaSeret = l.tahap !== 'DITERIMA' && !sibuk;
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: l.id,
    data: { lamaran: l },
    disabled: !bisaSeret,
  });
  return (
    <article
      ref={setNodeRef}
      {...(bisaSeret ? listeners : {})}
      className={cn(
        KELAS_KARTU,
        'hover:ring-2 hover:ring-gold-soft',
        bisaSeret && 'lg:cursor-grab lg:touch-pan-y lg:select-none',
        isDragging && 'opacity-40',
      )}
    >
      <IsiKartu
        l={l}
        nama={
          <Link
            to={`/kelola/rekrutmen/lamaran/${l.id}`}
            onClick={(e) => buka(e, l.id)}
            draggable={false}
            className="block truncate text-sm font-semibold text-ink after:absolute after:inset-0 after:content-[''] hover:underline"
          >
            {l.nama}
          </Link>
        }
      />
      {l.aksi && (
        <Button
          size="sm"
          variant="outline"
          memproses={sibuk}
          onClick={() => aksi(l)}
          className="relative z-10 w-full"
        >
          {LABEL_AKSI_REKRUTMEN[l.aksi]}
          <ArrowRight aria-hidden size={14} />
        </Button>
      )}
    </article>
  );
}

function IsiKartu({ l, nama }: { l: LamaranBaris; nama: ReactNode }) {
  return (
    <>
      <div className="flex items-start gap-2">
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full bg-gold-soft text-[11px] font-bold text-gold-deep"
        >
          {inisial(l.nama)}
        </span>
        <div className="min-w-0">
          {nama}
          <span className="mt-1 inline-block max-w-full truncate rounded-full bg-lilac-light px-2.5 py-0.5 text-xs font-medium text-ink">
            {l.posisi}
          </span>
        </div>
      </div>
      {l.jadwal_berikut && (
        <p className="flex items-center gap-1.5 text-xs text-ink">
          <CalendarBlank aria-hidden size={14} className="shrink-0 text-steel" />
          <span className="truncate">{waktuJadwal(l.jadwal_berikut.mulai_at)}</span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <LencanaSla sla={l} />
        {l.analisa ? <LencanaAnalisa analisa={l.analisa} /> : <LencanaBelumDianalisa />}
      </div>
    </>
  );
}
