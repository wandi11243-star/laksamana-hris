import { useEffect, useState } from 'react';
import { pesanError, type Divisi, type MetaHalaman, type RekapAbsensi, type BarisRekapAbsensi } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Pilih } from '@/komponen/Pilih';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { Dialog, DialogClose, DialogDescription, DialogHeader, DialogTitle } from '../../komponen/ui/dialog';
import { BingkaiGeser } from '../../komponen/BingkaiGeser';
import { StatusAsync } from '../../komponen/StatusAsync';
import { klien } from '../../lib/api';
import { cn } from '../../lib/utils';
import { eksporXlsx } from '../../lib/ekspor-xlsx';
import { useHalaman } from '../../lib/halaman';
import { Paginasi } from '../../komponen/Paginasi';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { barisHarian, barisRingkasan, DAFTAR_STATUS, jumlahTotal, KODE_STATUS, LABEL_STATUS } from './rekap-absensi';

type MetaRekap = MetaHalaman & { ringkasan?: ReturnType<typeof jumlahTotal> };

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
  const hal = useHalaman();
  const [cariTunda, setCariTunda] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setCariTunda(cari.trim()), 300);
    return () => window.clearTimeout(t);
  }, [cari]);
  const today = useToday();
  const bolehKunci = today.data?.lingkup === 'semua';
  const divisiQ = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'), { enabled: bolehKunci });
  const parameter = (kata = cariTunda) => {
    const q = new URLSearchParams({ bulan, urut: urut.kunci, arah: urut.arah === 1 ? 'asc' : 'desc' });
    if (divisi !== '') q.set('divisi_id', divisi);
    if (kata !== '') q.set('q', kata);
    return q;
  };
  // Filtering, sorting and paging happen on the server, so the cards and the
  // head count describe every matching person, not just the page on screen.
  const rekapQ = useQueryAman(
    ['kelola-rekap-absensi', bulan, divisi, cariTunda, urut.kunci, String(urut.arah), String(hal.halaman), String(hal.per)],
    () => {
      const q = parameter();
      q.set('page', String(hal.halaman));
      q.set('per_page', String(hal.per));
      return klien.halaman<RekapAbsensi, MetaRekap>(`/hris/kelola/rekap?${q}`);
    },
    { tahanData: true },
  );
  const data = rekapQ.data?.data;
  const meta = rekapQ.data?.meta;

  const baris = data?.baris ?? [];
  const jumlahOrang = meta?.total ?? baris.length;
  const total = meta?.ringkasan ?? jumlahTotal(baris);

  const ubahUrut = (kunci: typeof urut.kunci) => {
    setUrut((s) => ({ kunci, arah: s.kunci === kunci ? (s.arah === 1 ? -1 : 1) : 1 }));
    hal.keAwal();
  };

  const ekspor = async () => {
    if (!data || eksporSibuk) return;
    setEksporSibuk(true);
    try {
      // The file covers every matching person, not only this page.
      const penuh = await klien.get<RekapAbsensi>(`/hris/kelola/rekap?${parameter(cari.trim())}`);
      await eksporXlsx(`rekap-absensi-${bulan}.xlsx`, [
        ['Ringkasan', barisRingkasan(penuh.baris)],
        ['Harian', barisHarian(penuh.baris, penuh.tanggal)],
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
      void rekapQ.refetch();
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
          <h1 className="judul-halaman text-ink">Rekap absensi</h1>
          <p className="mt-1 text-base text-steel">Kehadiran harian seluruh tim untuk satu periode.</p>
        </div>
        {data && <span className={`rounded-field border px-3 py-1.5 text-sm font-medium ${data.terkunci ? 'border-hairline bg-surface text-ink' : 'border-hairline-strong bg-canvas text-steel'}`}>
          {data.terkunci ? `Terkunci oleh ${data.dikunci_oleh ?? 'HR'} · ${tanggalLokal(data.dikunci_at)}` : 'Belum dikunci'}
        </span>}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[12rem_16rem_minmax(14rem,1fr)]">
        <Label>Bulan<Input ukuran="filter" type="month" value={bulan} onChange={(e) => { setBulan(e.target.value); hal.keAwal(); }} /></Label>
        {bolehKunci && <Pilih label="Divisi" nilai={divisi} ubah={(v) => { setDivisi(v); hal.keAwal(); }} opsi={[{ kunci: '', label: 'Semua Divisi' }, ...(divisiQ.data ?? []).map((d) => ({ kunci: String(d.id), label: d.nama }))]} />}
        <Label>Cari nama<Input type="search" value={cari} onChange={(e) => { setCari(e.target.value); hal.keAwal(); }} placeholder="Nama, divisi, atau jabatan" /></Label>
      </div>

      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {rekapQ.isPending || rekapQ.isError || !data ? (
        <StatusAsync status={rekapQ.isPending ? 'memuat' : 'gagal'} kosong={false}
          salah={rekapQ.error ? pesanError((rekapQ.error as { code?: string }).code ?? '', 'Rekap absensi belum dapat dimuat.') : ''}
          cobaLagi={() => void rekapQ.refetch()} offline={!navigator.onLine}>{() => null}</StatusAsync>
      ) : jumlahOrang === 0 ? (
        <section role="status" className="rounded-2xl border border-hairline bg-surface p-6 text-sm text-steel">
          {cariTunda === '' ? 'Belum ada data absensi untuk bulan ini.' : 'Tidak ada nama yang cocok. Hapus atau ubah kata pencarian.'}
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
          <p id="rekap-filter-aktif" className="text-sm text-steel">{jumlahOrang} orang · ringkasan dan ekspor sesuai filter aktif</p>
          <div className="flex flex-wrap gap-2">
            <Button variant={kalender ? 'default' : 'outline'} onClick={() => setKalender((v) => !v)} aria-pressed={kalender}>Tampilan kalender</Button>
            <Button variant="outline" onClick={() => void ekspor()} disabled={eksporSibuk} aria-describedby="rekap-filter-aktif">{eksporSibuk ? 'Mengekspor…' : 'Ekspor XLSX'}</Button>
            {bolehKunci && !data.terkunci && <Button onClick={() => setDialogKunci(true)}>Kunci periode</Button>}
          </div>
        </div>

        {kalender ? <BingkaiGeser label="Rekap kalender, geser horizontal" petunjuk="Geser ke samping untuk melihat semua tanggal">
          {(diAwal) => (
          <table className="min-w-max border-collapse text-sm">
            <thead><tr><th className={cn('sticky left-0 z-10 min-w-56 bg-surface p-2 text-left', !diAwal && 'drop-shadow-sm')}>Nama</th>
              {data.tanggal.map((tgl) => <th key={tgl} className="min-w-10 bg-surface px-1 py-2 text-center">{tgl.slice(-2)}</th>)}</tr></thead>
            <tbody>{baris.map((b) => <tr key={b.user_id} className="border-t border-hairline-soft">
              <th scope="row" className={cn('sticky left-0 z-[1] bg-canvas px-3 py-2 text-left', !diAwal && 'drop-shadow-sm')}><span className="font-medium">{b.nama}</span><span className="block text-xs font-normal text-steel">{b.divisi} · {b.jabatan ?? 'Tanpa jabatan'}</span></th>
              {data.tanggal.map((tgl) => <td key={tgl} className="px-1 py-2 text-center"><SelHari baris={b} tanggal={tgl} /></td>)}
            </tr>)}</tbody>
          </table>
          )}
        </BingkaiGeser> : <Table>
          <TableHeader><TableRow>
            <TableHead><button type="button" onClick={() => ubahUrut('nama')} className="font-semibold">Nama ↕</button></TableHead>
            {(['hadir', 'telat', 'tidak_lengkap', 'alfa', 'cuti', 'ph', 'izin', 'belum_dijadwalkan'] as const).map((key) => <TableHead key={key}><button type="button" onClick={() => ubahUrut(key)}>{statistik.find((s) => s[0] === key)?.[1]} ↕</button></TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{baris.map((b) => <RowPerson key={b.user_id} baris={b} tanggal={data.tanggal} terbuka={terbuka === b.user_id} toggle={() => setTerbuka(terbuka === b.user_id ? null : b.user_id)} />)}</TableBody>
        </Table>}

        <Paginasi {...hal} total={jumlahOrang} satuan="orang" sibuk={rekapQ.isFetching} />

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
    <TableRow><TableCell><button type="button" aria-expanded={terbuka} onClick={toggle} className="rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep"><span className="font-medium text-ink">{baris.nama}</span><span className="block text-xs text-steel">{baris.divisi} · {baris.jabatan ?? 'Tanpa jabatan'}</span></button></TableCell>
      <TableCell>{baris.total.hadir}</TableCell><TableCell>{baris.total.telat}<span className="block text-xs text-steel">{baris.total.telat_menit} menit</span></TableCell>
      <TableCell>{baris.total.tidak_lengkap}</TableCell><TableCell className="font-semibold">{baris.total.alfa}</TableCell><TableCell>{baris.total.cuti}</TableCell><TableCell>{baris.total.ph}</TableCell><TableCell>{baris.total.izin}</TableCell><TableCell>{baris.total.belum_dijadwalkan}</TableCell></TableRow>
    {terbuka && <TableRow><TableCell colSpan={9}><BingkaiGeser label="Rincian harian, geser horizontal" petunjuk="Geser untuk melihat semua tanggal" bingkai="rounded-none border-0 bg-transparent"><div className="grid min-w-[64rem] grid-cols-[repeat(31,minmax(2rem,1fr))] gap-1">{tanggal.map((tgl) => <div key={tgl} className="text-center"><span className="mb-1 block text-[12px] text-steel">{tgl.slice(-2)}</span><SelHari baris={baris} tanggal={tgl} /></div>)}</div></BingkaiGeser></TableCell></TableRow>}
  </>;
}
