import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  pesanError,
  type Divisi,
  type NodeStruktur,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { cn } from '@/lib/utils';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';
import { saringCari, saringDivisi, susunPohon, type PohonNode } from './pohon';

// Org chart (ADR-0012 E8): nested tiered lists built from atasan_user_id,
// collapsible per branch and keyboard operable (native buttons). Desktop
// indents wider; phones use a tighter indent. Automatic superiors (from a
// Kepala Divisi) carry an explicit text tag, never color alone. Heads only
// receive their subtree from the API, and the forest renders it as-is.

// Highlight query hits inside a name with a marked span (existing yellow
// tint); without a query the name renders plain.
function NamaSorot({ nama, cari }: { nama: string; cari: string }) {
  const q = cari.trim().toLowerCase();
  const i = q === '' ? -1 : nama.toLowerCase().indexOf(q);
  if (i < 0) return <>{nama}</>;
  return (
    <>
      {nama.slice(0, i)}
      <mark className="rounded bg-yellow-light px-0.5 text-inherit">{nama.slice(i, i + q.length)}</mark>
      {nama.slice(i + q.length)}
    </>
  );
}

function Simpul({
  node,
  dalam,
  dalamSet,
  cari,
  tutupSet,
  saklar,
}: {
  node: PohonNode;
  dalam: number;
  dalamSet: Set<string>;
  cari: string;
  tutupSet: Set<string>;
  saklar: (id: string) => void;
}) {
  const anak = node.anak.filter((a) => dalamSet.has(a.user_id));
  const terbuka = !tutupSet.has(node.user_id);
  const meta = [node.jabatan ?? '', node.divisi ?? ''].filter((v) => v !== '').join(' · ');
  return (
    <li>
      <div className="flex items-center gap-1.5 py-1">
        {anak.length > 0 ? (
          <Button
            variant="outline"
            size="icon"
            onClick={() => saklar(node.user_id)}
            aria-expanded={terbuka}
            aria-controls={`anak-${node.user_id}`}
            aria-label={terbuka ? `Tutup bawahan ${node.nama}` : `Buka bawahan ${node.nama}`}
            className="text-base"
          >
            <span aria-hidden>{terbuka ? '−' : '+'}</span>
          </Button>
        ) : (
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center text-xs text-steel">·</span>
        )}
        <div className="min-w-0 flex-1">
          <Button asChild variant="link">
            <Link to={`/kelola/karyawan/${node.user_id}`}>
              <NamaSorot nama={node.nama} cari={cari} />
            </Link>
          </Button>
          {meta !== '' && <p className="truncate text-xs text-steel">{meta}</p>}
          {node.atasan_otomatis && (
            <p className="text-xs text-steel">Atasan otomatis (Kepala Divisi)</p>
          )}
        </div>
      </div>
      {anak.length > 0 && terbuka && (
        <ul id={`anak-${node.user_id}`} aria-label={`Bawahan ${node.nama}`} className="ml-5 border-l border-hairline-soft pl-2 md:ml-8 md:pl-4">
          {anak.map((a) => (
            <Simpul
              key={a.user_id}
              node={a}
              dalam={dalam + 1}
              dalamSet={dalamSet}
              cari={cari}
              tutupSet={tutupSet}
              saklar={saklar}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function Struktur() {
  const daftar = useQueryAman(['kelola-struktur'], () => klien.get<NodeStruktur[]>('/hris/kelola/struktur'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const [divisiFilter, setDivisiFilter] = useState('');
  const [cari, setCari] = useState('');
  const [tutupSet, setTutupSet] = useState<Set<string>>(new Set());

  const semua = daftar.data ?? [];
  const dalamSet = useMemo(() => {
    const perDivisi = saringDivisi(semua, divisiFilter);
    const perCari = saringCari(semua, cari);
    const temu = new Set<string>();
    for (const id of perDivisi) if (perCari.has(id)) temu.add(id);
    return temu;
  }, [semua, divisiFilter, cari]);
  const pohon = useMemo(() => susunPohon(semua).filter((a) => dalamSet.has(a.user_id)), [semua, dalamSet]);
  const menyaring = divisiFilter !== '' || cari.trim() !== '';
  const semuaId = useMemo(() => semua.map((n) => n.user_id), [semua]);

  const saklar = (id: string) =>
    setTutupSet((s) => {
      const g = new Set(s);
      if (g.has(id)) g.delete(id);
      else g.add(id);
      return g;
    });

  const memuat = daftar.isPending;
  const gagal = daftar.isError;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Struktur Organisasi</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setTutupSet(new Set())}>
            Buka semua
          </Button>
          <Button variant="outline" onClick={() => setTutupSet(new Set(semuaId))}>
            Tutup semua
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <Label>
          Divisi
          <NativeSelect value={divisiFilter} onChange={(e) => setDivisiFilter(e.target.value)}>
            <option value="">Semua divisi</option>
            {(divisi.data ?? []).map((d) => (
              <option key={d.id} value={String(d.id)}>{d.nama}</option>
            ))}
          </NativeSelect>
        </Label>
        <Label>
          Cari nama
          <Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Ketik nama" />
        </Label>
      </div>

      {memuat || gagal ? (
        <StatusAsync
          status={memuat ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat struktur.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : pohon.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {semua.length === 0 ? 'Belum ada data struktur.' : 'Tidak ada yang cocok dengan filter.'}
          </p>
        </Card>
      ) : (
        <ul aria-label="Bagan organisasi" className={cn(cardVariants(), 'flex flex-col')}>
          {pohon.map((a) => (
            <Simpul
              key={a.user_id}
              node={a}
              dalam={0}
              dalamSet={dalamSet}
              cari={cari}
              tutupSet={menyaring ? new Set() : tutupSet}
              saklar={saklar}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
