import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CaretDown, CaretRight } from '@phosphor-icons/react';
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
import { TabHub } from '../../komponen/TabHub';
import { TAB_ORGANISASI } from '../../komponen/hubKelola';
import { saringCari, saringDivisi, susunPohon, type PohonNode } from './pohon';

// Org chart (ADR-0012 E8): one card per person instead of a bare tiered
// list. Initial avatars stand in for photos (no photo exists in the API,
// so none is invented); the avatar hue is hashed from the division name.
// The whole card links to the employee detail (click-anywhere), the
// collapse toggle stays a separate keyboard-operable button, and
// automatic superiors keep an explicit text tag, never color alone.

// Pastel pairs from DESIGN.md; dark ink text on every one passes AA.
const WARNA_AVATAR = [
  'bg-yellow-light',
  'bg-coral-light',
  'bg-teal-light',
  'bg-rose-light',
  'bg-brand-orange-light',
  'bg-surface-pricing',
];

function avatarKelas(divisi: string | null): string {
  const s = divisi ?? '';
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 997;
  return WARNA_AVATAR[h % WARNA_AVATAR.length] ?? WARNA_AVATAR[0]!;
}

function inisial(nama: string): string {
  const bagian = nama.trim().split(/\s+/);
  const awal = bagian[0]?.[0] ?? '';
  const akhir = bagian.length > 1 ? (bagian[bagian.length - 1]?.[0] ?? '') : '';
  return `${awal}${akhir}`.toUpperCase();
}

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
  dalamSet,
  cari,
  tutupSet,
  saklar,
}: {
  node: PohonNode;
  dalamSet: Set<string>;
  cari: string;
  tutupSet: Set<string>;
  saklar: (id: string) => void;
}) {
  const anak = node.anak.filter((a) => dalamSet.has(a.user_id));
  const terbuka = !tutupSet.has(node.user_id);
  return (
    <li>
      <div className="flex items-center gap-1.5 py-0.5">
        {anak.length > 0 ? (
          <Button
            variant="outline"
            size="icon"
            onClick={() => saklar(node.user_id)}
            aria-expanded={terbuka}
            aria-controls={`anak-${node.user_id}`}
            aria-label={terbuka ? `Tutup bawahan ${node.nama}` : `Buka bawahan ${node.nama}`}
            className="shrink-0"
          >
            {terbuka ? <CaretDown size={16} weight="bold" aria-hidden /> : <CaretRight size={16} weight="bold" aria-hidden />}
          </Button>
        ) : (
          <span aria-hidden className="h-11 w-11 shrink-0" />
        )}
        {/* aria-label keeps the accessible name to the person only, so the
            card can carry job/divisi text without bloating the link name. */}
        <Link
          to={`/kelola/karyawan/${node.user_id}`}
          aria-label={node.nama}
          className="baris-tekan flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-hairline-soft bg-canvas px-3 py-2 text-left hover:bg-surface"
        >
          <span
            aria-hidden
            className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-ink', avatarKelas(node.divisi))}
          >
            {inisial(node.nama)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">
              <NamaSorot nama={node.nama} cari={cari} />
            </span>
            <span className="block truncate text-xs text-steel">{node.jabatan ?? 'Tanpa jabatan'}</span>
          </span>
          {node.divisi != null && node.divisi !== '' && (
            <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-[11px] font-medium text-slate">
              {node.divisi}
            </span>
          )}
        </Link>
      </div>
      {node.atasan_otomatis && (
        <p className="ml-[3.25rem] text-xs text-steel md:ml-[3.75rem]">Atasan otomatis (Kepala Divisi)</p>
      )}
      {anak.length > 0 && terbuka && (
        <ul
          id={`anak-${node.user_id}`}
          aria-label={`Bawahan ${node.nama}`}
          className="ml-5 flex flex-col gap-0.5 border-l border-hairline pl-3 md:ml-7 md:pl-5"
        >
          {anak.map((a) => (
            <Simpul key={a.user_id} node={a} dalamSet={dalamSet} cari={cari} tutupSet={tutupSet} saklar={saklar} />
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
      <TabHub label="Sub-bagian organisasi" tab={TAB_ORGANISASI} />

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 md:max-w-2xl">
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
        <ul aria-label="Bagan organisasi" className={cn(cardVariants(), 'flex flex-col gap-0.5')}>
          {pohon.map((a) => (
            <Simpul
              key={a.user_id}
              node={a}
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
