import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowClockwise, ArrowLeft } from '@phosphor-icons/react';
import {
  pesanError,
  type ArahKetukan,
  type LokasiAbsen,
  type PunchItem,
  type PunchResult,
  type TodayResponse,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { cn } from '@/lib/utils';
import { ApiError, klien } from '../lib/api';
import {
  blokKerja,
  cekWajah,
  jamBlok,
  kirimPayload,
  pasanganBlok,
  siapkanPayload,
  PESAN_LAYANAN_MATI,
  type PasanganBlok,
  type PayloadAbsen,
} from '../lib/absen';
import { GalatSidik } from '../lib/sidik';
import { ambilPosisiTerbaik, FixBasiError, terkunciAbsen, type PosisiFix } from '../lib/lokasi';
import { getar, MS_KELUAR_LEMBAR } from '../lib/gerak';
import { useQueryAman } from '../lib/query-aman';
import { LembarBawah } from '../komponen/LembarBawah';
import { LembarHasilAbsen } from '../komponen/LembarHasilAbsen';
import { Peta } from '../komponen/Peta';
import { StatusAsync } from '../komponen/StatusAsync';
import { TautanLayar } from '../komponen/TautanLayar';
import { Kamera } from '../lib/wajah/Kamera';

// Icon buttons on the black step header: white glyph, faint white hover.
const KELAS_IKON_GELAP = 'text-on-primary hover:bg-white/10';

function arahAwal(cari: URLSearchParams): ArahKetukan {
  return cari.get('arah') === 'pulang' ? 'PULANG' : 'MASUK';
}

// Meters between two coordinates; step 1 shows the nearest work site and
// whether the crew member is inside its radius before any photo is taken.
function jarakMeter(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const keRad = (d: number) => (d * Math.PI) / 180;
  const a = 6371000;
  const dLat = keRad(bLat - aLat);
  const dLng = keRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(keRad(aLat)) * Math.cos(keRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * a * Math.asin(Math.sqrt(h));
}

// Placeholder 0,0 sites are skipped exactly like the server skips them.
function lokasiTerdekat(pos: PosisiFix, daftar: LokasiAbsen[]): { lokasi: LokasiAbsen; jarak: number } | null {
  let hasil: { lokasi: LokasiAbsen; jarak: number } | null = null;
  for (const lokasi of daftar) {
    if (lokasi.lat === 0 && lokasi.lng === 0) continue;
    const jarak = jarakMeter(pos.lat, pos.lng, lokasi.lat, lokasi.lng);
    if (!hasil || jarak < hasil.jarak) hasil = { lokasi, jarak };
  }
  return hasil;
}

// Result drawer line: the site the server matched, or how far outside.
function labelLokasiHasil(p: PunchResult['punch'], daftar: LokasiAbsen[]): string {
  const situs = daftar.find((l) => l.id === p.lokasi_id);
  const jarak = Math.round(p.jarak_m ?? 0);
  if (!situs) return daftar.length === 0 ? 'Belum ada lokasi terdaftar' : 'Di luar area';
  return p.dalam_area ? `${situs.nama} · ${jarak} m` : `Di luar area · ${jarak} m dari ${situs.nama}`;
}

function labelShift(shift: TodayResponse['shift'], blok = 0): string {
  if (shift === false) return 'Jadwal tidak terbaca.';
  if (shift === null) return 'Tidak ada jadwal hari ini.';
  const daftar = shift.blok ?? [];
  if (blok > 0 && daftar.length >= 2) {
    const jam = jamBlok(shift, blok);
    if (jam != null) return `${shift.kode} · Blok ${blok} · ${jam.mulai}–${jam.selesai}`;
  }
  return `${shift.kode} · ${shift.mulai}–${shift.selesai}`;
}

function keMenit(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return (h as number) * 60 + (m as number);
}

function menitKini(): number {
  const k = new Date();
  return k.getHours() * 60 + k.getMinutes();
}

// "9 jam" for 540, "8 jam 30 mnt" for 510: the real target, never a fixed 9.
function formatTarget(totalMenit: number): string {
  const h = Math.floor(totalMenit / 60);
  const m = Math.round(totalMenit % 60);
  return m === 0 ? `${h} jam` : `${h} jam ${m} mnt`;
}

// "1 j 20 mnt" for 80, "8 j" for 480, "20 mnt" for 20.
function formatKurang(menit: number): string {
  const m = Math.max(0, Math.round(menit));
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} j` : `${h} j ${r} mnt`;
}

interface StatusArea {
  dalam: boolean;
  akurasiBuruk: boolean;
  label: string;
}

// Inside only when distance fits the radius AND accuracy fits the ceiling.
function statusArea(pos: PosisiFix, dekat: { lokasi: LokasiAbsen; jarak: number } | null, akurasiMaks: number): StatusArea {
  const akurasiBuruk = pos.akurasi < 1 || pos.akurasi > akurasiMaks;
  if (!dekat) return { dalam: !akurasiBuruk, akurasiBuruk, label: 'Belum ada lokasi absen terdaftar.' };
  const jarak = Math.round(dekat.jarak);
  if (akurasiBuruk) {
    return { dalam: false, akurasiBuruk, label: `${dekat.lokasi.nama} · ${jarak} m dari radius ${dekat.lokasi.radius} m (akurasi buruk)` };
  }
  const dalam = dekat.jarak <= dekat.lokasi.radius;
  return {
    dalam,
    akurasiBuruk,
    label: `${dekat.lokasi.nama} · ${jarak} m dari radius ${dekat.lokasi.radius} m${dalam ? ' (di dalam area)' : ' (di luar area, tetap bisa dikirim)'}`,
  };
}

interface Tebakan {
  label: string;
}

// The client's pre-send guess at "outside the rules" (A26): area and
// accuracy, early clock in, missing MASUK, over-late clock out. The server
// stays the source of truth; a 422 still asks for a note and resends. On a
// block shift the guess reads the active block's own hours and MASUK (J4),
// never the whole-day span.
function tebakLuarKetentuan(
  arah: ArahKetukan,
  t: TodayResponse,
  area: StatusArea,
  akurasiMaks: number,
  awalMenit: number,
  pulangLewatMenit: number,
  jam: { mulai: string; selesai: string } | null,
  masuk: PunchItem | null,
): Tebakan | null {
  if (!area.dalam) {
    return { label: area.akurasiBuruk ? `akurasi lokasi buruk (batas ±${akurasiMaks} m)` : 'di luar area absen' };
  }
  const kini = menitKini();
  if (arah === 'MASUK') {
    if (t.shift === null) return { label: 'tanpa jadwal hari ini — absenmu masuk antrean HR' };
    if (t.shift !== false && jam != null) {
      if (t.shift.libur !== 0) return { label: 'hari libur' };
      const mulai = keMenit(jam.mulai);
      if (mulai >= 0 && kini < mulai - awalMenit) {
        return { label: `masuk lebih awal (shift ${t.shift.kode} mulai ${jam.mulai})` };
      }
      const selesai = keMenit(jam.selesai);
      if (!t.shift.lintas_hari && selesai >= 0 && kini > selesai) return { label: 'di luar jam shift' };
    }
    return null;
  }
  if (!masuk) return { label: 'pulang tanpa absen masuk' };
  if (t.targetMenit != null) {
    const durasi = (Date.now() - masuk.waktu) / 60000;
    if (durasi > t.targetMenit + pulangLewatMenit) return { label: 'pulang melewati batas' };
  }
  return null;
}

// Which block the screen acts on, its pair, and the MASUK that belongs to
// it. The fallback to t.masuk keeps plain shifts (and old servers without
// ketukanHariIni) exactly as before.
function konteksBlok(t: TodayResponse): {
  kerja: { blok: number; selesai: boolean };
  pasangan: PasanganBlok;
  masuk: PunchItem | null;
} {
  const ketukan = t.ketukanHariIni ?? [];
  const kerja = blokKerja(t.shift, t.blokAktif ?? 1, ketukan);
  const pasangan = pasanganBlok(ketukan, kerja.blok);
  const aktif = t.blokAktif ?? 1;
  return { kerja, pasangan, masuk: pasangan.masuk ?? (kerja.blok === aktif ? t.masuk : null) };
}

export function Absen() {
  const [cari] = useSearchParams();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [arah, setArah] = useState<ArahKetukan>(() => arahAwal(cari));
  const [langkah, setLangkah] = useState<1 | 2>(1);
  // Step choreography: the entering step animates in while the previous one
  // plays its exit above it (inert, pointer-transparent), then unmounts.
  // The entering step always mounts at once, so the camera never waits.
  const [arahGerak, setArahGerak] = useState<'maju' | 'mundur'>('maju');
  const [langkahKeluar, setLangkahKeluar] = useState<1 | 2 | null>(null);
  const [pernahPindah, setPernahPindah] = useState(false);
  const keluarTimer = useRef<number | null>(null);
  // Last GPS fix that already triggered strict auto-advance. The key changes
  // with every fresh fix, so manual back navigation never loops.
  const autoLanjut = useRef<string | null>(null);
  const [posisi, setPosisi] = useState<PosisiFix | null>(null);
  const [gpsSalah, setGpsSalah] = useState('');
  const [mencariGps, setMencariGps] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tahap, setTahap] = useState('');
  const [salah, setSalah] = useState('');
  const [hasil, setHasil] = useState<PunchResult | null>(null);
  // A send that failed for no fixable reason (network, server): shown in the
  // result drawer with a failure icon instead of a line under the camera.
  const [gagalKirim, setGagalKirim] = useState('');
  const qc = useQueryClient();
  const [kameraSiap, setKameraSiap] = useState(false);
  const [gagalWajah, setGagalWajah] = useState(0);
  const [peringatanWajah, setPeringatanWajah] = useState('');
  const [payload, setPayload] = useState<PayloadAbsen | null>(null);
  const [perluCatatanUlang, setPerluCatatanUlang] = useState(false);
  const [tanyaPulangAwal, setTanyaPulangAwal] = useState(false);
  const [tanyaAjukan, setTanyaAjukan] = useState(false);
  const navigate = useNavigate();
  const terkunci = terkunciAbsen();
  const judul = arah === 'MASUK' ? 'Absen Masuk' : 'Absen Pulang';

  const q = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));

  const pindah = (baru: 1 | 2) => {
    if (baru === langkah) return;
    setArahGerak(baru === 2 ? 'maju' : 'mundur');
    setLangkahKeluar(langkah);
    setPernahPindah(true);
    if (keluarTimer.current !== null) window.clearTimeout(keluarTimer.current);
    keluarTimer.current = window.setTimeout(() => setLangkahKeluar(null), MS_KELUAR_LEMBAR + 60);
    setLangkah(baru);
  };

  const ambilGps = async () => {
    setMencariGps(true);
    setGpsSalah('');
    try {
      setPosisi(await ambilPosisiTerbaik());
    } catch (e) {
      setPosisi(null);
      setGpsSalah(e instanceof Error ? e.message : 'Lokasi tidak didapat.');
    } finally {
      setMencariGps(false);
    }
  };

  // Step 1 fixes the location first, like the map screen in the crew's
  // previous app: no face capture is spent when GPS fails. The guards make
  // the re-run safe: fetching sets mencariGps, landing sets posisi, failing
  // sets gpsSalah, so at most one request is ever in flight.
  useEffect(() => {
    if (langkah === 1 && !posisi && !mencariGps && gpsSalah === '') void ambilGps();
  });

  // Strict auto-advance: tap absen -> location fix -> straight to the photo
  // step, only when inside the radius with good accuracy and no note needed.
  // Empty or placeholder (0,0) site lists never auto-advance, so the info
  // screen stays visible. Offline also stays manual.
  useEffect(() => {
    if (langkah !== 1 || !posisi || mencariGps || !q.data) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const data = q.data;
    const terdaftar = data.lokasi.filter((l) => l.aktif && !(l.lat === 0 && l.lng === 0));
    if (terdaftar.length === 0) return;
    const dekatHitung = lokasiTerdekat(posisi, data.lokasi);
    if (!dekatHitung) return;
    const maksHitung = data.aturan?.akurasiMaks ?? 100;
    const areaHitung = statusArea(posisi, dekatHitung, maksHitung);
    if (!areaHitung.dalam || areaHitung.akurasiBuruk) return;
    const awalHitung = data.aturan?.awalMenit ?? 180;
    const lewatHitung = data.aturan?.pulangLewatMenit ?? 180;
    const konteks = konteksBlok(data);
    const tebakan = tebakLuarKetentuan(
      arah, data, areaHitung, maksHitung, awalHitung, lewatHitung,
      jamBlok(data.shift, konteks.kerja.blok), konteks.masuk,
    );
    if (tebakan) return;
    const kunci = `${posisi.lat},${posisi.lng},${posisi.diambilPada},${arah}`;
    if (autoLanjut.current === kunci) return;
    autoLanjut.current = kunci;
    pindah(2);
  });

  useEffect(
    () => () => {
      if (keluarTimer.current !== null) window.clearTimeout(keluarTimer.current);
    },
    [],
  );

  // Haptic seal on the result moment: short tap for VALID, double tap for
  // the queue. The text is already in the DOM; vibration only underlines it.
  useEffect(() => {
    if (!hasil) return;
    getar(hasil.punch.status);
    // Beranda reads the same today query: refresh it so the new punch shows.
    void qc.invalidateQueries({ queryKey: ['today'] });
  }, [hasil, qc]);

  const kembaliKeLokasi = (pesan: string) => {
    setPayload(null);
    setPerluCatatanUlang(false);
    setPosisi(null);
    setGpsSalah('');
    pindah(1);
    setSalah(pesan);
  };

  const eksekusiKirim = async () => {
    setSibuk(true);
    setSalah('');
    setHasil(null);
    setGagalKirim('');
    setPeringatanWajah('');
    try {
      const data = q.data;
      if (!posisi || !data) {
        kembaliKeLokasi('Lokasi belum didapat. Ambil lokasi dulu.');
        return;
      }
      const maks = data.aturan?.akurasiMaks ?? 100;
      const awal = data.aturan?.awalMenit ?? 180;
      const lewat = data.aturan?.pulangLewatMenit ?? 180;
      const areaKirim = statusArea(posisi, lokasiTerdekat(posisi, data.lokasi), maks);
      const konteks = konteksBlok(data);
      const tebakan = tebakLuarKetentuan(
        arah, data, areaKirim, maks, awal, lewat,
        jamBlok(data.shift, konteks.kerja.blok), konteks.masuk,
      );
      if (tebakan && alasan.trim() === '') {
        setSalah(`Di luar ketentuan (${tebakan.label}). Tulis catatan dulu.`);
        return;
      }
      setTahap('Memotret…');
      const p = await siapkanPayload(videoRef.current, arah, alasan, posisi);
      setPayload(p);
      if (p.tanpaWajah) {
        // S7: the face service is unreachable. The photo stays in the
        // payload; a note is mandatory before it can be sent.
        setPerluCatatanUlang(true);
        setSalah(PESAN_LAYANAN_MATI);
        return;
      }
      setTahap('Memeriksa wajah…');
      try {
        const cek = await cekWajah(p.descriptor, p.model, p.buktiWajah);
        if (cek && !cek.cocok) {
          const n = gagalWajah + 1;
          setGagalWajah(n);
          setPeringatanWajah(
            n >= 2
              ? 'Wajah tidak cocok. Foto ulang dengan pencahayaan lebih terang, atau ajukan ke atasan.'
              : 'Wajah tidak cocok. Foto ulang dengan pencahayaan lebih terang.',
          );
          return;
        }
      } catch (e) {
        if (e instanceof ApiError && (e.status === 429 || e.code === 'terlalu_sering')) {
          const tunggu = (e.details as { retryAfter?: unknown } | undefined)?.retryAfter;
          const detik = typeof tunggu === 'number' && Number.isFinite(tunggu) ? Math.max(1, Math.round(tunggu)) : null;
          setPeringatanWajah(
            detik !== null
              ? `Terlalu sering cek wajah. Tunggu ${detik} detik lalu kirim lagi.`
              : 'Terlalu sering cek wajah. Tunggu sebentar lalu kirim lagi.',
          );
          return;
        }
        throw e;
      }
      setTahap('Mengirim…');
      const r = await kirimPayload(p);
      setPayload(null);
      setPerluCatatanUlang(false);
      setGagalWajah(0);
      setHasil(r);
    } catch (e) {
      if (e instanceof FixBasiError) {
        kembaliKeLokasi('Lokasi sudah kedaluwarsa (lebih dari 60 detik). Ambil ulang lokasi.');
      } else if (e instanceof GalatSidik) {
        setSalah(e.message);
      } else if (e instanceof ApiError && e.status === 422) {
        setPerluCatatanUlang(true);
        setSalah('Absen butuh catatan. Tulis catatan lalu kirim ulang (tanpa foto ulang).');
      } else {
        setGagalKirim(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mengirim absen.');
      }
    } finally {
      setSibuk(false);
      setTahap('');
    }
  };

  const kirimUlang = async () => {
    if (!payload) return;
    if (alasan.trim() === '') {
      setSalah('Tulis catatan dulu, lalu kirim ulang.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const r = await kirimPayload({ ...payload, alasan: alasan.trim() });
      setPayload(null);
      setPerluCatatanUlang(false);
      setGagalWajah(0);
      setHasil(r);
    } catch (e) {
      if (e instanceof FixBasiError) {
        kembaliKeLokasi('Lokasi sudah kedaluwarsa (lebih dari 60 detik). Ambil ulang lokasi.');
      } else if (e instanceof ApiError && e.status === 422) {
        setSalah('Server masih menolak. Perbaiki catatan lalu kirim ulang.');
      } else {
        setGagalKirim(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mengirim absen.');
      }
    } finally {
      setSibuk(false);
    }
  };

  const ajukanKeAtasan = async () => {
    if (!payload) return;
    if (alasan.trim() === '') {
      setSalah('Pengajuan ke atasan wajib memakai catatan. Tulis catatan dulu.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const r = await kirimPayload({ ...payload, alasan: alasan.trim() });
      setPayload(null);
      setPerluCatatanUlang(false);
      setGagalWajah(0);
      setPeringatanWajah('');
      setTanyaAjukan(false);
      setHasil(r);
    } catch (e) {
      if (e instanceof FixBasiError) {
        kembaliKeLokasi('Lokasi sudah kedaluwarsa (lebih dari 60 detik). Ambil ulang lokasi.');
      } else if (e instanceof ApiError && e.status === 422) {
        setPerluCatatanUlang(true);
        setSalah('Absen butuh catatan. Perbaiki catatan lalu kirim ulang.');
      } else {
        setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mengirim absen.');
      }
    } finally {
      setSibuk(false);
    }
  };

  if (terkunci) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Absen</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Absen dikunci sampai aplikasi dipasang.</p>
          <p className="mt-1 text-steel">iPhone wajib jalan dari Layar Utama: Bagikan lalu Tambah ke Layar Utama, lalu buka lagi dari ikonnya.</p>
        </Card>
      </div>
    );
  }

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Absen</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat jadwal hari ini.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const t = q.data;
  const akurasiMaks = t.aturan?.akurasiMaks ?? 100;
  const awalMenit = t.aturan?.awalMenit ?? 180;
  const pulangLewatMenit = t.aturan?.pulangLewatMenit ?? 180;
  const dekat = posisi ? lokasiTerdekat(posisi, t.lokasi) : null;
  const area = posisi ? statusArea(posisi, dekat, akurasiMaks) : null;
  const konteks = konteksBlok(t);
  const jamKerja = jamBlok(t.shift, konteks.kerja.blok);
  const jumlahBlok = t.shift !== false && t.shift !== null ? (t.shift.blok?.length ?? 0) : 0;
  const labelBlok = jumlahBlok >= 2 ? konteks.kerja.blok : 0;
  const pesanBlok = jumlahBlok < 2
    ? ''
    : konteks.kerja.selesai
      ? 'Semua blok shift hari ini sudah selesai.'
      : konteks.pasangan.masuk != null && konteks.pasangan.pulang == null
        ? `Blok ${konteks.kerja.blok} sedang berjalan.`
        : konteks.kerja.blok > 1
          ? `Blok ${konteks.kerja.blok - 1} selesai. Absen masuk untuk blok ${konteks.kerja.blok}.`
          : '';
  const tebakan = posisi && area
    ? tebakLuarKetentuan(arah, t, area, akurasiMaks, awalMenit, pulangLewatMenit, jamKerja, konteks.masuk)
    : null;
  const catatanWajib = tebakan !== null || perluCatatanUlang || gagalWajah >= 2;

  if (!t.wajahTerdaftar) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Absen</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Daftarkan wajah dulu sebelum absen.</p>
          <p className="mt-1 text-steel">Absen memakai cek wajah, jadi layar ini dikunci sampai wajah terdaftar.</p>
          <Button asChild className="mt-3 w-full">
            <TautanLayar ke="/daftar-wajah">Ke Daftar Wajah</TautanLayar>
          </Button>
        </Card>
      </div>
    );
  }

  const durasiMenit = konteks.masuk ? (Date.now() - konteks.masuk.waktu) / 60000 : null;
  const target = t.targetMenit ?? null;
  const pulangAwal = arah === 'PULANG' && durasiMenit !== null && target !== null && t.bolehPulang != null && durasiMenit < target;
  const kurangMenit = pulangAwal && target !== null && durasiMenit !== null ? Math.max(0, Math.round(target - durasiMenit)) : 0;

  const klikKirim = () => {
    if (pulangAwal) {
      setTanyaPulangAwal(true);
      return;
    }
    void eksekusiKirim();
  };

  const isiSatu = (
    <>
      <ToggleGroup
        aria-label="Arah absen"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[arah]}
        onSelectionChange={(k) => {
          const v = [...k][0];
          if (v === 'MASUK' || v === 'PULANG') setArah(v);
        }}
        className="grid grid-cols-2"
      >
        {(['MASUK', 'PULANG'] as const).map((a) => (
          <ToggleGroupItem key={a} id={a}>
            {a === 'MASUK' ? 'Absen Masuk' : 'Absen Pulang'}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <Peta
        saya={posisi ? { lat: posisi.lat, lng: posisi.lng, akurasi: posisi.akurasi } : undefined}
        denyut={mencariGps}
        lingkaran={t.lokasi
          .filter((l) => l.aktif && !(l.lat === 0 && l.lng === 0))
          .map((l) => ({ lat: l.lat, lng: l.lng, radius: l.radius, label: l.nama }))}
        kelasTinggi="h-[46dvh]"
        label="Peta lokasi absen"
      />
      <div aria-hidden className="h-[330px]" />

      <LembarBawah
        terbuka
        tutup={() => {}}
        judul="Lokasi absen"
        bisaDitutup={false}
        tinggi="ringkas-penuh"
        kontenPenuh={
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col text-sm">
              {t.lokasi
                .filter((l) => l.aktif && !(l.lat === 0 && l.lng === 0))
                .map((l) => {
                  const jarak = posisi ? Math.round(jarakMeter(posisi.lat, posisi.lng, l.lat, l.lng)) : null;
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-2 border-b border-hairline-soft py-1.5 text-ink">
                      <span>{l.nama} · radius {l.radius} m</span>
                      <span className="shrink-0 text-steel">{jarak === null ? 'jarak tak diketahui' : `${jarak} m`}</span>
                    </li>
                  );
                })}
            </ul>
            {t.lokasi.filter((l) => l.aktif && !(l.lat === 0 && l.lng === 0)).length === 0 && (
              <p className="text-sm text-steel">Belum ada lokasi absen terdaftar.</p>
            )}
            <Button onClick={() => pindah(2)} disabled={!posisi || mencariGps} className="w-full" aria-label="Lanjutkan ke foto wajah">
              Lanjutkan
            </Button>
          </div>
        }
      >
        <div role="status" aria-live="polite" className="flex flex-col gap-2 text-sm">
          {mencariGps && <p className="text-steel">Mencari lokasi terbaik (maks 15 detik)… pastikan GPS menyala.</p>}
          {gpsSalah !== '' && (
            <div className="flex flex-col gap-2">
              <p className="font-medium text-coral-dark">{gpsSalah}</p>
              <Button variant="outline" onClick={() => void ambilGps()} disabled={mencariGps}>
                Coba lagi
              </Button>
            </div>
          )}
          {posisi && area && (
            <div className="flex flex-col gap-1">
              <p className="font-medium text-ink">Lokasi ditemukan.</p>
              <p className="text-steel">
                {posisi.lat.toFixed(6)}, {posisi.lng.toFixed(6)} · akurasi ±{posisi.akurasi} m (batas ±{akurasiMaks} m)
              </p>
              <p className="text-steel">
                Diambil {Math.max(0, Math.round((Date.now() - posisi.diambilPada) / 1000))} dtk lalu, fix ≤60 dtk untuk dikirim.
              </p>
              <p className={area.dalam ? 'font-medium text-moss-dark' : 'font-medium text-coral-dark'}>
                {area.label}
              </p>
              {area.akurasiBuruk && (
                <p className="text-coral-dark">Akurasi buruk. Pindah ke tempat terbuka atau dekat jendela, lalu ambil ulang.</p>
              )}
              <Button variant="outline" onClick={() => void ambilGps()} disabled={mencariGps} className="w-full">
                {mencariGps ? 'Mencari…' : 'Ambil ulang lokasi'}
              </Button>
            </div>
          )}
          <Button onClick={() => pindah(2)} disabled={!posisi || mencariGps} className="w-full" aria-label="Lanjutkan ke foto wajah">
            Lanjutkan
          </Button>
          {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
        </div>
      </LembarBawah>
    </>
  );

  const isiDua = (
    <>
      {/* The stream stays mounted for the whole step: capture runs after
          submit, so unmounting on sibuk would kill it before jepret. */}
      <div className="relative">
        <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} />
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="aspect-[3/4] h-[72%] rounded-[50%] border-2 border-dashed border-white/90" />
          {hasil && <div key={hasil.punch.id} className="oval-cap" />}
        </div>
      </div>
      <p className="text-center text-sm text-steel">Posisikan wajah di dalam bingkai.</p>

      {!kameraSiap && <p role="status" className="text-sm text-steel">Menyiapkan kamera…</p>}

      {/* Spacer: the note + send bar below is fixed, so the last in-flow
          content needs room to scroll above it. */}
      <div aria-hidden className="h-[300px]" />

      {/* Fixed note + send bar above the crew bottom nav (--tinggi-nav).
          Same offset pattern as .lembar-dock; drawers (z-40) stay above it. */}
      <div className="fixed inset-x-0 bottom-[var(--tinggi-nav,0px)] z-30">
        <div className="mx-auto w-full max-w-xl border-t border-hairline bg-canvas/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div className="flex max-h-[42dvh] flex-col gap-2 overflow-y-auto">
            {tebakan && (
              <p role="note" className="rounded-2xl bg-teal-light p-3 text-sm font-medium text-ink">
                Di luar ketentuan ({tebakan.label}). Catatan wajib diisi.
              </p>
            )}

            <Label>
              {catatanWajib ? `Catatan (wajib${tebakan ? `: ${tebakan.label}` : ''})` : 'Catatan (opsional)'}
              <Textarea
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                onFocus={(e) => e.target.scrollIntoView({ block: 'nearest' })}
                rows={2}
                placeholder="Contoh: dinas luar"
              />
            </Label>

            {peringatanWajah !== '' && <p key={peringatanWajah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{peringatanWajah}</p>}
            {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
            {tahap !== '' && <p role="status" className="memuat-pudar text-sm text-steel">{tahap}</p>}

            {perluCatatanUlang && payload ? (
              <Button onClick={() => void kirimUlang()} disabled={sibuk || !kameraSiap} className="w-full">
                {sibuk && <span aria-hidden className="spinner" />}
                {sibuk ? 'Mengirim…' : 'Kirim ulang'}
              </Button>
            ) : (
              <Button onClick={klikKirim} disabled={sibuk || !kameraSiap} className="w-full">
                {sibuk && <span aria-hidden className="spinner" />}
                {sibuk ? 'Mengirim…' : 'Kirim'}
              </Button>
            )}
            {gagalWajah >= 2 && payload && (
              <Button variant="outline" onClick={() => setTanyaAjukan(true)} disabled={sibuk} className="w-full">
                Ajukan ke atasan
              </Button>
            )}
          </div>
        </div>
      </div>

      <LembarBawah terbuka={tanyaPulangAwal} tutup={() => setTanyaPulangAwal(false)} judul="Pulang lebih awal?">
        {target !== null && t.bolehPulang != null && (
          <div className="flex flex-col gap-3">
            <p id="pulang-awal-rinci" className="text-sm text-steel">
              Belum {formatTarget(target)}, kurang {formatKurang(kurangMenit)}, boleh pulang {t.bolehPulang}. Tetap Absen Pulang?
            </p>
            <p className="text-sm text-steel">Target dari Jadwal Roster, lalu durasi per orang, lalu default.</p>
            <p className="text-sm text-steel">Pulang awal mengurangi nilai Ketepatan, tidak mengurangi uang makan.</p>
            <div className="flex gap-2" aria-describedby="pulang-awal-rinci">
              <Button
                autoFocus
                onClick={() => {
                  setTanyaPulangAwal(false);
                  void eksekusiKirim();
                }}
                className="flex-1"
              >
                Tetap Absen Pulang
              </Button>
              <Button variant="outline" onClick={() => setTanyaPulangAwal(false)} className="flex-1">
                Batal
              </Button>
            </div>
          </div>
        )}
      </LembarBawah>

      <LembarBawah terbuka={tanyaAjukan} tutup={() => setTanyaAjukan(false)} judul="Ajukan ke atasan">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-steel">
            Wajah tidak cocok, jadi absen masuk antrean HR. Catatan wajib diisi sebelum dikirim.
          </p>
          {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
          <div className="flex gap-2">
            <Button autoFocus onClick={() => void ajukanKeAtasan()} disabled={sibuk} className="flex-1">
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Mengirim…' : 'Kirim pengajuan'}
            </Button>
            <Button variant="outline" onClick={() => setTanyaAjukan(false)} className="flex-1">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      <LembarHasilAbsen
        arah={hasil?.punch.arah ?? arah}
        hasil={hasil}
        gagal={gagalKirim}
        shift={labelShift(t.shift, hasil?.punch.blok ?? labelBlok)}
        lokasi={hasil ? labelLokasiHasil(hasil.punch, t.lokasi) : ''}
        selesai={() => navigate('/', { replace: true })}
        cobaLagi={() => setGagalKirim('')}
        bisaKirimUlang={payload !== null && !hasil}
        kirimUlangSibuk={sibuk}
        onKirimUlang={() => void kirimUlang()}
      />
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[32px] bg-primary px-6 pb-6 pt-4 text-on-primary">
        <div className="flex items-center gap-2">
          {langkah === 2 ? (
            <Button variant="ghost" size="icon" onClick={() => pindah(1)} aria-label="Kembali ke langkah lokasi" className={KELAS_IKON_GELAP}>
              <ArrowLeft size={20} aria-hidden />
            </Button>
          ) : (
            <Button asChild variant="ghost" size="icon" className={cn(KELAS_IKON_GELAP, 'text-xl')}>
              <TautanLayar ke="/" arah="kiri" label="Kembali ke beranda">
                <span aria-hidden>‹</span>
              </TautanLayar>
            </Button>
          )}
          <div className="flex-1 text-center">
            <h1 className="text-lg font-medium tracking-tight">{judul}</h1>
            <p className="text-xs text-on-dark-muted">
              Langkah <span key={langkah} className="langkah-angka">{langkah}</span> dari 2
            </p>
          </div>
          {langkah === 1 ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void ambilGps()}
              disabled={mencariGps}
              aria-label="Perbarui lokasi"
              className={cn(KELAS_IKON_GELAP, 'data-disabled:text-on-dark-muted')}
            >
              <ArrowClockwise size={20} aria-hidden className={mencariGps ? 'berputar' : undefined} />
            </Button>
          ) : (
            <span aria-hidden className="min-w-11" />
          )}
        </div>
        <p className="mt-3 rounded-full bg-on-primary px-4 py-2 text-center text-sm font-medium text-primary">{labelShift(t.shift, labelBlok)}</p>
        {pesanBlok !== '' && <p className="mt-2 text-center text-xs text-on-dark-muted">{pesanBlok}</p>}
      </div>

      {langkah === 1 && (
        <div className={pernahPindah ? `langkah-masuk-${arahGerak}` : undefined}>
          {isiSatu}
        </div>
      )}
      {langkahKeluar !== null && (
        <div aria-hidden="true" inert={true} className={`langkah-keluar langkah-keluar-${arahGerak}`}>
          {langkahKeluar === 1 ? isiSatu : isiDua}
        </div>
      )}

      {langkah === 2 && (
        <div className={pernahPindah ? `langkah-masuk-${arahGerak}` : undefined}>
          {isiDua}
        </div>
      )}
    </div>
  );
}
