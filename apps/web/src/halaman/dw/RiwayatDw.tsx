import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { pesanError, type DwKoreksiSaya, type DwRiwayatBaris } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { LencanaHadirSaya, RincianAbsenDw } from '../../komponen/KehadiranDw';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { labelDivisiDw } from '../../lib/dw';
import { STATUS_DADAKAN, VARIAN_DADAKAN } from '../../lib/dw-dadakan';
import {
  JUDUL_JENIS, KUNCI_DW_SAYA, STATUS_KOREKSI, VARIAN_KOREKSI, batalKoreksi, geserBulan, jamPendek, jenisKoreksiBaris, labelBulan,
  pesanKoreksi, useKoreksiSaya, useRiwayatSaya,
} from '../../lib/dw-riwayat';
import { hariIniWib, labelTanggalPanjang } from '../../lib/tanggal-wib';
import { FormKoreksiDw } from './FormKoreksiDw';

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const namaHari = (tgl: string) => HARI[new Date(`${tgl}T00:00:00Z`).getUTCDay()] ?? '';

// A coloured rail on each day, matching its outcome badge.
const REL: Record<string, string> = {
  ALFA: 'border-l-coral-dark',
  TELAT: 'border-l-gold-bright',
  '': 'border-l-hairline',
};
const relHadir = (hadir: string | undefined) => REL[hadir ?? ''] ?? 'border-l-moss-dark';

// "Riwayat absen" of a Pekerja Harian: one month of shifts with the outcome
// of each, a summary, and the way to ask HRD to fix a wrong record.
export function RiwayatDw() {
  const qc = useQueryClient();
  const bulanIni = hariIniWib().slice(0, 7);
  const [bulan, setBulan] = useState(bulanIni);
  const q = useRiwayatSaya(bulan);
  const koreksi = useKoreksiSaya();
  const daring = useDaring();
  const [form, setForm] = useState<DwRiwayatBaris | null>(null);
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState('');

  const segarkan = () => qc.invalidateQueries({ queryKey: KUNCI_DW_SAYA });
  const batal = async (k: DwKoreksiSaya) => {
    setSibuk(k.id);
    setSalah('');
    setPesan('');
    try {
      await batalKoreksi(k.id);
      setPesan('Koreksi dibatalkan.');
      await segarkan();
    } catch (e) {
      setSalah(pesanKoreksi(e, 'Koreksi belum bisa dibatalkan.'));
    } finally {
      setSibuk('');
    }
  };

  const rows = q.data?.rows ?? [];
  const r = q.data?.ringkasan;
  const chip = r
    ? [
      { k: 'Hadir', n: r.hadir, kelas: 'bg-teal-light text-moss-dark', titik: 'bg-moss-dark' },
      { k: 'Telat', n: r.telat, kelas: 'bg-yellow-light text-yellow-dark', titik: 'bg-gold-bright' },
      { k: 'Tidak hadir', n: r.alfa, kelas: 'bg-coral-light text-coral-dark', titik: 'bg-coral-dark' },
      { k: 'Lupa pulang', n: r.lupa_pulang, kelas: 'bg-lilac-light text-blue-pressed', titik: 'bg-blue-pressed' },
      { k: 'Dadakan', n: r.dadakan, kelas: 'bg-sky-light text-ink', titik: 'bg-steel' },
    ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="judul-halaman text-ink">Riwayat absen</h1>

      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" aria-label="Bulan sebelumnya" className="size-11 shrink-0" onClick={() => setBulan(geserBulan(bulan, -1))}><CaretLeft size={18} aria-hidden /></Button>
        <p role="status" className="text-base font-semibold text-ink">{labelBulan(bulan)}</p>
        <Button variant="outline" size="icon" aria-label="Bulan berikutnya" className="size-11 shrink-0" disabled={bulan >= bulanIni} onClick={() => setBulan(geserBulan(bulan, 1))}><CaretRight size={18} aria-hidden /></Button>
      </div>

      {pesan !== '' && <p role="status" className="rounded-xl bg-teal-light p-3 text-sm font-medium text-ink">{pesan}</p>}
      {salah !== '' && <p role="alert" className="rounded-xl bg-coral-light p-3 text-sm font-medium text-coral-dark">{salah}</p>}

      <StatusAsync
        status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Riwayat belum dapat dimuat.') : ''}
        cobaLagi={() => void q.refetch()}
        offline={!daring}
      >
        {() => (
          <>
            <ul aria-label="Ringkasan bulan ini" className="flex flex-wrap gap-2">
              {chip.map((c) => (
                <li key={c.k} className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-field px-3 text-sm font-medium', c.kelas)}>
                  <span aria-hidden className={cn('size-2 rounded-full', c.titik)} />
                  {c.k} <span className="font-bold tabular-nums">{c.n}</span>
                </li>
              ))}
            </ul>

            {rows.length === 0 ? (
              <Card role="status" className="flex flex-col gap-1">
                <p className="font-medium text-ink">Belum ada shift di bulan ini.</p>
              </Card>
            ) : (
              <ol className="flex flex-col gap-3">
                {rows.map((b) => <BarisRiwayat key={`${b.tgl}|${b.ajuan_id ?? 'dadakan'}`} b={b} ajukan={() => setForm(b)} />)}
              </ol>
            )}
          </>
        )}
      </StatusAsync>

      <KoreksiSaya data={koreksi.data} memuat={koreksi.isPending} gagal={koreksi.isError} sibuk={sibuk} batal={(k) => void batal(k)} />

      <FormKoreksiDw
        baris={form}
        tutup={() => setForm(null)}
        selesai={() => {
          setForm(null);
          setSalah('');
          setPesan('Koreksi terkirim. HR akan memeriksanya.');
          void segarkan();
        }}
      />
    </div>
  );
}

function BarisRiwayat({ b, ajukan }: { b: DwRiwayatBaris; ajukan: () => void }) {
  const jenis = jenisKoreksiBaris(b);
  return (
    <li>
      <Card className={cn('flex flex-col gap-2 border-l-4 p-4', relHadir(b.hadir))}>
        <h2 className="text-ink text-lg font-bold lg:text-xl">{namaHari(b.tgl)}, {labelTanggalPanjang(b.tgl)}</h2>
        {b.ajuan_id !== null && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-semibold tabular-nums text-ink">{jamPendek(b.mulai)}–{jamPendek(b.selesai)}</span>
            <span className="text-slate">{labelDivisiDw(b.divisi)}{b.posisi ? ` · ${b.posisi}` : ''}</span>
            <span className="ml-auto"><LencanaHadirSaya hadir={b.hadir} tegas /></span>
          </div>
        )}
        <RincianAbsenDw absen={b.absen} />
        {b.dadakan && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate">
            Absen tanpa penugasan
            {b.status_dadakan && <Badge variant={VARIAN_DADAKAN[b.status_dadakan]}>{STATUS_DADAKAN[b.status_dadakan]}</Badge>}
          </p>
        )}
        {b.koreksi && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate">
            Koreksi
            <Badge variant={VARIAN_KOREKSI[b.koreksi.status]}>{STATUS_KOREKSI[b.koreksi.status]}</Badge>
          </p>
        )}
        {b.boleh_koreksi && jenis !== null && (
          <div>
            <Button size="sm" variant="outline" onClick={ajukan} aria-label={`Ajukan koreksi ${labelTanggalPanjang(b.tgl)}`}>Ajukan koreksi</Button>
          </div>
        )}
      </Card>
    </li>
  );
}

function KoreksiSaya({
  data, memuat, gagal, sibuk, batal,
}: {
  data: DwKoreksiSaya[] | undefined;
  memuat: boolean;
  gagal: boolean;
  sibuk: string;
  batal: (k: DwKoreksiSaya) => void;
}) {
  if (memuat || gagal || !data || data.length === 0) return null;
  return (
    <section aria-label="Koreksi saya" className="flex flex-col gap-3">
      <h2 className="text-ink text-lg font-bold lg:text-xl">Koreksi saya</h2>
      <ul className="flex flex-col gap-2">
        {data.map((k) => (
          <li key={k.id} className="flex flex-col gap-1.5 rounded-xl border border-hairline p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold text-ink">{labelTanggalPanjang(k.tgl)}</span>
              <Badge variant={VARIAN_KOREKSI[k.status]} className="ml-auto">{STATUS_KOREKSI[k.status]}</Badge>
            </div>
            <p className="text-sm text-slate">
              {JUDUL_JENIS[k.jenis]}: {k.jenis === 'HADIR' ? `masuk ${jamPendek(k.jam_masuk)}` : `pulang ${jamPendek(k.jam_pulang)}`}
            </p>
            <p className="text-sm text-slate">Alasan: {k.alasan}</p>
            {k.catatan_hrd && <p className={cn('text-sm', k.status === 'DITOLAK' ? 'text-ink' : 'text-slate')}>Catatan HR: {k.catatan_hrd}</p>}
            {k.status === 'MENUNGGU' && (
              <div>
                <Button size="sm" variant="outline" disabled={sibuk === k.id} onClick={() => batal(k)} aria-label={`Batalkan koreksi ${labelTanggalPanjang(k.tgl)}`}>
                  {sibuk === k.id ? 'Membatalkan…' : 'Batalkan'}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
