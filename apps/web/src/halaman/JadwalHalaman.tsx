import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CalendarDots, CaretLeft, CaretRight, Table } from '@phosphor-icons/react';
import { pesanError, type JadwalSayaItem } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/komponen/ui/tabs';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { StatusAsync } from '../komponen/StatusAsync';
import {
  awalMinggu,
  bulanDari,
  formatHari,
  formatTanggal,
  geserBulan,
  geserHari,
  hariBulan,
  labelBulan,
  labelRentang,
  mingguDari,
  offsetMinggu,
  ringkasShift,
  tanggalKini,
} from './jadwal';

// "Jadwal Saya" (ADR-0012 J6): the crew member reads their own roster cells
// for the current week (default) or month. The week list names every block
// of a SPLIT shift; the month grid gives the overview and shows the selected
// day underneath. Empty days say "Belum dijadwalkan" so they never read like
// a day off.

type Tampilan = 'minggu' | 'bulan';

const HARI_KOLOM = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function IsiHari({ item }: { item: JadwalSayaItem | undefined }) {
  if (item == null) {
    return <p className="text-sm text-steel">Belum dijadwalkan</p>;
  }
  if (item.libur) {
    const nama = item.nama.toLowerCase() === 'libur' ? '' : item.nama;
    return (
      <div>
        <p className="text-sm font-medium text-ink">Libur</p>
        {nama !== '' && <p className="text-xs text-steel">{nama}</p>}
      </div>
    );
  }
  const blok = item.blok ?? [];
  return (
    <div>
      <p className="text-sm font-medium text-ink">{item.nama}</p>
      {blok.length >= 2 ? (
        <ul className="mt-1 flex flex-col gap-0.5">
          {blok.map((b, i) => (
            <li key={`${b.mulai}-${b.selesai}-${i}`} className="text-sm text-charcoal">
              Blok {i + 1}: {b.mulai}–{b.selesai}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-charcoal">
          {item.mulai}–{item.selesai}
        </p>
      )}
      {blok.length < 2 && `${item.kode} ${item.nama}`.toUpperCase().includes('SPLIT') && (
        <p className="mt-1 text-xs text-yellow-dark">Jam blok split belum diatur HR. Absen tetap tercatat.</p>
      )}
    </div>
  );
}

function labelSel(tgl: string, item: JadwalSayaItem | undefined): string {
  const dasar = formatTanggal(tgl);
  if (item == null) return `${dasar}: belum dijadwalkan`;
  if (item.libur) return `${dasar}: libur ${item.nama}`;
  return `${dasar}: ${ringkasShift(item)}`;
}

export function Jadwal() {
  const kini = tanggalKini();
  const [tampilan, setTampilan] = useState<Tampilan>('minggu');
  const [acuan, setAcuan] = useState(kini);
  const [pilih, setPilih] = useState('');

  // One period per request: a week or a whole month, both inside the API's
  // 62-day limit.
  const rentang = useMemo(() => {
    if (tampilan === 'minggu') {
      const dari = awalMinggu(acuan);
      return { dari, sampai: geserHari(dari, 6) };
    }
    const bulan = bulanDari(acuan);
    const hari = hariBulan(bulan);
    return { dari: hari[0] ?? `${bulan}-01`, sampai: hari[hari.length - 1] ?? `${bulan}-01` };
  }, [acuan, tampilan]);

  const q = useQueryAman(['jadwal-saya', rentang.dari, rentang.sampai], () =>
    klien.get<JadwalSayaItem[]>(`/hris/me/jadwal?dari=${rentang.dari}&sampai=${rentang.sampai}`),
  );

  const peta = useMemo(() => new Map((q.data ?? []).map((i) => [i.tanggal, i])), [q.data]);
  const hariMinggu = useMemo(() => mingguDari(acuan), [acuan]);
  const hariSemua = useMemo(() => hariBulan(bulanDari(acuan)), [acuan]);
  const hariTampil = tampilan === 'minggu' ? hariMinggu : hariSemua;
  const periodeIni = hariTampil.includes(kini);

  // Selected day: the crew's tap, else today when it is in view, else the
  // first day of the period.
  const terpilih = pilih !== '' && hariTampil.includes(pilih)
    ? pilih
    : periodeIni
      ? kini
      : (hariTampil[0] ?? rentang.dari);

  const geser = (arah: -1 | 1) => {
    setAcuan((a) => (tampilan === 'minggu' ? geserHari(a, arah * 7) : `${geserBulan(bulanDari(a), arah)}-01`));
    setPilih('');
  };
  const keHariIni = () => {
    setAcuan(kini);
    setPilih('');
  };

  const labelPeriode = tampilan === 'minggu'
    ? labelRentang(rentang.dari, rentang.sampai)
    : labelBulan(bulanDari(acuan));

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Jadwal Saya</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat jadwal.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  return (
    <Tabs selectedKey={tampilan} onSelectionChange={(k) => setTampilan(k as Tampilan)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-[22px] font-medium tracking-tight text-ink">Jadwal Saya</h1>
          <p className="mt-0.5 text-sm text-steel">Hari ini {formatHari(kini)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <CalendarDots size={28} weight="duotone" aria-hidden className="shrink-0 text-yellow-dark" />
          <Button variant="outline" size="sm" asChild>
            <Link to="/roster"><Table size={18} aria-hidden />Roster tim</Link>
          </Button>
        </div>
      </div>

      <TabsList aria-label="Tampilan jadwal">
        <TabsTrigger id="minggu">Mingguan</TabsTrigger>
        <TabsTrigger id="bulan">Bulanan</TabsTrigger>
      </TabsList>

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="icon"
          onClick={() => geser(-1)}
          aria-label={tampilan === 'minggu' ? 'Minggu sebelumnya' : 'Bulan sebelumnya'}
        >
          <CaretLeft size={20} aria-hidden />
        </Button>
        <p role="status" className="text-center text-sm font-medium text-ink">
          {labelPeriode}
        </p>
        <Button
          variant="outline"
          size="icon"
          onClick={() => geser(1)}
          aria-label={tampilan === 'minggu' ? 'Minggu berikutnya' : 'Bulan berikutnya'}
        >
          <CaretRight size={20} aria-hidden />
        </Button>
      </div>

      {!periodeIni && (
        <Button variant="outline" onClick={keHariIni} className="self-start">
          <CalendarDots size={18} aria-hidden />
          Kembali ke hari ini
        </Button>
      )}

      {(q.data ?? []).length === 0 && (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Belum ada jadwal untuk periode ini. Hubungi Kepala Divisi bila jadwal Anda belum masuk.
          </p>
        </Card>
      )}

      <TabsContent id="minggu">
        <ul aria-label="Jadwal mingguan" className="flex flex-col divide-y divide-hairline-soft overflow-hidden rounded-2xl border border-hairline-soft bg-canvas">
          {hariMinggu.map((tgl) => {
            const hariIni = tgl === kini;
            return (
              <li
                key={tgl}
                aria-current={hariIni ? 'date' : undefined}
                className={`flex items-start justify-between gap-3 px-4 py-3 ${hariIni ? 'bg-surface-yellow' : ''}`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{formatHari(tgl)}</p>
                  {hariIni && <p className="mt-0.5 text-xs font-medium text-ink">Hari ini</p>}
                </div>
                <div className="min-w-0 text-right">
                  <IsiHari item={peta.get(tgl)} />
                </div>
              </li>
            );
          })}
        </ul>
      </TabsContent>
      <TabsContent id="bulan">
        <Card className="p-3">
          <div role="group" aria-label={`Jadwal ${labelBulan(bulanDari(acuan))}`} className="grid grid-cols-7 gap-1">
            {HARI_KOLOM.map((h) => (
              <span key={h} aria-hidden className="pb-1 text-center text-[11px] font-medium text-steel">
                {h}
              </span>
            ))}
            {Array.from({ length: offsetMinggu(hariSemua[0] ?? rentang.dari) }, (_, i) => (
              <span key={`kosong-${i}`} aria-hidden />
            ))}
            {hariSemua.map((tgl) => {
              const item = peta.get(tgl);
              const hariIni = tgl === kini;
              const dipilih = tgl === terpilih;
              const warna = item != null && !item.libur ? item.warna : '';
              const isi = item == null ? '' : item.libur ? 'Libur' : item.kode;
              return (
                <button
                  key={tgl}
                  type="button"
                  aria-current={hariIni ? 'date' : undefined}
                  aria-pressed={dipilih}
                  aria-label={labelSel(tgl, item)}
                  onClick={() => setPilih(tgl)}
                  style={warna !== '' ? { backgroundColor: `${warna}26`, boxShadow: `inset 0 -3px 0 ${warna}` } : undefined}
                  className={`flex min-h-14 flex-col items-center justify-start rounded-lg px-0.5 py-1 ${
                    item != null && item.libur ? 'bg-surface' : ''
                  } ${dipilih ? 'outline outline-2 outline-offset-[-2px] outline-primary' : ''}`}
                >
                  <span
                    className={
                      hariIni
                        ? 'rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-on-primary'
                        : 'text-sm leading-5 text-ink'
                    }
                  >
                    {Number(tgl.slice(8))}
                  </span>
                  {isi !== '' && (
                    <span className="mt-0.5 max-w-full truncate text-[10px] leading-tight text-charcoal">{isi}</span>
                  )}
                </button>
              );
            })}
          </div>
        </Card>
        <p className="text-xs text-steel">
          Tanggal berlatar hitam menandai hari ini. Warna sel mengikuti shift, sel bertanda Libur adalah hari libur
          terjadwal, dan sel tanpa keterangan berarti belum dijadwalkan.
        </p>
        <section aria-label="Rincian hari terpilih" className={cardVariants()}>
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-ink">{formatTanggal(terpilih)}</p>
            {terpilih === kini && <p className="text-xs font-medium text-ink">Hari ini</p>}
          </div>
          <div className="mt-2">
            <IsiHari item={peta.get(terpilih)} />
          </div>
        </section>
      </TabsContent>
    </Tabs>
  );
}
