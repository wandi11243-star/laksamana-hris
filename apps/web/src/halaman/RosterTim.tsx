import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { pesanError, type DivisiTim, type HariTim, type KruTim, type RosterTimResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Tabs, TabsList, TabsTrigger } from '@/komponen/ui/tabs';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { awalMinggu, formatHari, formatTanggal, geserHari, mingguDari, tanggalKini } from './jadwal';

// Roster tim untuk kru (issue #346): siapa yang dijadwalkan bekerja,
// bukan kehadiran. Sel kosong tetap Belum diatur; shift bawaan tidak
// dihitung. Peer DTO hanya memuat tampilan minimum.
function namaHari(tgl: string): string {
  return formatHari(tgl);
}

function jamShift(k: KruTim): string {
  if (!k.shift) return '';
  const { mulai, selesai, lintas_hari } = k.shift;
  if (mulai === '' && selesai === '') return k.shift.nama;
  return `${mulai}–${selesai}${lintas_hari ? ' +1 hari' : ''}`;
}

function kelompokShift(kru: KruTim[]): { kunci: string; judul: string; jam: string; anggota: KruTim[] }[] {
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
    return { kunci, judul: s.nama, jam: jamShift(anggota[0]!), anggota };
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

  const daftarDivisi = useQueryAman(['tim-divisi'], () => klien.get<DivisiTim[]>('/hris/tim/divisi'));
  const roster = useQueryAman(['roster-tim', mulai, akhir, divisi], () => {
    const q = new URLSearchParams({ dari: mulai, sampai: akhir });
    if (divisi !== '') q.set('divisi', divisi);
    return klien.get<RosterTimResponse>(`/hris/tim/roster?${q}`);
  });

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
          <Link to="/jadwal">Jadwal saya</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 md:items-end">
        <Label>
          Divisi
          <NativeSelect value={divisi} onChange={(e) => setDivisi(e.target.value)}>
            <option value="">Divisi saya</option>
            <option value="semua">Semua divisi</option>
            {(daftarDivisi.data ?? []).map((d) => (
              <option key={d.kode} value={d.kode}>{d.nama}</option>
            ))}
          </NativeSelect>
        </Label>
        <Tabs selectedKey={mode} onSelectionChange={(k) => setMode(k === 'minggu' ? 'minggu' : 'hari')}>
          <TabsList aria-label="Mode tampilan">
            <TabsTrigger id="hari">Hari</TabsTrigger>
            <TabsTrigger id="minggu">Minggu</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => setTanggal((t) => geserHari(t, mode === 'hari' ? -1 : -7))}>
          {mode === 'hari' ? 'Kemarin' : 'Minggu lalu'}
        </Button>
        <p role="status" className="text-sm font-medium text-ink">
          {mode === 'hari' ? formatTanggal(tanggal) : `${formatTanggal(mulai)}–${formatTanggal(akhir)}`}
        </p>
        <div className="flex gap-2">
          {tanggal !== kini && (
            <Button variant="outline" size="sm" onClick={() => setTanggal(kini)}>
              Hari ini
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setTanggal((t) => geserHari(t, mode === 'hari' ? 1 : 7))}>
            {mode === 'hari' ? 'Besok' : 'Minggu depan'}
          </Button>
        </div>
      </div>

      <div role="group" aria-label="Pilih tanggal dalam minggu ini" className="grid grid-cols-7 gap-1">
        {strip.map((tgl) => {
          const aktif = tgl === (mode === 'hari' ? tanggal : hariMinggu);
          return (
            <button
              key={tgl}
              type="button"
              onClick={() => { setTanggal(tgl); setHariMinggu(tgl); }}
              aria-pressed={aktif}
              aria-label={formatTanggal(tgl)}
              className={`flex min-h-11 flex-col items-center justify-center rounded-lg border text-xs font-medium ${
                aktif ? 'border-primary bg-primary text-on-primary' : 'border-hairline-soft bg-canvas text-ink'
              }`}
            >
              <span aria-hidden>{namaHari(tgl).slice(0, 3)}</span>
              <span aria-hidden>{tgl.slice(8)}</span>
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
            <DaftarHari hari={hariAktif} buka={(k) => setFokus(k)} />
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

function RingkasanMinggu({ hari, pilih, ubah }: { hari: HariTim[]; pilih: string; ubah: (tgl: string) => void }) {
  return (
    <section aria-label="Ringkasan tujuh hari" className={cardVariants()}>
      <ul className="flex flex-col divide-y divide-hairline-soft">
        {hari.map((h) => (
          <li key={h.tanggal}>
            <button
              type="button"
              onClick={() => ubah(h.tanggal)}
              aria-pressed={h.tanggal === pilih}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg py-2 text-left text-sm"
            >
              <span className={`font-medium ${h.tanggal === pilih ? 'text-ink' : 'text-steel'}`}>{formatTanggal(h.tanggal)}</span>
              <span className="text-xs text-steel">
                {h.jumlah.dijadwalkan} dijadwalkan · {h.jumlah.tidak_masuk} tidak masuk · {h.jumlah.belum_diatur} belum diatur
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DaftarHari({ hari, buka }: { hari: HariTim; buka: (k: KruTim) => void }) {
  const grup = kelompokShift(hari.kru);
  const tidakMasuk = hari.kru.filter((k) => k.status === 'Tidak masuk');
  const belum = hari.kru.filter((k) => k.status === 'Belum diatur');
  const total = hari.jumlah.dijadwalkan + hari.jumlah.tidak_masuk + hari.jumlah.belum_diatur;
  if (total === 0) {
    return (
      <Card asChild>
        <p role="status" className="text-sm text-steel">Belum ada jadwal kerja yang terisi.</p>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm text-steel">
        {hari.jumlah.dijadwalkan} dijadwalkan · {hari.jumlah.tidak_masuk} tidak masuk · {hari.jumlah.belum_diatur} belum diatur
      </p>
      {grup.map((g) => (
        <section key={g.kunci} aria-label={`Shift ${g.judul}`} className={cardVariants()}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-medium text-ink">{g.judul}</h2>
            <p className="text-sm text-steel">{g.jam}</p>
          </div>
          <ul className="mt-1 divide-y divide-hairline-soft">
            {g.anggota.map((k) => (
              <li key={k.user_id}>
                <button
                  type="button"
                  onClick={() => buka(k)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">
                      {k.nama}{k.milik_sendiri ? ' (kamu)' : ''}
                    </span>
                    {k.jabatan && <span className="block truncate text-xs text-steel">{k.jabatan}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-steel">{jamShift(k)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {tidakMasuk.length > 0 && (
        <section aria-label="Tidak masuk" className={cardVariants()}>
          <h2 className="text-base font-medium text-ink">Tidak masuk</h2>
          <ul className="mt-1 divide-y divide-hairline-soft">
            {tidakMasuk.map((k) => (
              <li key={k.user_id} className="py-2 text-sm">
                <p className="font-medium text-ink">{k.nama}{k.milik_sendiri ? ' (kamu)' : ''}</p>
                <p className="text-xs text-steel">{k.shift?.nama ?? ''}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {belum.length > 0 && (
        <section aria-label="Belum diatur" className={cardVariants()}>
          <h2 className="text-base font-medium text-ink">Belum diatur</h2>
          <ul className="mt-1 divide-y divide-hairline-soft">
            {belum.map((k) => (
              <li key={k.user_id} className="py-2 text-sm font-medium text-ink">
                {k.nama}{k.milik_sendiri ? ' (kamu)' : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
