import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus } from '@phosphor-icons/react';
import type { DwAjuan, DwOverview } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Pilih } from '@/komponen/Pilih';
import { cn } from '@/lib/utils';
import { daftarCsv, hariMingguDw, hrdDw, labelDivisiDw, NAMA_HARI_DW, pilihanDivisiDw } from '../../../lib/dw';
import { FormDw } from '../karyawan/FormDw';
import { ChipDivisiDw } from './TabelPenugasan';

// "Orang DW": the pool as a table, and a week matrix (name x day) that shows
// who is already placed and who is free. Read-only except Tambah DW (HRD).

const WARNA_SEL: Record<string, string> = {
  MENUNGGU: 'bg-surface-yellow text-yellow-dark',
  DISETUJUI: 'bg-surface-pricing text-blue-pressed',
};

function tglPendek(tgl: string) {
  const t = Date.parse(`${tgl}T00:00:00+07:00`);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(t) : tgl;
}

export function TabOrangDw({
  data, ajuan, senin, tanggalHariIni, segarkan,
}: {
  data: DwOverview;
  /** Assignments of the shown week (the matrix reads them). */
  ajuan: DwAjuan[];
  senin: string;
  tanggalHariIni: string;
  segarkan: () => void;
}) {
  const navigasi = useNavigate();
  const [tampil, setTampil] = useState<'daftar' | 'lembar'>('daftar');
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('AKTIF');
  const [divisi, setDivisi] = useState('');
  const [tambah, setTambah] = useState(false);
  const hrd = hrdDw(data.peran);
  const lihat = data.peran.lihat === 1;
  const hari = hariMingguDw(senin);

  const baris = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return data.pekerja.filter((p) =>
      (status === '' || p.status === status)
      && (divisi === '' || daftarCsv(p.divisi).includes(divisi))
      && (q === '' || p.nama.toLowerCase().includes(q) || (p.hp ?? '').includes(q)));
  }, [data.pekerja, cari, status, divisi]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm font-medium text-ink">
          Cari
          <Input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau HP" />
        </label>
        <div className="w-36"><Pilih label="Status" nilai={status} ubah={setStatus} opsi={[{ kunci: 'AKTIF', label: 'Aktif' }, { kunci: 'NONAKTIF', label: 'Nonaktif' }, { kunci: '', label: 'Semua' }]} /></div>
        <div className="w-36"><Pilih label="Divisi" nilai={divisi} ubah={setDivisi} opsi={[{ kunci: '', label: 'Semua divisi' }, ...pilihanDivisiDw(data.setting).map((d) => ({ kunci: d, label: labelDivisiDw(d) }))]} /></div>
        <div role="group" aria-label="Tampilan" className="flex gap-1">
          {(['daftar', 'lembar'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tampil === t}
              onClick={() => setTampil(t)}
              className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', tampil === t ? 'border-primary bg-primary text-primary-foreground' : 'border-hairline bg-canvas text-steel')}
            >
              {t === 'daftar' ? 'Daftar' : 'Lembar mingguan'}
            </button>
          ))}
        </div>
        {hrd && <Button variant="outline" onClick={() => setTambah(true)}><Plus size={18} weight="bold" aria-hidden />Tambah DW</Button>}
      </div>

      {baris.length === 0 ? (
        <Card asChild><p role="status" className="text-sm text-steel">Tidak ada DW yang cocok.</p></Card>
      ) : tampil === 'daftar' ? (
        <div className="rounded-2xl border border-hairline bg-canvas">
          <table className="w-full border-collapse text-sm text-ink max-md:block">
            <thead className="text-left max-md:hidden">
              <tr className="border-b border-hairline">
                <th scope="col" className="px-3 py-2 text-xs font-medium text-steel">Nama</th>
                {lihat && <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">HP</th>}
                <th scope="col" className="px-2 py-2 text-xs font-medium text-steel">Divisi</th>
                <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Posisi</th>
                <th scope="col" className="px-2 py-2 text-right text-xs font-medium text-steel">Shift</th>
                <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Terakhir kerja</th>
                <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Status</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {baris.map((p) => (
                <tr key={p.id} onClick={() => navigasi(`/kelola/karyawan/dw/${p.id}`)} className="cursor-pointer border-b border-hairline-soft hover:bg-surface max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:items-center max-md:gap-x-2 max-md:gap-y-1 max-md:px-3 max-md:py-2">
                  <td className="min-w-0 px-3 py-1.5 max-md:col-start-1 max-md:row-start-1 max-md:p-0">
                    <Link to={`/kelola/karyawan/dw/${p.id}`} onClick={(e) => e.stopPropagation()} className="flex min-h-9 items-center gap-2 font-medium text-ink hover:underline"><span className="truncate">{p.nama}</span>{p.status !== 'AKTIF' && <Badge variant="netral" className="md:hidden">Nonaktif</Badge>}</Link>
                  </td>
                  {lihat && <td className="hidden px-3 py-1.5 md:table-cell">{p.hp || <span className="text-steel">–</span>}</td>}
                  <td className="px-2 py-1.5 max-md:col-span-2 max-md:col-start-1 max-md:row-start-2 max-md:p-0"><span className="flex flex-wrap gap-1">{daftarCsv(p.divisi).map((d) => <ChipDivisiDw key={d} divisi={d} />)}</span></td>
                  <td className="hidden px-3 py-1.5 md:table-cell">{daftarCsv(p.posisi).join(', ') || <span className="text-steel">–</span>}</td>
                  <td className="px-2 py-1.5 text-right font-semibold max-md:col-start-2 max-md:row-start-1 max-md:p-0">{p.kerjaBulanIni}<span className="text-xs font-normal text-steel md:hidden"> shift</span></td>
                  <td className="hidden px-3 py-1.5 md:table-cell">{p.terakhirKerja ? tglPendek(p.terakhirKerja) : <span className="text-steel">Belum pernah</span>}</td>
                  <td className="hidden px-3 py-1.5 md:table-cell"><Badge variant={p.status === 'AKTIF' ? 'sukses' : 'netral'}>{p.status === 'AKTIF' ? 'Aktif' : 'Nonaktif'}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-hairline bg-canvas">
          <table aria-label="Lembar mingguan" className="w-full min-w-[40rem] border-collapse text-sm text-ink">
            <thead>
              <tr className="border-b border-hairline">
                <th scope="col" className="sticky left-0 z-10 bg-canvas px-3 py-2 text-left text-xs font-medium text-steel">Nama</th>
                {hari.map((h, i) => (
                  <th key={h} scope="col" className={cn('px-1 py-2 text-center text-xs font-medium text-steel', h === tanggalHariIni && 'bg-yellow-light text-ink')}>
                    {NAMA_HARI_DW[i]} <span className="block text-ink">{Number(h.slice(8))}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {baris.map((p) => (
                <tr key={p.id} className="border-b border-hairline-soft">
                  <th scope="row" className="sticky left-0 z-10 bg-canvas px-3 py-1.5 text-left font-medium">
                    <Link to={`/kelola/karyawan/dw/${p.id}`} className="hover:underline">{p.nama}</Link>
                    <span className="block text-xs font-normal text-steel">{daftarCsv(p.divisi).map(labelDivisiDw).join('/')}</span>
                  </th>
                  {hari.map((h) => {
                    const sel = ajuan.filter((a) => a.dwId === p.id && a.tgl === h && (a.status === 'MENUNGGU' || a.status === 'DISETUJUI'));
                    return (
                      <td key={h} className="px-1 py-1 text-center align-middle">
                        {sel.length === 0 ? (
                          <span className="text-xs text-steel" aria-label="Kosong">·</span>
                        ) : sel.map((a) => (
                          <span
                            key={a.id}
                            title={`${labelDivisiDw(a.divisi)} ${a.posisi}`}
                            className={cn('mb-0.5 block rounded-md px-1 py-0.5 text-[11px] leading-tight', a.hadir === 'ALFA' ? 'bg-coral-light text-coral-dark' : WARNA_SEL[a.status])}
                          >
                            {a.m}–{a.s}
                          </span>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tampil === 'lembar' && (
        <p className="text-xs text-steel">Kuning menunggu HRD, biru disetujui, merah tidak hadir. Sel kosong berarti orangnya masih bebas.</p>
      )}

      <FormDw
        terbuka={tambah}
        tutup={() => setTambah(false)}
        setting={data.setting}
        selesai={(id) => {
          setTambah(false);
          segarkan();
          navigasi(`/kelola/karyawan/dw/${id}`);
        }}
      />
    </div>
  );
}
