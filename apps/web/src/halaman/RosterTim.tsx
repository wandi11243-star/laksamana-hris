import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CalendarDots, CalendarX, CaretLeft, CaretRight } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { pesanError, type DwJadwalRow, type DivisiTim, type HariTim, type KruTim, type RosterTimResponse } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Pilih } from '@/komponen/Pilih';
import { Tabs, TabsList, TabsTrigger } from '@/komponen/ui/tabs';
import { klien } from '../lib/api';
import { barisDwDivisi, useDwJadwal } from '../lib/dw';
import { useQueryAman } from '../lib/query-aman';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { awalMinggu, formatHari, formatTanggal, geserHari, mingguDari, tanggalKini } from './jadwal';

// Roster tim untuk kru (issue #346): siapa yang dijadwalkan bekerja,
// bukan kehadiran. Sel kosong (Belum diatur) tidak ditampilkan ke kru; shift bawaan tidak
// dihitung. Peer DTO hanya memuat tampilan minimum.
function namaHari(tgl: string): string {
  return formatHari(tgl);
}

function warnaShift(warna: string): { warna: string; tinta: string } | null {
  const cocok = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(warna);
  if (!cocok) return null;
  const hex = cocok[1]!.length === 3
    ? cocok[1]!.split('').map((bagian) => bagian + bagian).join('')
    : cocok[1]!;
  const saluran = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const muda = saluran.map((v) => Math.round(v * 0.18 + 255 * 0.82));
  const hexMuda = `#${muda.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return { warna: `#${hex}`, tinta: hexMuda };
}

function jamShift(k: KruTim): string {
  if (!k.shift) return '';
  const { mulai, selesai, lintas_hari } = k.shift;
  if (k.shift.blok.length > 1) {
    const blok = k.shift.blok.map((b, i) => `B${i + 1} ${b.mulai}–${b.selesai}`).join(' · ');
    return `${blok}${lintas_hari ? ' +1 hari' : ''}`;
  }
  if (mulai === '' && selesai === '') return k.shift.nama;
  return `${mulai}–${selesai}${lintas_hari ? ' +1 hari' : ''}`;
}

function kelompokShift(kru: KruTim[]): { kunci: string; judul: string; jam: string; anggota: KruTim[]; shift: NonNullable<KruTim['shift']> }[] {
  const peta = new Map<string, KruTim[]>();
  for (const k of kru) {
    if (k.status !== 'Dijadwalkan' || !k.shift) continue;
    const kunci = `${k.shift.kode}|${k.shift.mulai}|${k.shift.selesai}`;
    const isi = peta.get(kunci) ?? [];
    isi.push(k);
    peta.set(kunci, isi);
  }
  return [...peta.entries()].map(([kunci, anggota]) => {
    const s = anggota[0]!.shift!;
    return { kunci, judul: s.nama, jam: jamShift(anggota[0]!), anggota, shift: s };
  });
}

export function RosterTim() {
  const kini = tanggalKini();
  const [tanggal, setTanggal] = useState(kini);
  const [divisi, setDivisi] = useState('');
  const [mode, setMode] = useState<'hari' | 'minggu'>('hari');
  const [fokus, setFokus] = useState<KruTim | null>(null);
  const [hariMinggu, setHariMinggu] = useState(kini);

  const mulai = mode === 'hari' ? tanggal : awalMinggu(tanggal);
  const akhir = mode === 'hari' ? tanggal : geserHari(mulai, 6);
  const strip = useMemo(() => mingguDari(awalMinggu(tanggal)), [tanggal]);

  function pindah(delta: number) {
    const berikut = geserHari(tanggal, delta);
    setTanggal(berikut);
    setHariMinggu(berikut);
  }

  const daftarDivisi = useQueryAman(['tim-divisi'], () => klien.get<DivisiTim[]>('/hris/tim/divisi'));
  const roster = useQueryAman(['roster-tim', mulai, akhir, divisi], () => {
    const q = new URLSearchParams({ dari: mulai, sampai: akhir });
    if (divisi !== '') q.set('divisi', divisi);
    return klien.get<RosterTimResponse>(`/hris/tim/roster?${q}`);
  });

  // Approved DW shifts of the shown division, silent without DW access.
  const dwSemua = useDwJadwal(mulai, akhir);
  const dwHariAktif = barisDwDivisi(dwSemua, [roster.data?.divisi]).filter((r) => r.tgl === (mode === 'hari' ? tanggal : hariMinggu));

  const divisiTampil = (daftarDivisi.data ?? []).find((d) => d.kode === (roster.data?.divisi ?? ''))?.nama
    ?? roster.data?.divisi
    ?? '';
  const hariAktif: HariTim | undefined = (roster.data?.hari ?? []).find((h) => h.tanggal === (mode === 'hari' ? tanggal : hariMinggu));
  const masalah = roster.data?.masalah ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Roster tim</h1>
        <Button variant="outline" size="sm" asChild>
          <Link to="/jadwal"><CalendarDots size={18} aria-hidden />Jadwal saya</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 md:items-end">
        <Pilih label="Divisi" nilai={divisi} ubah={setDivisi} opsi={[{ kunci: '', label: 'Divisi saya' }, { kunci: 'semua', label: 'Semua divisi' }, ...(daftarDivisi.data ?? []).map((d) => ({ kunci: d.kode, label: d.nama }))]} />
        <Tabs selectedKey={mode} onSelectionChange={(k) => {
          if (k === 'minggu') setHariMinggu(tanggal);
          setMode(k === 'minggu' ? 'minggu' : 'hari');
        }}>
          <TabsList aria-label="Mode tampilan">
            <TabsTrigger id="hari">Hari</TabsTrigger>
            <TabsTrigger id="minggu">Minggu</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => pindah(mode === 'hari' ? -1 : -7)}>
          <CaretLeft size={18} aria-hidden />
          {mode === 'hari' ? 'Kemarin' : 'Minggu lalu'}
        </Button>
        <p role="status" className="order-first basis-full text-center text-sm font-medium text-ink sm:order-none sm:basis-auto">
          {mode === 'hari' ? formatTanggal(tanggal) : `${formatTanggal(mulai)}–${formatTanggal(akhir)}`}
        </p>
        <div className="flex gap-2">
          {tanggal !== kini && (
            <Button variant="outline" size="sm" onClick={() => { setTanggal(kini); setHariMinggu(kini); }}>
              <CalendarDots size={18} aria-hidden />
              Hari ini
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => pindah(mode === 'hari' ? 1 : 7)}>
            {mode === 'hari' ? 'Besok' : 'Minggu depan'}
            <CaretRight size={18} aria-hidden />
          </Button>
        </div>
      </div>

      <div role="group" aria-label="Pilih tanggal dalam minggu ini" className="grid grid-cols-7 gap-1">
        {strip.map((tgl) => {
          const aktif = tgl === (mode === 'hari' ? tanggal : hariMinggu);
          const hariIni = tgl === kini;
          return (
            <button
              key={tgl}
              type="button"
              onClick={() => { setTanggal(tgl); setHariMinggu(tgl); }}
              aria-pressed={aktif}
              aria-label={`${formatTanggal(tgl)}${hariIni ? ', hari ini' : ''}${aktif ? ', dipilih' : ''}`}
              className={`flex min-h-11 flex-col items-center justify-center rounded-lg border text-xs font-medium ${
                aktif || hariIni ? 'border-yellow-dark bg-yellow-light text-ink' : 'border-hairline-soft bg-canvas text-ink'
              }`}
            >
              <span aria-hidden>{namaHari(tgl).slice(0, 3)}</span>
              <span aria-hidden>{tgl.slice(8)}</span>
              {hariIni && <span aria-hidden className="text-[9px] leading-3">Hari ini</span>}
            </button>
          );
        })}
      </div>

      {roster.isPending || roster.isError ? (
        <StatusAsync
          status={roster.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={roster.error ? pesanError((roster.error as { code?: string }).code ?? '', 'Gagal memuat roster tim.') : ''}
          cobaLagi={() => void roster.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : roster.data == null ? null : (
        <>
          {divisiTampil !== '' && (
            <p className="text-sm text-steel">Menampilkan divisi: {divisiTampil}</p>
          )}
          {mode === 'minggu' && <RingkasanMinggu hari={roster.data.hari} pilih={hariMinggu} ubah={setHariMinggu} />}
          {hariAktif != null ? (
            <>
              <RingkasanHari hari={hariAktif} kini={kini} />
              <DaftarHari hari={hariAktif} buka={(k) => setFokus(k)} dw={dwHariAktif} />
            </>
          ) : (
            <Card asChild>
              <p role="status" className="text-sm text-steel">Tanggal di luar rentang yang dimuat.</p>
            </Card>
          )}
          {masalah.length > 0 && (
            <Card role="alert" variant="kuning">
              <p className="font-medium text-ink">Ada {masalah.length} sel yang perlu perhatian HR.</p>
              <ul className="mt-1 text-sm text-steel">
                {masalah.map((m) => (
                  <li key={`${m.user_id}${m.tanggal}`}>{m.nama} · {formatTanggal(m.tanggal)} · kode {m.kode}</li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <LembarBawah terbuka={fokus !== null} tutup={() => setFokus(null)} judul={fokus ? `Shift ${fokus.nama}` : ''}>
        {fokus?.shift && (
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex gap-2">
              <dt className="w-28 shrink-0 text-steel">Shift</dt>
              <dd className="font-medium text-ink">{fokus.shift.nama} ({fokus.shift.kode})</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-28 shrink-0 text-steel">Jam</dt>
              <dd className="text-ink">{jamShift(fokus)}{fokus.shift.lintas_hari ? ' (melewati tengah malam, milik tanggal ini)' : ''}</dd>
            </div>
            {fokus.shift.blok.length >= 2 && (
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-steel">Blok</dt>
                <dd className="text-ink">
                  <ul>
                    {fokus.shift.blok.map((b, i) => (
                      <li key={i}>Blok {i + 1}: {b.mulai}–{b.selesai}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            <p className="text-steel">Jadwal tim baca-saja. Minta ubah shift lewat halaman Pengajuan.</p>
          </dl>
        )}
      </LembarBawah>
    </div>
  );
}

function RingkasanHari({ hari, kini }: { hari: HariTim; kini: string }) {
  const milik = hari.kru.find((k) => k.milik_sendiri);
  const milikTerjadwal = milik?.status === 'Dijadwalkan' && milik.shift != null ? milik : null;

  return (
    <div className="flex flex-col gap-2">
      {milikTerjadwal && (
        <section aria-label={`Jadwalmu ${hari.tanggal === kini ? 'hari ini' : formatTanggal(hari.tanggal)}`} className={cn(cardVariants(), 'bg-yellow-light p-3')}>
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-yellow text-base font-semibold text-ink">
              {milikTerjadwal.nama.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-steel">Jadwalmu · {hari.tanggal === kini ? 'hari ini' : formatTanggal(hari.tanggal)}</p>
              <p className="truncate text-sm font-medium text-ink">{milikTerjadwal.nama} · Anda</p>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <ShiftChip shift={milikTerjadwal.shift!} />
                <span className="text-sm font-semibold text-ink">{jamShift(milikTerjadwal)}</span>
              </div>
            </div>
          </div>
        </section>
      )}
      <div
        role="group"
        aria-label={`${hari.jumlah.dijadwalkan} dijadwalkan, ${hari.jumlah.tidak_masuk} tidak masuk`}
        className="grid grid-cols-2 gap-2"
      >
        <RingkasanJumlah label="Dijadwalkan" nilai={hari.jumlah.dijadwalkan} kelas="border-teal-light bg-teal-light text-moss-dark" />
        <RingkasanJumlah label="Tidak masuk" nilai={hari.jumlah.tidak_masuk} kelas="border-coral-light bg-coral-light/40 text-coral-dark" />
      </div>
    </div>
  );
}

function RingkasanJumlah({ label, nilai, kelas }: { label: string; nilai: number; kelas: string }) {
  return (
    <div className={`flex min-h-16 min-w-0 flex-col justify-center rounded-xl border px-2 py-2 text-center ${kelas}`}>
      <span className="text-lg font-semibold leading-5">{nilai}</span>
      <span className="mt-1 text-[10px] font-medium leading-3 sm:text-xs sm:leading-4">{label}</span>
    </div>
  );
}

function RingkasanMinggu({ hari, pilih, ubah }: { hari: HariTim[]; pilih: string; ubah: (tgl: string) => void }) {
  const kini = tanggalKini();
  return (
    <section aria-label="Ringkasan tujuh hari" className={cn(cardVariants(), 'p-4')}>
      <ul className="flex flex-col divide-y divide-hairline-soft">
        {hari.map((h) => (
          <li key={h.tanggal}>
            <button
              type="button"
              onClick={() => ubah(h.tanggal)}
              aria-pressed={h.tanggal === pilih}
              aria-label={`${formatTanggal(h.tanggal)}: ${h.jumlah.dijadwalkan} dijadwalkan, ${h.jumlah.tidak_masuk} tidak masuk${h.tanggal === kini ? ', hari ini' : ''}`}
              className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg px-2 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${h.tanggal === pilih || h.tanggal === kini ? 'bg-yellow-light text-ink' : 'text-steel'}`}
            >
              <span className="font-medium">{formatTanggal(h.tanggal)}</span>
              <span className="text-xs text-steel">
                {h.jumlah.dijadwalkan} dijadwalkan · {h.jumlah.tidak_masuk} tidak masuk
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DaftarHari({ hari, buka, dw }: { hari: HariTim; buka: (k: KruTim) => void; dw: DwJadwalRow[] }) {
  const grup = kelompokShift(hari.kru);
  const tidakMasuk = hari.kru.filter((k) => k.status === 'Tidak masuk');
  const total = hari.jumlah.dijadwalkan + hari.jumlah.tidak_masuk;
  if (total === 0 && dw.length === 0) {
    return (
      <Card asChild>
        <p role="status" className="text-sm text-steel">Belum ada jadwal kerja yang terisi.</p>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {grup.map((g) => (
        <section key={g.kunci} aria-label={`Shift ${g.judul}`} className={cn(cardVariants(), 'p-4')}>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
            <h2 className="text-base font-medium text-ink">{g.judul}</h2>
            <p className="text-xs text-steel sm:text-sm">{g.jam}</p>
          </div>
          <ul className="mt-1 divide-y divide-hairline-soft">
            {g.anggota.map((k) => (
              <li key={k.user_id}>
                <button
                  type="button"
                  onClick={() => buka(k)}
                  className={`flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${k.milik_sendiri ? 'my-1 bg-yellow-light/70' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">
                      {k.nama}{k.milik_sendiri ? ' (kamu)' : ''}
                    </span>
                    {k.jabatan && <span className="block truncate text-xs text-steel">{k.jabatan}</span>}
                  </span>
                  <span className="flex min-w-0 shrink-0 items-center">
                    {k.shift && <ShiftChip shift={k.shift} />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {dw.length > 0 && (
        <section aria-label="Pekerja harian" className={cn(cardVariants(), 'p-4')}>
          <h2 className="text-base font-medium text-ink">Pekerja harian</h2>
          <ul className="mt-1 divide-y divide-hairline-soft">
            {dw.map((r) => (
              <li key={r.id} className="flex min-h-11 items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-medium text-ink"><span className="truncate">{r.nama}</span><Badge variant="info">DW</Badge></span>
                  {r.posisi && <span className="block truncate text-xs text-steel">{r.posisi}</span>}
                </span>
                <span className="shrink-0 text-xs text-steel">{r.m}–{r.s}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tidakMasuk.length > 0 && (
        <section aria-label="Tidak masuk" className={cn(cardVariants(), 'bg-surface p-4')}>
          <h2 className="text-base font-medium text-ink">Tidak masuk</h2>
          <ul className="mt-1 divide-y divide-hairline-soft">
            {tidakMasuk.map((k) => (
              <li key={k.user_id} className="flex items-center gap-2 py-2 text-sm">
                <CalendarX aria-hidden="true" size={20} className="shrink-0 text-steel" />
                <div className="min-w-0">
                  <p className="font-medium text-ink">{k.nama}{k.milik_sendiri ? ' (kamu)' : ''}</p>
                  <p className="text-xs text-steel">Tidak dijadwalkan bekerja</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ShiftChip({ shift }: { shift: NonNullable<KruTim['shift']> }) {
  const palet = warnaShift(shift.warna);
  return (
    <span
      className="max-w-24 truncate rounded-md border-l-[3px] px-2 py-1 text-[11px] font-semibold leading-4 text-ink"
      style={palet ? { borderLeftColor: palet.warna, backgroundColor: palet.tinta } : { backgroundColor: '#f1f2f4' }}
      title={shift.nama}
    >
      {shift.nama}
    </span>
  );
}
