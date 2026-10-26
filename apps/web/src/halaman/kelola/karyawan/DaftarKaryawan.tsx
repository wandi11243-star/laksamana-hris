import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CaretRight, ClockCountdown, FileText, Plus, ScanSmiley, UserCheck } from '@phosphor-icons/react';
import { pesanError, type Divisi, type FaceRow, type Karyawan, type TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { inisial, tintDivisi } from '../organisasi/warna';
import { KUNCI_KARYAWAN, kelengkapan, sisaHari, teksSisa } from './kontrak';

// Daftar karyawan (mockups 01 and 06): the list reads as HR's to-do list.
// Four quick filters count what needs action today; the table carries the
// contract countdown and data completeness so HR sees why a row matters.
// Clicking a row opens the profile page.

type Cepat = 'lengkapi' | 'kontrak' | 'percobaan' | 'wajah';
type Lingkup = 'aktif' | 'keluar' | 'semua';

const STATUS_KERJA = ['PROBATION', 'KONTRAK', 'TETAP', 'MAGANG'];
const LABEL_STATUS: Record<string, string> = { PROBATION: 'Percobaan', KONTRAK: 'Kontrak', TETAP: 'Tetap', MAGANG: 'Magang' };

/** "1 thn 2 bln", "11 bln", "3 mgg" since the join date. */
function masaKerja(tgl: string | null): string {
  if (!tgl) return '';
  const hari = -(sisaHari(tgl) ?? 0);
  if (hari < 0) return 'Belum mulai';
  if (hari < 30) return `${Math.max(1, Math.floor(hari / 7))} mgg`;
  const bulan = Math.floor(hari / 30.44);
  const t = Math.floor(bulan / 12);
  const b = bulan % 12;
  return t === 0 ? `${b} bln` : b === 0 ? `${t} thn` : `${t} thn ${b} bln`;
}

function tglPendek(tgl: string): string {
  const t = Date.parse(`${tgl}T00:00:00+07:00`);
  if (!Number.isFinite(t)) return tgl;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(t);
}

function PenandaTenggat({ tgl }: { tgl: string | null }) {
  const sisa = sisaHari(tgl);
  if (tgl === null || sisa === null) return <span className="text-steel">Tidak ada</span>;
  const dekat = sisa <= 30;
  return (
    <span className="flex flex-col items-start gap-1">
      <span>{tglPendek(tgl)}</span>
      {dekat && (
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', sisa < 0 ? 'bg-coral-light text-coral-dark' : 'bg-yellow-light text-yellow-dark')}>
          {teksSisa(sisa)}
        </span>
      )}
    </span>
  );
}

function Kelengkapan({ k }: { k: Karyawan }) {
  const { isi, total } = kelengkapan(k);
  return (
    <span className="flex w-24 flex-col gap-1" aria-label={`Kelengkapan data ${isi} dari ${total}`}>
      <span className="text-sm font-semibold text-ink">{isi}/{total}</span>
      <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-hairline-soft">
        <span className={cn('block h-full rounded-full', isi === total ? 'bg-success-accent' : 'bg-brand-yellow')} style={{ width: `${(isi / total) * 100}%` }} />
      </span>
    </span>
  );
}

function ChipDivisi({ nama, id }: { nama: string | null | undefined; id?: number | null }) {
  if (!nama) return <span className="text-sm text-steel">Belum dipetakan</span>;
  return <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium text-ink', tintDivisi(nama, id))}>{nama}</span>;
}

export function DaftarKaryawan() {
  const navigasi = useNavigate();
  const [params, setParams] = useSearchParams();
  const cepat = (params.get('cepat') ?? '') as Cepat | '';
  const [lingkup, setLingkup] = useState<Lingkup>('aktif');
  const [divisiFilter, setDivisiFilter] = useState('');
  const [statusKerja, setStatusKerja] = useState('');
  const [cari, setCari] = useState('');
  const [q, setQ] = useState('');

  // Search hits the server; one request per pause, not per letter.
  useEffect(() => {
    const t = window.setTimeout(() => setQ(cari.trim()), 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const param = new URLSearchParams({ status: lingkup });
  if (divisiFilter !== '') param.set('divisi', divisiFilter);
  if (q !== '') param.set('q', q);
  const daftar = useQueryAman([...KUNCI_KARYAWAN.daftar, lingkup, divisiFilter, q], () =>
    klien.get<Karyawan[]>(`/hris/kelola/karyawan?${param.toString()}`),
  );
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const wajah = useQueryAman(['kelola-wajah'], () => klien.get<FaceRow[]>('/hris/faces'), { enabled: bolehTulis });

  const punyaWajah = useMemo(() => new Set((wajah.data ?? []).map((w) => w.user_id)), [wajah.data]);
  const semua = useMemo(
    () => (daftar.data ?? []).filter((k) => statusKerja === '' || k.status_kerja === statusKerja),
    [daftar.data, statusKerja],
  );
  const aktif = semua.filter((k) => k.tanggal_keluar === null || (sisaHari(k.tanggal_keluar) ?? 0) >= 0);
  const per: Record<Cepat, Karyawan[]> = {
    lengkapi: aktif.filter((k) => kelengkapan(k).kurang.length > 0),
    kontrak: aktif.filter((k) => {
      const s = sisaHari(k.akhir_kontrak);
      return s !== null && s <= 30;
    }),
    percobaan: aktif.filter((k) => {
      const s = sisaHari(k.akhir_percobaan);
      return k.status_kerja === 'PROBATION' && s !== null && s <= 14;
    }),
    wajah: wajah.data ? aktif.filter((k) => !punyaWajah.has(k.user_id)) : [],
  };
  const baris = cepat === '' ? semua : per[cepat];

  const KARTU: { kunci: Cepat; label: string; Ikon: typeof FileText; bantu: string }[] = [
    { kunci: 'lengkapi', label: 'Perlu dilengkapi', Ikon: FileText, bantu: 'Data pribadi atau pemetaan kosong' },
    { kunci: 'kontrak', label: 'Kontrak hampir habis', Ikon: ClockCountdown, bantu: 'Dalam 30 hari atau sudah lewat' },
    { kunci: 'percobaan', label: 'Percobaan selesai', Ikon: UserCheck, bantu: 'Dalam 14 hari atau sudah lewat' },
    { kunci: 'wajah', label: 'Wajah belum terdaftar', Ikon: ScanSmiley, bantu: 'Belum bisa absen' },
  ];

  const gantiCepat = (k: Cepat | '') => {
    const p = new URLSearchParams(params);
    if (k === '' || k === cepat) p.delete('cepat');
    else p.set('cepat', k);
    setParams(p, { replace: true });
  };

  const buka = (k: Karyawan) => navigasi(`/kelola/karyawan/${k.user_id}`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-medium tracking-tight text-ink">Karyawan</h1>
          <p className="mt-1 text-sm text-steel">Kelola data dan tindak lanjut karyawan.</p>
        </div>
        {bolehTulis && (
          <Button asChild>
            <Link to="/kelola/karyawan/baru">
              <Plus size={18} weight="bold" aria-hidden />
              Tambah karyawan
            </Link>
          </Button>
        )}
      </div>

      <div role="group" aria-label="Filter cepat" className="flex gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-4 md:overflow-visible">
        {KARTU.map((c) => {
          const nyala = cepat === c.kunci;
          const n = c.kunci === 'wajah' && !wajah.data ? null : per[c.kunci].length;
          return (
            <button
              key={c.kunci}
              type="button"
              aria-pressed={nyala}
              onClick={() => gantiCepat(c.kunci)}
              className={cn(
                'baris-tekan flex min-w-52 shrink-0 items-center gap-3 rounded-2xl border p-4 text-left md:min-w-0',
                nyala ? 'border-yellow-deep bg-yellow-light' : 'border-hairline bg-canvas hover:bg-surface',
              )}
            >
              <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full', nyala ? 'bg-brand-yellow' : 'bg-surface')}>
                <c.Ikon size={20} weight="duotone" className="text-ink" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{c.label}</span>
                <span className="block text-2xl font-semibold leading-tight text-ink">{daftar.isPending || n === null ? '…' : n}</span>
                <span className="block text-xs text-steel">{c.bantu}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr] md:items-end">
        <Label className="col-span-2 md:col-span-1">
          Cari
          <Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, HP, atau email" />
        </Label>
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
          Status kerja
          <NativeSelect value={statusKerja} onChange={(e) => setStatusKerja(e.target.value)}>
            <option value="">Semua status kerja</option>
            {STATUS_KERJA.map((s) => (
              <option key={s} value={s}>{LABEL_STATUS[s]}</option>
            ))}
          </NativeSelect>
        </Label>
        <Label>
          Tampilkan
          <NativeSelect value={lingkup} onChange={(e) => setLingkup(e.target.value as Lingkup)}>
            <option value="aktif">Aktif</option>
            <option value="keluar">Sudah keluar</option>
            <option value="semua">Semua</option>
          </NativeSelect>
        </Label>
      </div>

      {cepat !== '' && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate">
          {baris.length} karyawan · {KARTU.find((c) => c.kunci === cepat)?.label}
          <Button variant="link" onClick={() => gantiCepat('')} className="min-h-11">Hapus filter cepat</Button>
        </p>
      )}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Daftar karyawan belum dapat dimuat.') : ''}
          cobaLagi={() => void daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : baris.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {cepat !== '' ? 'Tidak ada karyawan yang perlu ditindaklanjuti di sini.' : 'Tidak ada karyawan yang cocok dengan filter.'}
          </p>
        </Card>
      ) : (
        <>
          <ul aria-label="Daftar karyawan" className="flex flex-col gap-2 md:hidden">
            {baris.map((k) => (
              <li key={k.user_id}>
                <Link to={`/kelola/karyawan/${k.user_id}`} className={cn(cardVariants(), 'baris-tekan flex flex-col gap-3')}>
                  <span className="flex items-center gap-3">
                    <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold text-ink', tintDivisi(k.divisi?.nama ?? null, k.divisi?.id))}>
                      {inisial(k.nama)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold text-ink">{k.nama}</span>
                      <span className="block truncate text-sm text-slate">{k.jabatan?.nama ?? 'Jabatan belum dipetakan'}</span>
                    </span>
                    <CaretRight size={18} aria-hidden className="shrink-0 text-steel" />
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <ChipDivisi nama={k.divisi?.nama} id={k.divisi?.id} />
                    {k.status_kerja && (
                      <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-slate">{LABEL_STATUS[k.status_kerja] ?? k.status_kerja}</span>
                    )}
                  </span>
                  <span className="grid grid-cols-2 gap-2 border-t border-hairline-soft pt-2 text-sm text-ink">
                    <span>
                      <span className="block text-xs text-steel">Masa kerja</span>
                      {masaKerja(k.tanggal_gabung) || 'Belum diisi'}
                    </span>
                    <span>
                      <span className="block text-xs text-steel">Akhir kontrak</span>
                      <PenandaTenggat tgl={k.akhir_kontrak} />
                    </span>
                  </span>
                  <span className="flex items-center justify-between border-t border-hairline-soft pt-2 text-sm text-slate">
                    Kelengkapan data
                    <Kelengkapan k={k} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <Table bingkai="hidden md:block">
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Divisi</TableHead>
                <TableHead>Jabatan</TableHead>
                <TableHead>Status kerja</TableHead>
                <TableHead>Masa kerja</TableHead>
                <TableHead>Akhir kontrak</TableHead>
                <TableHead>Kelengkapan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {baris.map((k) => (
                <TableRow key={k.user_id} onClick={() => buka(k)} className="cursor-pointer hover:bg-surface">
                  <TableCell>
                    <Link to={`/kelola/karyawan/${k.user_id}`} className="flex min-h-11 items-center gap-3 font-semibold text-ink">
                      <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-ink', tintDivisi(k.divisi?.nama ?? null, k.divisi?.id))}>
                        {inisial(k.nama)}
                      </span>
                      {k.nama}
                    </Link>
                  </TableCell>
                  <TableCell><ChipDivisi nama={k.divisi?.nama} id={k.divisi?.id} /></TableCell>
                  <TableCell>{k.jabatan?.nama ?? <span className="text-steel">Belum dipetakan</span>}</TableCell>
                  <TableCell>
                    {k.tanggal_keluar ? (
                      <span className="rounded-full bg-coral-light px-2.5 py-1 text-xs font-medium text-coral-dark">Keluar</span>
                    ) : k.status_kerja ? (
                      <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-slate">{LABEL_STATUS[k.status_kerja] ?? k.status_kerja}</span>
                    ) : (
                      <span className="text-steel">Belum diisi</span>
                    )}
                  </TableCell>
                  <TableCell>{masaKerja(k.tanggal_gabung) || <span className="text-steel">Belum diisi</span>}</TableCell>
                  <TableCell><PenandaTenggat tgl={k.akhir_kontrak} /></TableCell>
                  <TableCell><Kelengkapan k={k} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-sm text-steel">Menampilkan {baris.length} karyawan. Pilih nama untuk membuka profil.</p>
        </>
      )}
    </div>
  );
}
