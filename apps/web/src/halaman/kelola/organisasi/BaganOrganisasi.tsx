import { useEffect, useMemo, useState } from 'react';
import {
  BaseEdge,
  getSmoothStepPath,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowsOutSimple, CaretDown, CaretRight, Lightning, Minus, Plus } from '@phosphor-icons/react';
import type { NodeStruktur } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cn } from '@/lib/utils';
import type { PohonNode } from '../pohon';
import { alasanTolak, cabangAwalTerlipat, ID_AKAR_VIRTUAL, simpulSemu, tataLetak } from './bagan';
import { inisial, tintDivisi } from './warna';

// The org-chart canvas (mockups 01–03): pan and zoom like a whiteboard,
// but card positions always come from the superior data (dagre). Dragging
// a card onto another proposes a new superior; the page confirms it. A
// dropped card snaps back, because only a saved change moves anyone.

type Target = { id: string; alasan: string | null } | null;

type DataKartu = {
  orang: PohonNode;
  jumlahBawahan: number;
  terlipat: boolean;
  terpilih: boolean;
  redup: boolean;
  disorot: boolean;
  target: 'sah' | 'tolak' | null;
  alasan: string | null;
  bolehSeret: boolean;
  pilih: (id: string) => void;
  lipat: (id: string) => void;
};

type NodeKartu = Node<DataKartu, 'orang'>;

function KartuOrang({ data }: NodeProps<NodeKartu>) {
  const o = data.orang;
  const virtual = o.user_id === ID_AKAR_VIRTUAL;
  const semu = simpulSemu(o.user_id);
  return (
    <div
      className={cn(
        'relative w-[232px] rounded-2xl border bg-canvas transition-opacity',
        virtual && 'border-hairline-strong bg-surface shadow-sm',
        data.terpilih ? 'border-yellow-deep bg-surface-yellow ring-2 ring-gold' : 'border-hairline',
        data.disorot && !data.terpilih && 'border-yellow-deep',
        data.target === 'sah' && 'border-moss-dark ring-2 ring-teal-light',
        data.target === 'tolak' && 'border-coral-dark',
        data.redup && 'opacity-40',
      )}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="!opacity-0" />
      <button
        type="button"
        onClick={() => { if (!semu) data.pilih(o.user_id); }}
        aria-label={`${o.nama}, ${o.jabatan ?? 'tanpa jabatan'}${o.divisi ? `, ${o.divisi}` : ''}`}
        aria-pressed={data.terpilih}
        className={cn('flex w-full items-center gap-3 rounded-2xl p-3 text-left', semu ? 'cursor-default' : data.bolehSeret ? 'cursor-grab' : 'cursor-pointer')}
      >
        <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-ink', virtual ? 'bg-surface-soft' : tintDivisi(o.divisi, o.divisi_id))}>
          {virtual ? 'L' : inisial(o.nama)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{o.nama}</span>
          <span className="block truncate text-xs text-slate">{o.jabatan ?? 'Tanpa jabatan'}</span>
          {virtual ? <span className="block truncate text-xs text-slate">{data.jumlahBawahan} orang</span> : o.divisi && (
            <span className={cn('mt-1 inline-block rounded-md px-2 py-0.5 text-[12.5px] font-medium text-ink', tintDivisi(o.divisi, o.divisi_id))}>
              {o.divisi}
            </span>
          )}
        </span>
      </button>
      {o.atasan_otomatis && (
        <p className="-mt-1 flex items-center gap-1 px-3 pb-2 text-[12.5px] text-slate">
          <Lightning size={12} weight="fill" aria-hidden />
          Atasan otomatis
        </p>
      )}
      {data.jumlahBawahan > 0 && !virtual && (
        <button
          type="button"
          onClick={() => data.lipat(o.user_id)}
          aria-expanded={!data.terlipat}
          className="nodrag flex min-h-9 w-full items-center justify-center gap-1 border-t border-hairline-soft text-xs font-medium text-slate"
        >
          {data.terlipat ? <CaretRight size={12} aria-hidden /> : <CaretDown size={12} aria-hidden />}
          {data.jumlahBawahan} bawahan
        </button>
      )}
      {data.target !== null && (
        <p
          role="status"
          className={cn(
            'absolute -top-8 left-0 right-0 mx-auto w-max max-w-[260px] rounded-md px-3 py-1 text-center text-xs font-medium',
            data.target === 'sah' ? 'bg-teal-light text-moss-dark' : 'bg-coral-light text-coral-dark',
          )}
        >
          {data.target === 'sah' ? 'Lepas untuk memilih atasan' : data.alasan}
        </p>
      )}
      <Handle type="source" position={Position.Bottom} isConnectable={false} className="!opacity-0" />
    </div>
  );
}

const JENIS_NODE = { orang: KartuOrang };

/**
 * Every line turns at the same height above its target row, so siblings share
 * one bus even when their superiors' cards differ in height.
 */
function GarisAtasan({ sourceX, sourceY, targetX, targetY, style }: EdgeProps) {
  const [path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, centerY: targetY - 24, offset: 0 });
  return <BaseEdge path={path} style={style} />;
}

const JENIS_GARIS = { atasan: GarisAtasan };

function KontrolZoom() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  return (
    <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1 rounded-full border border-hairline bg-canvas p-1">
      <Button variant="ghost" size="icon" onClick={() => void zoomOut()} aria-label="Perkecil">
        <Minus size={16} aria-hidden />
      </Button>
      <span className="w-12 text-center text-xs font-medium text-ink" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <Button variant="ghost" size="icon" onClick={() => void zoomIn()} aria-label="Perbesar">
        <Plus size={16} aria-hidden />
      </Button>
      <Button variant="ghost" size="sm" onClick={() => void fitView({ padding: 0.15, duration: 300 })}>
        <ArrowsOutSimple size={16} aria-hidden />
        Pas di layar
      </Button>
    </div>
  );
}

interface PropsBagan {
  semua: NodeStruktur[];
  terpilih: string | null;
  /** People to highlight (Divisi or Jabatan focus); others are dimmed. */
  sorot: Set<string> | null;
  fokusDivisi?: boolean;
  bolehUbah: boolean;
  pilih: (userId: string) => void;
  /** A valid drop: ask the page to confirm the new superior. */
  usulAtasan: (userId: string, atasanId: string) => void;
}

function Kanvas({ semua, terpilih, sorot, fokusDivisi = false, bolehUbah, pilih, usulAtasan }: PropsBagan) {
  const { fitView, getIntersectingNodes } = useReactFlow();
  const [tutup, setTutup] = useState<Set<string>>(() => cabangAwalTerlipat(semua));
  const [geser, setGeser] = useState<{ id: string; x: number; y: number } | null>(null);
  const [target, setTarget] = useState<Target>(null);
  const { simpul, garis } = useMemo(() => tataLetak(semua, tutup), [semua, tutup]);

  useEffect(() => {
    if (terpilih === null && sorot === null) return;
    const targetIds = terpilih ? [terpilih] : [...(sorot ?? [])];
    const atasan = new Map(semua.map((n) => [n.user_id, n.atasan_user_id]));
    setTutup((sebelumnya) => {
      const berikut = new Set(sebelumnya);
      for (const id of targetIds) {
        let jalan = atasan.get(id);
        while (jalan) { berikut.delete(jalan); jalan = atasan.get(jalan); }
      }
      return berikut;
    });
  }, [terpilih, sorot, semua]);

  const lipat = (id: string) =>
    setTutup((t) => {
      const g = new Set(t);
      if (g.has(id)) g.delete(id);
      else g.add(id);
      return g;
    });

  const nodes: NodeKartu[] = simpul.map((s) => ({
    id: s.id,
    type: 'orang',
    position: geser?.id === s.id ? { x: geser.x, y: geser.y } : { x: s.x, y: s.y },
    draggable: bolehUbah && !simpulSemu(s.id),
    zIndex: geser?.id === s.id ? 10 : 0,
    data: {
      orang: s.orang,
      jumlahBawahan: s.jumlahBawahan,
      terlipat: tutup.has(s.id),
      terpilih: terpilih === s.id,
      redup: sorot !== null && !sorot.has(s.id) && !simpulSemu(s.id),
      disorot: sorot !== null && sorot.has(s.id),
      target: target?.id === s.id ? (target.alasan === null ? 'sah' : 'tolak') : null,
      alasan: target?.id === s.id ? target.alasan : null,
      bolehSeret: bolehUbah && !simpulSemu(s.id),
      pilih,
      lipat,
    },
  }));
  const edges: Edge[] = garis.map((g) => ({
    id: g.id,
    source: g.dari,
    target: g.ke,
    type: 'atasan',
    style: { stroke: 'var(--color-hairline-strong)', strokeWidth: 1.5 },
  }));

  // A Divisi or Jabatan focus zooms onto its people.
  useEffect(() => {
    if (sorot === null || sorot.size === 0) return;
    void fitView({ nodes: (fokusDivisi ? simpul.map((s) => s.id) : [...sorot]).map((id) => ({ id })), padding: 0.3, duration: 300 });
  }, [sorot, fokusDivisi, simpul, fitView]);

  const onNodesChange = (changes: NodeChange<NodeKartu>[]) => {
    for (const c of changes) {
      if (c.type === 'position' && c.position) setGeser({ id: c.id, x: c.position.x, y: c.position.y });
    }
  };

  return (
    <ReactFlow<NodeKartu>
      nodes={nodes}
      edges={edges}
      nodeTypes={JENIS_NODE}
      edgeTypes={JENIS_GARIS}
      onNodesChange={onNodesChange}
      onNodeDrag={(_, node) => {
        const kena = getIntersectingNodes(node).find((n) => n.id !== node.id);
        setTarget(kena ? { id: kena.id, alasan: alasanTolak(semua, node.id, kena.id) } : null);
      }}
      onNodeDragStop={(_, node) => {
        if (target !== null && target.alasan === null) usulAtasan(node.id, target.id);
        setGeser(null);
        setTarget(null);
      }}
      nodeDragThreshold={6}
      nodesConnectable={false}
      elementsSelectable={false}
      fitView
      fitViewOptions={{ padding: 0.15 }}
      minZoom={0.2}
      maxZoom={1.5}
      proOptions={{ hideAttribution: true }}
      aria-label="Bagan struktur organisasi"
    >
      <KontrolZoom />
    </ReactFlow>
  );
}

export function BaganOrganisasi(props: PropsBagan) {
  return (
    <div className="relative h-[calc(100dvh-7rem)] min-h-[32rem] w-full overflow-hidden rounded-2xl border border-hairline bg-surface">
      <ReactFlowProvider>
        <Kanvas {...props} />
      </ReactFlowProvider>
      {props.bolehUbah && (
        <p className="pointer-events-none absolute left-3 top-3 z-10 rounded-md border border-hairline bg-canvas/90 px-3 py-1 text-xs text-slate">
          Seret orang ke atasan baru
        </p>
      )}
    </div>
  );
}
