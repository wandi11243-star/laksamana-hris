import { useMemo, useState } from 'react';
import { pesanError, type Divisi, type RekapAbsensi, type BarisRekapAbsensi } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '../../komponen/ui/dialog';
import { BingkaiGeser } from '../../komponen/BingkaiGeser';
import { StatusAsync } from '../../komponen/StatusAsync';
import { klien } from '../../lib/api';
import { cn } from '../../lib/utils';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { saringTeks } from '../../lib/saring';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { barisHarian, barisRingkasan, DAFTAR_STATUS, jumlahTotal, KODE_STATUS, LABEL_STATUS } from './rekap-absensi';

function bulanAwal(): string {
  const kini = new Date();
  return `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}`;
}

function tanggalLokal(ms: number | null): string {
  if (ms === null) return '';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(ms));
}

const statistik = [
  ['hadir', 'Hadir'], ['telat', 'Telat'], ['tidak_lengkap', 'Tidak lengkap'], ['alfa', 'ALFA'],
  ['cuti', 'Cuti'], ['ph', 'PH'], ['izin', 'Izin'], ['belum_dijadwalkan', 'Belum dijadwalkan'],
] as const;

export function Rekap() {
  const [bulan, setBulan] = useState(bulanAwal());
  const [divisi, setDivisi] = useState('');
  const [cari, setCari] = useState('');
  const [kalender, setKalender] = useState(false);
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const [dialogKunci, setDialogKunci] = useState(false);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [urut, setUrut] = useState<{ kunci: keyof BarisRekapAbsensi['total'] | 'nama'; arah: 1 | -1 }>({ kunci: 'nama', arah: 1 });
  const today = useToday();
  const bolehKunci = today.data?.lingkup === 'semua';
  const divisiQ = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'), { enabled: bolehKunci });
  const rekap = useQueryAman(['kelola-rekap-absensi', bulan, divisi], () => {
    const q = new URLSearchParams({ bulan });
    if (divisi !== '') q.set('divisi_id', divisi);
    return klien.get<RekapAbsensi>(`/hris/kelola/rekap?${q}`);
  });

  const baris = useMemo(() => {
    return saringTeks(rekap.data?.baris ?? [], cari, (b) => `${b.nama} ${b.divisi} ${b.jabatan ?? ''}`);
  }, [rekap.data, cari]);
  const total = useMemo(() => jumlahTotal(baris), [baris]);
  const terurut = useMemo(() => [...baris].sort((a, b) => {
    const aNilai = urut.kunci === 'nama' ? a.nama : a.total[urut.kunci];
    const bNilai = urut.kunci === 'nama' ? b.nama : b.total[urut.kunci];
    return (typeof aNilai === 'string' ? aNilai.localeCompare(String(bNilai), 'id') : aNilai - Number(bNilai)) * urut.arah;
  }), [baris, urut]);

  const ubahUrut = (kunci: typeof urut.kunci) => setUrut((s) => ({ kunci, arah: s.kunci === kunci ? (s.arah === 1 ? -1 : 1) : 1 }));

  const ekspor = async () => {
    if (!rekap.data || eksporSibuk) return;
    setEksporSibuk(true);
    try {
      await eksporXlsx(`rekap-absensi-${bulan}.xlsx`, [
        ['Ringkasan', barisRingkasan(baris)],
        ['Harian', barisHarian(baris, rekap.data.tanggal)],
        ['Keterangan', DAFTAR_STATUS.map((status) => ({ kode: KODE_STATUS[status], status: LABEL_STATUS[status] }))],
      ]);
    } finally {
      setEksporSibuk(false);
    }
  };

  const kunci = async () => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/kelola/periode/${bulan}/kunci`, {});
      setDialogKunci(false);
      void rekap.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? pesanError((e as { code?: string }).code ?? '', e.message) : 'Gagal mengunci periode.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-medium tracking-tight text-ink">Rekap absensi</h1>
          <p className="mt-1 text-sm text-steel">Kehadiran harian seluruh tim untuk satu periode.</p>
        </div>
        {rekap.data && <span className={`rounded-full border px-3 py-1.5 text-sm font-medium ${rekap.data.terkunci ? 'border-hairline bg-surface text-ink' : 'border-hairline-strong bg-canvas text-steel'}`}>
          {rekap.data.terkunci ? `Terkunci oleh ${rekap.data.dikunci_oleh ?? 'HR'} · ${tanggalLokal(rekap.data.dikunci_at)}` : 'Belum dikunci'}
        </span>}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[12rem_16rem_minmax(14rem,1fr)]">
        <Label>Bulan<Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} /></Label>
        {bolehKunci && <Label>Divisi
          <NativeSelect value={divisi} onChange={(e) => setDivisi(e.target.value)} aria-label="Filter Divisi">
            <option value="">Semua Divisi</option>
            {(divisiQ.data ?? []).map((d) => <option key={d.id} value={String(d.id)}>{d.nama}</option>)}
          </NativeSelect>
        </Label>}
        <Label>Cari nama<Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Nama, divisi, atau jabatan" /></Label>
      </div>

      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {rekap.isPending || rekap.isError ? (
        <StatusAsync status={rekap.isPending ? 'memuat' : 'gagal'} kosong={false}
          salah={rekap.error ? pesanError((rekap.error as { code?: string }).code ?? '', 'Rekap absensi belum dapat dimuat.') : ''}
          cobaLagi={() => void rekap.refetch()} offline={!navigator.onLine}>{() => null}</StatusAsync>
      ) : baris.length === 0 ? (
        <section role="status" className="rounded-2xl border border-hairline bg-surface p-6 text-sm text-steel">
          {rekap.data.baris.length === 0 ? 'Belum ada data absensi untuk bulan ini.' : 'Tidak ada nama yang cocok. Hapus atau ubah kata pencarian.'}
        </section>
      ) : <>
        <section aria-label="Ringkasan absensi" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {statistik.map(([key, label]) => <article key={key} className={`rounded-xl border p-4 ${key === 'alfa' || key === 'belum_dijadwalkan' ? 'border-coral-dark/30 bg-brand-red' : 'border-hairline bg-canvas'}`}>
            <p className="text-xs font-medium text-steel">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-ink">{total[key]}</p>
            {key === 'telat' && <p className="text-xs text-steel">{total.telat_menit} menit total</p>}
          </article>)}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="rekap-filter-aktif" className="text-sm text-steel">{baris.length} orang · ringkasan dan ekspor sesuai filter aktif</p>
          <div className="flex flex-wrap gap-2">
            <Button variant={kalender ? 'default' : 'outline'} onClick={() => setKalender((v) => !v)} aria-pressed={kalender}>Tampilan kalender</Button>
            <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk} aria-describedby="rekap-filter-aktif">{eksporSibuk ? 'Mengekspor…' : 'Ekspor XLSX'}</Button>
            {bolehKunci && !rekap.data.terkunci && <Button onClick={() => setDialogKunci(true)}>Kunci periode</Button>}
          </div>
        </div>

        {kalender ? <BingkaiGeser label="Rekap kalender, geser horizontal" petunjuk="Geser ke samping untuk melihat semua tanggal">
          {(diAwal) => (
          <table className="min-w-max border-collapse text-sm">
            <thead><tr><th className={cn('sticky left-0 z-10 min-w-56 bg-surface p-2 text-left', !diAwal && 'drop-shadow-sm')}>Nama</th>
              {rekap.data.tanggal.map((tgl) => <th key={tgl} className="min-w-10 bg-surface px-1 py-2 text-center">{tgl.slice(-2)}</th>)}</tr></thead>
            <tbody>{terurut.map((b) => <tr key={b.user_id} className="border-t border-hairline-soft">
              <th scope="row" className={cn('sticky left-0 z-[1] bg-canvas px-3 py-2 text-left', !diAwal && 'drop-shadow-sm')}><span className="font-medium">{b.nama}</span><span className="block text-xs font-normal text-steel">{b.divisi} · {b.jabatan ?? 'Tanpa jabatan'}</span></th>
              {rekap.data.tanggal.map((tgl) => <td key={tgl} className="px-1 py-2 text-center"><SelHari baris={b} tanggal={tgl} /></td>)}
            </tr>)}</tbody>
          </table>
          )}
        </BingkaiGeser> : <Table>
          <TableHeader><TableRow>
            <TableHead><button type="button" onClick={() => ubahUrut('nama')} className="font-semibold">Nama ↕</button></TableHead>
            {(['hadir', 'telat', 'tidak_lengkap', 'alfa', 'cuti', 'ph', 'izin', 'belum_dijadwalkan'] as const).map((key) => <TableHead key={key}><button type="button" onClick={() => ubahUrut(key)}>{statistik.find((s) => s[0] === key)?.[1]} ↕</button></TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{terurut.map((b) => <RowPerson key={b.user_id} baris={b} tanggal={rekap.data.tanggal} terbuka={terbuka === b.user_id} toggle={() => setTerbuka(terbuka === b.user_id ? null : b.user_id)} />)}</TableBody>
        </Table>}

        <div aria-label="Keterangan kode absensi" className="flex flex-wrap gap-x-4 gap-y-2 rounded-xl border border-hairline bg-surface p-3 text-xs">
          {DAFTAR_STATUS.map((s) => <span key={s}><strong className="mr-1 text-ink">{KODE_STATUS[s]}</strong>{LABEL_STATUS[s]}</span>)}
        </div>
      </>}

      {/* 36rem = ringkas token; raw Dialog stays because LembarBawah pusat
          would add a phone sheet and an X close path. */}
      <Dialog isOpen={dialogKunci} onOpenChange={setDialogKunci} isDismissable={!sibuk} isKeyboardDismissDisabled={sibuk} tombolTutup={false} className="flex w-[min(36rem,calc(100vw-3rem))] flex-col gap-4">
        <DialogHeader className="pr-0"><DialogTitle>Kunci periode {bulan}</DialogTitle>
          <DialogDescription>Mengunci periode akan membekukan Rekap absensi dan Uang makan bulan ini. Setelah dikunci, koreksi absen, roster, ubah shift, keputusan antrean absen, serta persetujuan cuti, PH, dan izin untuk tanggal di bulan ini akan ditolak.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2"><Button onClick={() => void kunci()} disabled={sibuk} className="flex-1">{sibuk ? 'Mengunci…' : 'Ya, kunci periode'}</Button><DialogClose disabled={sibuk}>Batal</DialogClose></div>
      </Dialog>
    </div>
  );
}

function SelHari({ baris, tanggal }: { baris: BarisRekapAbsensi; tanggal: string }) {
  const h = baris.hari[tanggal];
  const status = h?.status ?? 'AKAN_DATANG';
  const rincian = [LABEL_STATUS[status], h?.shift, h?.masuk && h?.pulang ? `${h.masuk}–${h.pulang}` : h?.masuk ?? h?.pulang, h?.telat_menit ? `${h.telat_menit} menit telat` : null].filter(Boolean).join(' · ');
  // Tint by what HR must act on; the code letter and label carry the meaning.
  const warna: Record<string, string> = {
    ALFA: 'bg-brand-red text-ink',
    BELUM_DIJADWALKAN: 'bg-brand-red text-ink',
    LUAR_MASA: 'bg-surface text-steel',
    TELAT: 'bg-brand-orange-light text-ink',
    TIDAK_LENGKAP: 'bg-yellow-light text-ink',
    HADIR: 'bg-teal-light text-ink',
    CUTI: 'bg-surface-pricing text-ink',
    PH: 'bg-surface-pricing text-ink',
    IZIN: 'bg-surface-pricing text-ink',
  };
  return <span title={rincian} aria-label={`${tanggal}: ${rincian}`} className={`inline-flex min-h-7 min-w-7 items-center justify-center rounded-md px-1 text-xs font-semibold ${warna[status] ?? 'bg-surface text-steel'}`}>{KODE_STATUS[status]}</span>;
}

function RowPerson({ baris, tanggal, terbuka, toggle }: { baris: BarisRekapAbsensi; tanggal: string[]; terbuka: boolean; toggle: () => void }) {
  return <>
    <TableRow><TableCell><button type="button" aria-expanded={terbuka} onClick={toggle} className="rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"><span className="font-medium text-ink">{baris.nama}</span><span className="block text-xs text-steel">{baris.divisi} · {baris.jabatan ?? 'Tanpa jabatan'}</span></button></TableCell>
      <TableCell>{baris.total.hadir}</TableCell><TableCell>{baris.total.telat}<span className="block text-xs text-steel">{baris.total.telat_menit} menit</span></TableCell>
      <TableCell>{baris.total.tidak_lengkap}</TableCell><TableCell className="font-semibold">{baris.total.alfa}</TableCell><TableCell>{baris.total.cuti}</TableCell><TableCell>{baris.total.ph}</TableCell><TableCell>{baris.total.izin}</TableCell><TableCell>{baris.total.belum_dijadwalkan}</TableCell></TableRow>
    {terbuka && <TableRow><TableCell colSpan={9}><BingkaiGeser label="Rincian harian, geser horizontal" petunjuk="Geser untuk melihat semua tanggal" bingkai="rounded-none border-0 bg-transparent"><div className="grid min-w-[64rem] grid-cols-[repeat(31,minmax(2rem,1fr))] gap-1">{tanggal.map((tgl) => <div key={tgl} className="text-center"><span className="mb-1 block text-[10px] text-steel">{tgl.slice(-2)}</span><SelHari baris={baris} tanggal={tgl} /></div>)}</div></BingkaiGeser></TableCell></TableRow>}
  </>;
}
