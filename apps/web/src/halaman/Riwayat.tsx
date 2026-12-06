import { useEffect, useMemo, useState } from 'react';
import { CaretRight } from '@phosphor-icons/react';
import {
  ApiError,
  humanAlasan,
  pesanError,
  type BlokShift,
  type KalenderHari,
  type LokasiAbsen,
  type PunchItem,
  type PunchesResponse,
  type RiwayatResponse,
} from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { cn } from '@/lib/utils';
import { klien } from '../lib/api';
import { akhirBulan } from '../lib/tanggal-wib';
import { pasanganBlok, pulangTerlewat } from '../lib/absen';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { DialogFoto } from '../komponen/DialogFoto';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { pratinjauTerlindungi, unduhTerlindungi } from '../lib/unduh';

interface ShiftBaris {
  u: string;
  d: string;
  t: string;
  m: string;
  s: string;
  libur: number;
  blok?: BlokShift[];
}

interface ShiftsResponse {
  dari: string;
  sampai: string;
  rows: ShiftBaris[];
}

function bulanKini(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

function tanggalKini(): string {
  const k = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${k.getFullYear()}-${p(k.getMonth() + 1)}-${p(k.getDate())}`;
}

function batasBulan(bulan: string): { dari: string; sampai: string } {
  return { dari: `${bulan}-01`, sampai: akhirBulan(bulan) };
}

function daftarTanggal(dari: string, sampai: string): string[] {
  const [y1, m1, d1] = dari.split('-').map(Number);
  const [y2, m2, d2] = sampai.split('-').map(Number);
  const out: string[] = [];
  const cur = new Date(y1 as number, (m1 as number) - 1, d1 as number);
  const end = new Date(y2 as number, (m2 as number) - 1, d2 as number);
  while (cur <= end) {
    const p = (n: number) => String(n).padStart(2, '0');
    out.push(`${cur.getFullYear()}-${p(cur.getMonth() + 1)}-${p(cur.getDate())}`);
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

// Id-ID short day: "Kam, 01 Okt". Parsed as a calendar date (no TZ shift).
function formatHari(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const nama = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: '2-digit', month: 'short' }).format(
    new Date(y, m - 1, d),
  );
  return nama.replace(/\./g, '');
}

function formatBulanPendek(bulan: string): string {
  const [y, m] = bulan.split('-').map(Number);
  if (!y || !m) return bulan;
  const nama = new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' }).format(new Date(y, m - 1, 1));
  return nama.replace(/\./g, '');
}

function formatRentang(dari: string, sampai: string): string {
  const fmt = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return ymd;
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
      .format(new Date(y, m - 1, d))
      .replace(/\./g, '');
  };
  return `${fmt(dari)} - ${fmt(sampai)}`;
}

// "1 j 20 mnt" for 80, "8 j" for 480, "20 mnt" for 20.
function formatKurang(menit: number): string {
  const m = Math.max(0, Math.round(menit));
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} j` : `${h} j ${r} mnt`;
}

type JenisHari =
  | 'kerja'
  | 'libur-umum'
  | 'libur-jadwal'
  | 'cuti'
  | 'izin'
  | 'off'
  | 'absen'
  | 'tanpa-jadwal'
  | 'tak-diketahui'
  | 'masa-depan';

interface HariLog {
  tanggal: string;
  jenis: JenisHari;
  masuk: PunchItem | null;
  pulang: PunchItem | null;
  kalender: KalenderHari | null;
  shift: ShiftBaris | null;
  tanpaMasuk: boolean;
}

// Latest non-DITOLAK punch wins; DITOLAK rows are ignored everywhere (meal P2 rule).
function pilihKetukan(daftar: PunchItem[]): PunchItem | null {
  const aktif = daftar.filter((k) => k.status !== 'DITOLAK').sort((a, b) => b.waktu - a.waktu);
  return aktif[0] ?? null;
}

function labelLokasi(k: PunchItem | null, peta: Map<string, string>): string {
  if (!k) return '';
  if (k.lokasi_id && peta.get(k.lokasi_id)) return peta.get(k.lokasi_id) as string;
  if (k.shift_kode) return k.shift_kode;
  return 'Kantor';
}

// One block's pair for a day (J4). A SPLIT day has two of these; a plain day
// has one, so the renderer only switches to per-block when the roster says
// the shift has blocks.
interface BlokLog {
  blok: number;
  masuk: PunchItem | null;
  pulang: PunchItem | null;
  terlewat: boolean;
}

function blokHariDari(ketukan: PunchItem[]): BlokLog[] {
  const nomor = [...new Set(ketukan.map((k) => k.blok ?? 1))].sort((a, b) => a - b);
  return nomor.map((blok) => {
    const p = pasanganBlok(ketukan, blok);
    return { blok, masuk: p.masuk, pulang: p.pulang, terlewat: pulangTerlewat(ketukan, blok) };
  });
}

// Audit photo preview inside the detail sheet (Bearer fetch, never cached).
function FotoKetukan({ punch, judul }: { punch: PunchItem; judul: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [salah, setSalah] = useState('');
  const [jalan, setJalan] = useState(false);
  const [besar, setBesar] = useState(false);
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  if (!punch.ada_foto || !punch.foto_url) return null;
  const muat = async () => {
    if (src) return;
    setJalan(true);
    setSalah('');
    try {
      setSrc(await pratinjauTerlindungi(punch.foto_url as string));
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dimuat.');
    } finally {
      setJalan(false);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => void muat()} disabled={jalan} className="flex-1">
          {jalan ? 'Memuat…' : src ? 'Sembunyikan foto' : judul}
        </Button>
        {src && (
          <Button variant="outline" onClick={() => setSrc((s) => (s ? (URL.revokeObjectURL(s), null) : s))}>
            Tutup
          </Button>
        )}
        <Button
          variant="outline"
          onClick={() => void unduhTerlindungi(punch.foto_url as string, `absen-${punch.tanggal_kerja}-${punch.arah}.jpg`).catch((e: unknown) => setSalah(e instanceof Error ? e.message : 'Berkas gagal dimuat.'))}
        >
          Unduh
        </Button>
      </div>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {src && (
        <>
          <button type="button" onClick={() => setBesar(true)} aria-label="Perbesar foto" className="block w-full cursor-zoom-in rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <img src={src} alt={`Foto audit ${punch.arah === 'MASUK' ? 'absen masuk' : 'absen pulang'} ${punch.tanggal_kerja}`} className="w-full rounded-2xl border border-hairline-soft" />
          </button>
          <p className="text-xs text-slate">Ketuk foto untuk memperbesar dan melihat detail wajah.</p>
          <DialogFoto
            foto={besar ? { url: src, nama: `${punch.arah === 'MASUK' ? 'absen masuk' : 'absen pulang'} ${punch.tanggal_kerja}` } : null}
            alt="Foto"
            tutup={() => setBesar(false)}
          />
        </>
      )}
    </div>
  );
}

// One punch card inside the day detail. `judul` names the block on a SPLIT
// day ("Blok 1 · Absen masuk") and stays "Absen masuk" on a plain day.
function BagianKetukan({ k, judul, petaLokasi }: { k: PunchItem; judul: string; petaLokasi: Map<string, string> }) {
  return (
    <section aria-label={judul} className="flex flex-col gap-2 rounded-2xl bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">
          {judul} · {k.jam} WIB
        </p>
        <LencanaStatus status={k.status} />
      </div>
      <p className="text-sm text-steel">Lokasi: {labelLokasi(k, petaLokasi)}{k.jarak_m !== undefined ? ` · ${Math.round(k.jarak_m)} m` : ''}.</p>
      {(k.telat_menit ?? 0) > 0 && <p><Badge variant="tunggu">Telat {Math.round(k.telat_menit as number)} mnt</Badge></p>}
      {k.pulang_awal === true && <p><Badge variant="info">Pulang awal (kurang {formatKurang(k.kurang_menit ?? 0)})</Badge></p>}
      {k.alasan_antrean.length > 0 && <p className="text-sm text-steel">Menunggu: {humanAlasan(k.alasan_antrean)}.</p>}
      {k.alasan_kru !== '' && <p className="text-sm text-steel">Catatan: {k.alasan_kru}.</p>}
      {k.nota !== '' && <p className="text-sm text-steel">Nota HR: {k.nota}.</p>}
      <FotoKetukan punch={k} judul={k.arah === 'MASUK' ? 'Lihat foto masuk' : 'Lihat foto pulang'} />
    </section>
  );
}

export function Riwayat() {
  const maks = bulanKini();
  const [bulan, setBulan] = useState(maks);
  const [rincian, setRincian] = useState(false);
  const [pilih, setPilih] = useState<string | null>(null);
  const { dari, sampai } = batasBulan(bulan);
  const kini = tanggalKini();

  const today = useToday();
  const userId = today.data?.siapa.id ?? '';

  // Server-assembled monthly log (no jadwal grant needed). Old servers
  // answer 404, and the screen falls back to client-side assembly below.
  const server = useQueryAman(['riwayat-server', bulan], async () => {
    try {
      return { riwayat: await klien.get<RiwayatResponse>(`/hris/riwayat?bulan=${bulan}`) };
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return { riwayat: null };
      throw e;
    }
  });
  const pakaiServer = server.data?.riwayat ?? null;
  const mundur = server.data !== undefined && pakaiServer === null;

  const punches = useQueryAman(['riwayat', dari, sampai], () =>
    klien.get<PunchesResponse>(`/hris/punches?from=${dari}&to=${sampai}`),
  );
  const kalender = useQueryAman(['riwayat-kalender', dari, sampai], () =>
    klien.get<KalenderHari[]>(`/hris/calendar?dari=${dari}&sampai=${sampai}`),
    { enabled: mundur },
  );
  const shifts = useQueryAman(
    ['riwayat-shifts', userId, dari, sampai],
    () => klien.get<ShiftsResponse>(`/jadwal/shifts?user=${encodeURIComponent(userId)}&from=${dari}&to=${sampai}`),
    { enabled: mundur && userId !== '' },
  );
  const lokasi = useQueryAman(['riwayat-lokasi'], () => klien.get<LokasiAbsen[]>('/hris/locations'), {
    enabled: mundur,
  });

  const petaLokasi = useMemo(() => {
    const peta = new Map<string, string>();
    for (const l of pakaiServer?.lokasi ?? lokasi.data ?? []) peta.set(l.id, l.nama);
    return peta;
  }, [pakaiServer, lokasi.data]);

  // Every punch of the month, grouped per day and block. The server's
  // riwayat item keeps only the latest pair, so this is the only source that
  // still knows block 1 after block 2 started (J4).
  const petaBlok = useMemo(() => {
    const perHari = new Map<string, PunchItem[]>();
    for (const k of punches.data?.ketukan ?? []) {
      if (k.status === 'DITOLAK') continue;
      const daftar = perHari.get(k.tanggal_kerja) ?? [];
      daftar.push(k);
      perHari.set(k.tanggal_kerja, daftar);
    }
    const peta = new Map<string, BlokLog[]>();
    for (const [tgl, daftar] of perHari) peta.set(tgl, blokHariDari(daftar));
    return peta;
  }, [punches.data]);

  const hariKlien = useMemo<HariLog[]>(() => {
    if (!punches.data) return [];
    const perTanggal = new Map<string, PunchItem[]>();
    for (const k of punches.data.ketukan) {
      const daftar = perTanggal.get(k.tanggal_kerja) ?? [];
      daftar.push(k);
      perTanggal.set(k.tanggal_kerja, daftar);
    }
    const petaKalender = new Map<string, KalenderHari>();
    for (const h of kalender.data ?? []) petaKalender.set(h.tanggal, h);
    const petaShift = new Map<string, ShiftBaris>();
    for (const r of shifts.data?.rows ?? []) petaShift.set(r.d, r);
    const rosterAda = shifts.data !== undefined;

    return daftarTanggal(dari, sampai).map((tgl) => {
      const daftar = perTanggal.get(tgl) ?? [];
      const masuk = pilihKetukan(daftar.filter((k) => k.arah === 'MASUK'));
      const pulang = pilihKetukan(daftar.filter((k) => k.arah === 'PULANG'));
      const cal = petaKalender.get(tgl) ?? null;
      const shift = petaShift.get(tgl) ?? null;
      if (tgl > kini) return { tanggal: tgl, jenis: 'masa-depan' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
      if (masuk || pulang) {
        return { tanggal: tgl, jenis: 'kerja' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: !masuk && !!pulang };
      }
      // CUTI_BERSAMA is a normal working day for shift crew; the server riwayat decides per person, so the 404 fallback never treats it as a day off.
      if (cal && cal.jenis !== 'CUTI_BERSAMA') return { tanggal: tgl, jenis: 'libur-umum' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
      if (shift) {
        const kode = shift.t.toUpperCase();
        if (kode === 'CUTI') return { tanggal: tgl, jenis: 'cuti' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
        if (kode === 'IZIN') return { tanggal: tgl, jenis: 'izin' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
        if (kode === 'OFF' || kode === '') return { tanggal: tgl, jenis: 'off' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
        if (shift.libur === 1) return { tanggal: tgl, jenis: 'libur-jadwal' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
        if (tgl === kini) return { tanggal: tgl, jenis: 'tak-diketahui' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
        return { tanggal: tgl, jenis: 'absen' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
      }
      if (rosterAda) return { tanggal: tgl, jenis: 'tanpa-jadwal' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
      return { tanggal: tgl, jenis: 'tak-diketahui' as JenisHari, masuk, pulang, kalender: cal, shift, tanpaMasuk: false };
    });
  }, [punches.data, kalender.data, shifts.data, dari, sampai, kini]);

  // Server rows already carry jenis + summary: only the roster shift
  // shape is normalised to the client one for the shared renderer.
  const hariServer = useMemo<HariLog[]>(() => {
    if (!pakaiServer) return [];
    return pakaiServer.hari.map((h) => ({
      tanggal: h.tanggal,
      jenis: h.jenis,
      masuk: h.masuk,
      pulang: h.pulang,
      kalender: h.kalender,
      shift: h.shift
        ? { u: '', d: h.tanggal, t: h.shift.kode, m: h.shift.mulai, s: h.shift.selesai, libur: h.shift.libur, blok: h.shift.blok }
        : null,
      tanpaMasuk: h.tanpaMasuk,
    }));
  }, [pakaiServer]);

  const hari = pakaiServer ? hariServer : hariKlien;

  const ringkasKlien = useMemo(() => {
    let terlambat = 0;
    let pulangAwal = 0;
    let absen = 0;
    let tidakClockIn = 0;
    let hadir = 0;
    let menunggu = 0;
    let terjadwal = 0;
    for (const h of hariKlien) {
      if (h.jenis === 'masa-depan') continue;
      if (h.masuk?.status === 'VALID') {
        hadir++;
        if ((h.masuk.telat_menit ?? 0) > 0) terlambat++;
      }
      if (h.pulang?.status === 'VALID' && h.pulang.pulang_awal === true) pulangAwal++;
      if (h.masuk?.status === 'MENUNGGU' || h.pulang?.status === 'MENUNGGU') menunggu++;
      if (h.jenis === 'absen') absen++;
      if (h.shift && !['OFF', 'CUTI', 'IZIN', ''].includes(h.shift.t.toUpperCase()) && h.shift.libur !== 1) terjadwal++;
      if (h.tanggal === kini) continue;
      if ((h.masuk && !h.pulang) || (!h.masuk && h.pulang)) tidakClockIn++;
    }
    return { terlambat, pulangAwal, absen, tidakClockIn, hadir, menunggu, terjadwal };
  }, [hariKlien, kini]);

  const ringkas = pakaiServer
    ? {
        terlambat: pakaiServer.ringkasan.terlambat,
        pulangAwal: pakaiServer.ringkasan.pulang_awal,
        absen: pakaiServer.ringkasan.absen,
        tidakClockIn: pakaiServer.ringkasan.tidak_clock_in,
        hadir: pakaiServer.ringkasan.hadir,
        menunggu: pakaiServer.ringkasan.menunggu,
        terjadwal: pakaiServer.ringkasan.terjadwal,
      }
    : ringkasKlien;

  const rosterGagal = pakaiServer ? pakaiServer.rosterTakTerbaca : shifts.isError && userId !== '';
  const roster403 = !pakaiServer && rosterGagal && shifts.error instanceof ApiError && shifts.error.status === 403;

  if (server.isPending || server.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="judul-halaman text-ink">Riwayat</h1>
        <StatusAsync
          status={server.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={server.error ? pesanError((server.error as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : ''}
          cobaLagi={() => server.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  if (!pakaiServer && (punches.isPending || punches.isError)) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="judul-halaman text-ink">Riwayat</h1>
        <StatusAsync
          status={punches.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={punches.error ? pesanError((punches.error as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : ''}
          cobaLagi={() => punches.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const detail = hari.find((h) => h.tanggal === pilih) ?? null;
  const detailBlok = detail ? (petaBlok.get(detail.tanggal) ?? []) : [];
  const detailPakaiBlok = detail != null && ((detail.shift?.blok?.length ?? 0) >= 2 || detailBlok.length >= 2);

  return (
    <div className="flex flex-col gap-3">
      <h1 className="judul-halaman text-ink">Riwayat</h1>

      <section aria-label="Ringkasan bulan" className={cn(cardVariants(), 'flex flex-col gap-3')}>
        <Label>
          Bulan
          <Input
            type="month"
            value={bulan}
            max={maks}
            onChange={(e) => {
              const b = e.target.value;
              if (!/^\d{4}-\d{2}$/.test(b)) return;
              setBulan(b > maks ? maks : b);
              setPilih(null);
            }}
          />
        </Label>
        <div>
          <p className="text-sm font-semibold text-ink">{formatBulanPendek(bulan)}</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">{formatRentang(dari, sampai)}</p>
        </div>
        <dl className="grid grid-cols-4 gap-2 text-center">
          <div>
            <dt className="text-xs text-steel">Terlambat masuk</dt>
            <dd className="mt-1 text-lg font-semibold text-ink">{ringkas.terlambat}</dd>
          </div>
          <div>
            <dt className="text-xs text-steel">Pulang lebih awal</dt>
            <dd className="mt-1 text-lg font-semibold text-gold-deep">{ringkas.pulangAwal}</dd>
          </div>
          <div>
            <dt className="text-xs text-steel">Absen</dt>
            <dd className="mt-1 text-lg font-semibold text-gold-deep">{ringkas.absen}</dd>
          </div>
          <div>
            <dt className="text-xs text-steel">Tidak clock in</dt>
            <dd className="mt-1 text-lg font-semibold text-ink">{ringkas.tidakClockIn}</dd>
          </div>
        </dl>
        {rincian && (
          <dl className="grid grid-cols-3 gap-2 border-t border-hairline-soft pt-3 text-center">
            <div>
              <dt className="text-xs text-steel">Hadir</dt>
              <dd className="mt-1 text-lg font-semibold text-ink">{ringkas.hadir}</dd>
            </div>
            <div>
              <dt className="text-xs text-steel">Menunggu putusan</dt>
              <dd className="mt-1 text-lg font-semibold text-ink">{ringkas.menunggu}</dd>
            </div>
            <div>
              <dt className="text-xs text-steel">Terjadwal</dt>
              <dd className="mt-1 text-lg font-semibold text-ink">{ringkas.terjadwal}</dd>
            </div>
          </dl>
        )}
        <Button variant="link" onClick={() => setRincian((r) => !r)} aria-expanded={rincian} className="min-h-11 self-center font-semibold">
          {rincian ? 'Sembunyikan' : 'Tampilkan lebih banyak'}
        </Button>
        <p className="text-xs text-steel">Hanya absen VALID yang dihitung. Menunggu putusan tidak dihitung sampai diputus.</p>
      </section>

      {rosterGagal && (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {roster403
              ? 'Roster tidak bisa dibaca (akun belum punya akses jadwal). Hitungan Absen belum akurat.'
              : 'Roster tidak terbaca. Hitungan Absen belum akurat.'}
          </p>
        </Card>
      )}

      {hari.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada absen bulan ini.</p>
        </Card>
      ) : (
        <ul aria-label="Log harian" className="flex flex-col divide-y divide-hairline-soft rounded-panel border border-hairline-soft bg-canvas shadow-panel px-4 py-1">
          {hari.map((h) => {
            const blokHari = petaBlok.get(h.tanggal) ?? [];
            const pakaiBlok = (h.shift?.blok?.length ?? 0) >= 2 || blokHari.length >= 2;
            const telat = h.masuk?.status === 'VALID' && (h.masuk.telat_menit ?? 0) > 0;
            const awal = h.pulang?.status === 'VALID' && h.pulang.pulang_awal === true;
            const menunggu =
              h.masuk?.status === 'MENUNGGU' ||
              h.pulang?.status === 'MENUNGGU' ||
              blokHari.some((b) => b.masuk?.status === 'MENUNGGU' || b.pulang?.status === 'MENUNGGU');
            const libur = h.jenis === 'libur-umum' || h.jenis === 'libur-jadwal';
            const barisKedua =
              h.jenis === 'kerja'
                ? labelLokasi(h.masuk ?? h.pulang, petaLokasi)
                : h.jenis === 'libur-umum'
                  ? 'Hari libur'
                  : h.jenis === 'libur-jadwal'
                    ? 'Libur jadwal'
                    : h.jenis === 'cuti'
                      ? 'Cuti'
                      : h.jenis === 'izin'
                        ? 'Izin'
                        : h.jenis === 'off'
                          ? 'Off'
                          : h.jenis === 'absen'
                            ? 'Absen'
                            : h.jenis === 'masa-depan'
                              ? 'Belum tiba'
                              : 'Tanpa jadwal';
            const labelBaris =
              pakaiBlok && blokHari.length > 0
                ? `${formatHari(h.tanggal)}, ${blokHari
                    .map(
                      (b) =>
                        `blok ${b.blok} masuk ${b.masuk?.jam ?? 'tidak ada'} pulang ${b.pulang?.jam ?? 'tidak ada'}${b.terlewat ? ' pulang terlewat' : ''}`,
                    )
                    .join(', ')}`
                : `${formatHari(h.tanggal)}, ${barisKedua}, masuk ${h.masuk?.jam ?? 'tidak ada'}, pulang ${h.pulang?.jam ?? 'tidak ada'}`;
            return (
              <li key={h.tanggal} className="py-3 first:pt-2 last:pb-2">
                <button
                  type="button"
                  onClick={() => setPilih(h.tanggal)}
                  aria-label={labelBaris}
                  className="flex w-full items-center gap-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-semibold ${libur ? 'text-coral-dark' : 'text-ink'}`}>{formatHari(h.tanggal)}</span>
                    {pakaiBlok && blokHari.length > 0 ? (
                      <span className={`mt-1 flex flex-col gap-0.5 text-sm ${libur ? 'text-coral-dark' : 'text-steel'}`}>
                        {blokHari.map((b) => {
                          const telatBlok = b.masuk?.status === 'VALID' && (b.masuk.telat_menit ?? 0) > 0;
                          return (
                            <span key={b.blok} className="flex flex-wrap items-baseline gap-x-2">
                              <span className="w-12 shrink-0 uppercase">Blok {b.blok}</span>
                              <span className={`font-medium tabular-nums ${telatBlok ? 'text-coral-dark' : 'text-ink'}`}>{b.masuk?.jam ?? '-'}</span>
                              <span aria-hidden>–</span>
                              <span className={`font-medium tabular-nums ${b.pulang ? 'text-ink' : 'text-steel'}`}>{b.pulang?.jam ?? '-'}</span>
                              {b.terlewat && <Badge variant="tunggu">Pulang terlewat</Badge>}
                            </span>
                          );
                        })}
                      </span>
                    ) : (
                      <span className={`mt-1 grid grid-cols-[1fr_auto_auto] items-baseline gap-3 text-sm ${libur ? 'text-coral-dark' : 'text-steel'}`}>
                        <span className="truncate uppercase">{barisKedua}</span>
                        <span className={`font-medium tabular-nums ${telat ? 'text-coral-dark' : 'text-ink'}`}>{h.masuk?.jam ?? '-'}</span>
                        <span className={`font-medium tabular-nums ${awal ? 'text-coral-dark' : h.pulang ? 'text-ink' : 'text-steel'}`}>{h.pulang?.jam ?? '-'}</span>
                      </span>
                    )}
                    {menunggu && <Badge variant="tunggu" className="mt-1">Menunggu putusan</Badge>}
                    {h.tanpaMasuk && <Badge variant="tunggu" className="mt-1">Pulang tanpa absen masuk</Badge>}
                  </span>
                  <CaretRight size={20} aria-hidden className="shrink-0 text-steel" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <LembarBawah terbuka={detail !== null} tutup={() => setPilih(null)} tutupLuar judul={detail ? formatHari(detail.tanggal) : 'Detail'}>
        {detail && (
          <div className="flex flex-col gap-3">
            {detail.kalender && (
              <p className="text-sm text-steel">
                {detail.kalender.jenis === 'CUTI_BERSAMA'
                  ? `Cuti bersama: ${detail.kalender.nama}.`
                  : `Libur umum: ${detail.kalender.nama} (${detail.kalender.jenis === 'NASIONAL' ? 'nasional' : 'perusahaan'}).`}
              </p>
            )}
            {detail.shift && (
              <p className="text-sm text-steel">
                Shift: {detail.shift.t} {detail.shift.m}–{detail.shift.s}{detail.shift.libur === 1 ? ' (libur)' : ''}.
              </p>
            )}
            {detailPakaiBlok ? (
              <>
                {detailBlok.map((b) => (
                  <div key={b.blok} className="flex flex-col gap-2">
                    {b.masuk ? (
                      <BagianKetukan k={b.masuk} judul={`Blok ${b.blok} · Absen masuk`} petaLokasi={petaLokasi} />
                    ) : (
                      <p className="text-sm text-steel">Blok {b.blok} belum ada absen masuk.</p>
                    )}
                    {b.pulang && <BagianKetukan k={b.pulang} judul={`Blok ${b.blok} · Absen pulang`} petaLokasi={petaLokasi} />}
                    {b.terlewat && (
                      <p className="text-sm font-medium text-coral-dark">
                        Pulang blok {b.blok} terlewat: absen masuk blok berikutnya sudah tercatat.
                      </p>
                    )}
                  </div>
                ))}
                {detailBlok.length === 0 && <p className="text-sm text-steel">Tidak ada ketukan hari ini.</p>}
              </>
            ) : (
              <>
                {detail.masuk && <BagianKetukan k={detail.masuk} judul="Absen masuk" petaLokasi={petaLokasi} />}
                {detail.pulang && <BagianKetukan k={detail.pulang} judul="Absen pulang" petaLokasi={petaLokasi} />}
                {!detail.masuk && !detail.pulang && (
                  <p className="text-sm text-steel">Tidak ada ketukan hari ini.</p>
                )}
              </>
            )}
          </div>
        )}
      </LembarBawah>
    </div>
  );
}
