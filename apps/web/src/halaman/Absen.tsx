import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowClockwise, ArrowLeft, CheckCircle, NotePencil, CaretRight, X } from '@phosphor-icons/react';
import {
  pesanError,
  type ArahKetukan,
  type LokasiAbsen,
  type PunchItem,
  type PunchResult,
  type SisaKemarin,
  type TodayResponse,
} from '@laksamana/api';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { cn } from '@/lib/utils';
import { ApiError } from '../lib/api';
import {
  blokKerja,
  cekWajah,
  jamBlok,
  keteranganPulang,
  kirimPayload,
  msBolehPulang,
  pasanganBlok,
  siapkanPayload,
  tautanTutup,
  teksHariSisa,
  type PasanganBlok,
  type PayloadAbsen,
} from '../lib/absen';
import { formatDurasi } from '../lib/durasi';
import { PeringatanBelumPulang } from '../komponen/PeringatanBelumPulang';
import { GalatSidik } from '../lib/sidik';
import { ambilPosisiTerbaik, FixBasiError, terkunciAbsen, type PosisiFix } from '../lib/lokasi';
import { getar } from '../lib/gerak';
import { KUNCI_TODAY, useToday } from '../lib/today';
import { adalahDw } from '../lib/akun-dw';
import { LembarBawah } from '../komponen/LembarBawah';
import { LembarHasilAbsen } from '../komponen/LembarHasilAbsen';
import { Peta } from '../komponen/Peta';
import { StatusAsync } from '../komponen/StatusAsync';
import { TautanLayar } from '../komponen/TautanLayar';
import { Kamera } from '../lib/wajah/Kamera';
import './Absen.css';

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
    if (!lokasi.aktif || (lokasi.lat === 0 && lokasi.lng === 0)) continue;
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

// Flexible shift (Office), clocking in: whether the clock is before the start
// or past the tolerance, where the work hours count from the clock-in.
function posisiFleksibel(t: TodayResponse, jam: { mulai: string } | null): 'awal' | 'lewat' | null {
  if (!t.shift || t.shift.libur !== 0 || !t.shift.fleksibel_menit || jam == null) return null;
  const mulai = keMenit(jam.mulai);
  if (mulai < 0) return null;
  const kini = menitKini();
  if (kini < mulai) return 'awal';
  return kini > mulai + (t.shift.toleransi ?? t.aturan?.toleransiTelat ?? 0) ? 'lewat' : null;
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
      if (posisiFleksibel(t, jam) === 'lewat') {
        return { label: `lewat jam masuk ${jam.mulai}, kerja dihitung ${formatDurasi(t.shift.fleksibel_menit ?? 0)} dari absen masuk` };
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
  const [arahGerak, setArahGerak] = useState<'maju' | 'mundur'>('maju');
  const [pernahPindah, setPernahPindah] = useState(false);
  // Last GPS fix that already triggered strict auto-advance. The key changes
  // with every fresh fix, so manual back navigation never loops.
  const autoLanjut = useRef<string | null>(null);
  const [posisi, setPosisi] = useState<PosisiFix | null>(null);
  const [gpsSalah, setGpsSalah] = useState('');
  const [mencariGps, setMencariGps] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [catatanTerbuka, setCatatanTerbuka] = useState(false);
  const [draftCatatan, setDraftCatatan] = useState('');
  const [salahCatatan, setSalahCatatan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tahap, setTahap] = useState('');
  const [salah, setSalah] = useState('');
  const [hasil, setHasil] = useState<PunchResult | null>(null);
  // A send that failed for no fixable reason (network, server): shown in the
  // result drawer with a failure icon instead of a line under the camera.
  const [gagalKirim, setGagalKirim] = useState('');
  // Set when the server answers 409 belum_pulang (stale Beranda data).
  const [belumPulang, setBelumPulang] = useState<{ sisa: SisaKemarin; pesan: string } | null>(null);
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

  const q = useToday();
  // A DW has no Beranda: "/" bounces it to the schedule, so it returns to its own Absen summary.
  const rumah = adalahDw(q.data) ? '/absen' : '/';
  const labelRumah = adalahDw(q.data) ? 'Kembali ke absen' : 'Kembali ke beranda';

  const pindah = (baru: 1 | 2) => {
    if (baru === langkah) return;
    setArahGerak(baru === 2 ? 'maju' : 'mundur');
    setPernahPindah(true);
    setKameraSiap(false);
    if (baru === 2) setSalah('');
    setLangkah(baru);
  };

  const bukaCatatan = () => {
    setDraftCatatan(alasan);
    setSalahCatatan('');
    setCatatanTerbuka(true);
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
    if (!terkunci && q.data?.wajahTerdaftar && langkah === 1 && !posisi && !mencariGps && gpsSalah === '') void ambilGps();
  });

  // A valid location opens the camera; exception notes still gate capture
  // and submission, not navigation to the photo step.
  // Empty or placeholder (0,0) site lists never auto-advance, so the info
  // screen stays visible. Offline also stays manual.
  useEffect(() => {
    if (langkah !== 1 || !posisi || mencariGps || !q.data) return;
    if (terkunci || !q.data.wajahTerdaftar) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const data = q.data;
    const terdaftar = data.lokasi.filter((l) => l.aktif && !(l.lat === 0 && l.lng === 0));
    if (terdaftar.length === 0) return;
    const dekatHitung = lokasiTerdekat(posisi, data.lokasi);
    if (!dekatHitung) return;
    const maksHitung = data.aturan?.akurasiMaks ?? 100;
    const areaHitung = statusArea(posisi, dekatHitung, maksHitung);
    if (!areaHitung.dalam || areaHitung.akurasiBuruk) return;
    const kunci = `${posisi.lat},${posisi.lng},${posisi.diambilPada},${arah}`;
    if (autoLanjut.current === kunci) return;
    autoLanjut.current = kunci;
    pindah(2);
  });

  // Haptic seal on the result moment: short tap for VALID, double tap for
  // the queue. The text is already in the DOM; vibration only underlines it.
  useEffect(() => {
    if (!hasil) return;
    getar(hasil.punch.status);
    // Beranda reads the same today query: refresh it so the new punch shows.
    void qc.invalidateQueries({ queryKey: KUNCI_TODAY });
  }, [hasil, qc]);

  const kembaliKeLokasi = (pesan: string) => {
    setPayload(null);
    setPerluCatatanUlang(false);
    setPosisi(null);
    setGpsSalah('');
    pindah(1);
    setSalah(pesan);
  };

  // 409 belum_pulang: remember the open date and show the same warning as the
  // lock, instead of a generic failure sheet. Returns true when handled.
  const tanganiBelumPulang = (e: unknown): boolean => {
    if (!(e instanceof ApiError) || e.code !== 'belum_pulang') return false;
    const d = (e.details ?? {}) as Partial<SisaKemarin>;
    setBelumPulang({
      sisa: {
        tanggal_kerja: String(d.tanggal_kerja ?? ''),
        arah: 'PULANG',
        blok: Number(d.blok ?? 1),
        masuk_jam: String(d.masuk_jam ?? ''),
        masuk_waktu: Number(d.masuk_waktu ?? 0),
        perlu_koreksi: d.perlu_koreksi === true,
      },
      pesan: e.message,
    });
    void qc.invalidateQueries({ queryKey: KUNCI_TODAY });
    return true;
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
        setSalah(`Di luar ketentuan (${tebakan.label}). Isi keterangan dulu.`);
        return;
      }
      setTahap('Memotret…');
      // Throws on no face, a non-live face, or an unreachable face service:
      // a punch never goes out without a face (owner, Dec 2026).
      const p = await siapkanPayload(videoRef.current, arah, alasan, posisi);
      setPayload(p);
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
        setPayload(null);
        if (e.kode === 'wajah_palsu') {
          setPeringatanWajah('Wajah belum terbaca asli. Hadap kamera langsung di tempat terang, jangan memakai foto atau layar, lalu foto ulang.');
        } else setSalah(e.message);
      } else if (e instanceof ApiError && e.code === 'wajah_tidak_terbaca') {
        setPayload(null);
        setPeringatanWajah(e.message);
      } else if (e instanceof ApiError && e.status === 422) {
        setPerluCatatanUlang(true);
        setSalah('Absen butuh keterangan. Isi keterangan lalu kirim ulang (tanpa foto ulang).');
      } else {
        if (!tanganiBelumPulang(e)) setGagalKirim(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mengirim absen.');
      }
    } finally {
      setSibuk(false);
      setTahap('');
    }
  };

  const kirimUlang = async () => {
    if (!payload) return;
    if (alasan.trim() === '') {
      setSalah('Isi keterangan dulu, lalu kirim ulang.');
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
        setSalah('Server masih menolak. Perbaiki keterangan lalu kirim ulang.');
      } else {
        if (!tanganiBelumPulang(e)) setGagalKirim(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mengirim absen.');
      }
    } finally {
      setSibuk(false);
    }
  };

  const ajukanKeAtasan = async () => {
    if (!payload) return;
    if (alasan.trim() === '') {
      setSalah('Pengajuan ke atasan wajib memakai keterangan. Isi keterangan dulu.');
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
        setSalah('Absen butuh keterangan. Perbaiki keterangan lalu kirim ulang.');
      } else {
        if (!tanganiBelumPulang(e)) setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mengirim absen.');
      }
    } finally {
      setSibuk(false);
    }
  };

  const kembaliBeranda = (
    <Button asChild variant="ghost" className="self-start">
      <TautanLayar ke={rumah} arah="kiri"><ArrowLeft size={18} aria-hidden />{labelRumah}</TautanLayar>
    </Button>
  );

  if (terkunci) {
    return (
      <div className="flex flex-1 flex-col gap-2 bg-surface p-4">
        {kembaliBeranda}
        <h1 className="judul-halaman text-ink">Absen</h1>
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Absen dikunci sampai aplikasi dipasang.</p>
          <p className="mt-1 text-steel">iPhone wajib jalan dari Layar Utama: Bagikan lalu Tambah ke Layar Utama, lalu buka lagi dari ikonnya.</p>
        </Card>
      </div>
    );
  }

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4 p-4">
        {kembaliBeranda}
        <h1 className="judul-halaman text-ink">Absen</h1>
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
  const sisaBuka = t.sisaKemarin ?? belumPulang?.sisa ?? null;
  const masukTerkunci = arah === 'MASUK' && sisaBuka != null;
  const akurasiMaks = t.aturan?.akurasiMaks ?? 100;
  const awalMenit = t.aturan?.awalMenit ?? 180;
  const pulangLewatMenit = t.aturan?.pulangLewatMenit ?? 180;
  const dekat = posisi ? lokasiTerdekat(posisi, t.lokasi) : null;
  const area = posisi ? statusArea(posisi, dekat, akurasiMaks) : null;
  const konteks = konteksBlok(t);
  const jamKerja = jamBlok(t.shift, konteks.kerja.blok);
  const jumlahBlok = t.shift !== false && t.shift !== null ? (t.shift.blok?.length ?? 0) : 0;
  const labelBlok = jumlahBlok >= 2 ? konteks.kerja.blok : 0;
  const jumlahDw = t.shift !== false && t.shift !== null && jumlahBlok < 2 ? (t.shift.jumlah ?? 1) : 1;
  const pesanDw = jumlahDw < 2
    ? ''
    : konteks.kerja.selesai
      ? 'Semua shift hari ini sudah selesai.'
      : konteks.pasangan.masuk != null && konteks.pasangan.pulang == null
        ? `Shift ${konteks.kerja.blok} dari ${jumlahDw} sedang berjalan.`
        : konteks.kerja.blok > 1
          ? `Shift ${konteks.kerja.blok - 1} selesai. Absen masuk untuk shift ${konteks.kerja.blok} dari ${jumlahDw}.`
          : `Hari ini ada ${jumlahDw} shift, absen masuk dan pulang untuk tiap shift.`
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
  const infoFleksibel = arah === 'MASUK' && t.shift && posisiFleksibel(t, jamKerja) === 'awal'
    ? `Datang lebih awal: kerja dihitung ${formatDurasi(t.shift.fleksibel_menit ?? 0)} dari absen masuk.`
    : '';
  const catatanWajib = tebakan !== null || perluCatatanUlang || gagalWajah >= 2;
  const perluIsi = catatanWajib && alasan.trim() === '';
  const pakaiFotoLama = perluCatatanUlang && payload !== null;
  // With the note saved only the photo is left, so the camera takes the whole
  // screen. A resend reuses the old photo and a locked punch needs its panel.
  const fotoPenuh = langkah === 2 && alasan.trim() !== '' && !pakaiFotoLama && !masukTerkunci;

  if (!t.wajahTerdaftar) {
    return (
      <div className="flex flex-1 flex-col gap-2 bg-surface p-4">
        {kembaliBeranda}
        <h1 className="judul-halaman text-ink">Absen</h1>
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

  // Early clock-out is measured against the goal itself (shift end when
  // scheduled), never against hours since MASUK.
  const tujuanMs = konteks.masuk ? msBolehPulang(konteks.masuk, t) : null;
  const pulangAwal = arah === 'PULANG' && tujuanMs !== null && t.bolehPulang != null && Date.now() < tujuanMs;
  const kurangMenit = pulangAwal && tujuanMs !== null ? Math.max(1, Math.ceil((tujuanMs - Date.now()) / 60000)) : 0;

  const klikKirim = () => {
    if (perluIsi) {
      bukaCatatan();
      return;
    }
    if (perluCatatanUlang && payload) {
      void kirimUlang();
      return;
    }
    if (pulangAwal) {
      setTanyaPulangAwal(true);
      return;
    }
    void eksekusiKirim();
  };

  const peringatanKunci = masukTerkunci && sisaBuka != null && (
    <PeringatanBelumPulang
      sisa={sisaBuka}
      pesan={t.sisaKemarin == null ? belumPulang?.pesan : undefined}
      aksi={sisaBuka.perlu_koreksi ? (
        <Button asChild className="mt-3 w-full">
          <TautanLayar ke={tautanTutup(sisaBuka)}><NotePencil size={18} aria-hidden />Isi jam pulang</TautanLayar>
        </Button>
      ) : (
        <Button className="mt-3 w-full" onClick={() => setArah('PULANG')}>Pindah ke Absen Pulang</Button>
      )}
    />
  );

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
        kelasTinggi="h-[36dvh] min-h-48"
        label="Peta lokasi absen"
      />
      <section aria-label="Lokasi absen" className="flex flex-col gap-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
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
                Akurasi lokasi ±{posisi.akurasi} m.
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
          {peringatanKunci}
          <Button variant="kuning" onClick={() => pindah(2)} disabled={masukTerkunci || !posisi || mencariGps} className="w-full whitespace-normal" aria-label="Lanjutkan ke foto wajah">
            {area && !area.dalam ? 'Lanjutkan dengan keterangan' : 'Lanjutkan ke foto wajah'}
          </Button>
          {salah !== '' && <p key={salah} role="alert" className="galat-masuk text-sm font-medium text-coral-dark">{salah}</p>}
        </div>
        {t.lokasi.some((l) => l.aktif && !(l.lat === 0 && l.lng === 0)) && <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium text-ink">Lihat lokasi terdaftar</summary>
          <ul className="flex flex-col text-sm">
            {t.lokasi.filter((l) => l.aktif && !(l.lat === 0 && l.lng === 0)).map((l) => {
              const jarak = posisi ? Math.round(jarakMeter(posisi.lat, posisi.lng, l.lat, l.lng)) : null;
              return (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline-soft py-2 text-ink">
                  <span>{l.nama} · radius {l.radius} m</span>
                  <span className="text-steel">{jarak === null ? 'Jarak belum diketahui' : `${jarak} m`}</span>
                </li>
              );
            })}
          </ul>
        </details>}
      </section>
    </>
  );

  const kelasPesan = fotoPenuh && 'rounded-xl bg-canvas p-3';
  const isiDua = (
    <>
      {/* The stream stays mounted for the whole step: capture runs after
          submit, so unmounting on sibuk would kill it before jepret. */}
      <div className="absen-pratinjau">
        <Kamera videoRef={videoRef} aktif onSiap={setKameraSiap} className="absolute inset-0 rounded-none" kelasVideo="h-full aspect-auto" />
        <div aria-hidden className="absen-bingkai pointer-events-none absolute inset-0 grid place-items-center">
          <div className="aspect-[3/4] h-[72%] max-w-[80%] rounded-[50%] border-2 border-dashed border-white/90" />
          {hasil && <div key={hasil.punch.id} className="oval-cap" />}
        </div>
      </div>
      <div className="absen-tindakan">
        {perluIsi ? (
          <p className="rounded-xl bg-yellow-light p-3 text-sm text-ink">
            <strong className="block font-medium">Isi keterangan dulu sebelum foto</strong>
            {tebakan?.label ?? 'Tulis alasannya agar absen dapat diperiksa.'}
          </p>
        ) : (
          <p role={!kameraSiap ? 'status' : undefined} className={cn('text-center text-xs', fotoPenuh ? 'text-white' : 'text-steel')}>
            {kameraSiap ? 'Posisikan wajah di dalam bingkai.' : 'Menyiapkan kamera…'}
          </p>
        )}
        {infoFleksibel !== '' && !catatanWajib && <p className="text-center text-sm text-ink">{infoFleksibel}</p>}
        {!perluIsi && (
          <Button variant="ghost" onClick={bukaCatatan} disabled={sibuk} className={cn('h-auto w-full justify-start gap-3 whitespace-normal px-2 py-2 text-left', fotoPenuh && 'bg-black/50 px-3 text-white hover:bg-black/70 data-disabled:text-white/70')} aria-haspopup="dialog">
            <NotePencil size={22} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{alasan.trim() ? 'Ubah keterangan' : 'Tambah keterangan (opsional)'}</span>
              {alasan.trim() !== '' && (
                <span className={cn('mt-0.5 break-words text-xs normal-case', fotoPenuh ? 'line-clamp-1 text-white/80' : 'line-clamp-2 text-steel')}>
                  {alasan.trim()}
                </span>
              )}
            </span>
            <CaretRight size={18} aria-hidden />
          </Button>
        )}
        {peringatanWajah !== '' && <p key={peringatanWajah} role="alert" className={cn('galat-masuk text-sm font-medium text-coral-dark', kelasPesan)}>{peringatanWajah}</p>}
        {salah !== '' && <p key={salah} role="alert" className={cn('galat-masuk text-sm font-medium text-coral-dark', kelasPesan)}>{salah}</p>}
        {peringatanKunci}
        {tahap !== '' && <p role="status" className={cn('memuat-pudar text-sm text-steel', kelasPesan)}>{tahap}</p>}

        <Button variant="kuning" onClick={klikKirim} disabled={masukTerkunci || sibuk || (!kameraSiap && !perluIsi && !pakaiFotoLama)} className="w-full whitespace-normal">
          {sibuk && <span aria-hidden className="spinner" />}
          {sibuk ? 'Mengirim…' : perluIsi ? 'Isi keterangan' : pakaiFotoLama ? 'Kirim ulang' : 'Foto & kirim absen'}
        </Button>
        {gagalWajah >= 2 && payload && (
          <Button variant="outline" onClick={() => alasan.trim() ? setTanyaAjukan(true) : bukaCatatan()} disabled={sibuk} className="w-full">
            Ajukan ke atasan
          </Button>
        )}
      </div>

      <LembarBawah terbuka={catatanTerbuka} tutup={() => setCatatanTerbuka(false)} judul="Keterangan absen">
        <div className="relative flex flex-col gap-3">
          <Button variant="ghost" size="icon" onClick={() => setCatatanTerbuka(false)} aria-label="Tutup keterangan" className="absolute -top-11 right-0">
            <X size={20} aria-hidden />
          </Button>
          {catatanWajib && (
            <p id="alasan-catatan" className="rounded-xl bg-yellow-light p-3 text-sm text-ink">
              <strong className="block font-medium">Keterangan wajib</strong>
              {tebakan?.label ?? 'Tulis alasannya agar absen dapat diperiksa.'}
            </p>
          )}
          <Label htmlFor="catatan-absen">Alasan {catatanWajib ? '(wajib)' : '(opsional)'}</Label>
          <Textarea
            id="catatan-absen"
            autoFocus
            value={draftCatatan}
            onChange={(e) => { setDraftCatatan(e.target.value); setSalahCatatan(''); }}
            onFocus={(e) => e.target.scrollIntoView?.({ block: 'nearest' })}
            aria-describedby={catatanWajib ? 'alasan-catatan' : undefined}
            aria-invalid={salahCatatan !== ''}
            rows={3}
            placeholder="Contoh: dinas luar"
          />
          {salahCatatan && <p role="alert" className="text-sm text-coral-dark">{salahCatatan}</p>}
          <Button variant="kuning" onClick={() => {
            if (catatanWajib && !draftCatatan.trim()) {
              setSalahCatatan('Isi keterangan dulu sebelum melanjutkan.');
              return;
            }
            setAlasan(draftCatatan.trim());
            setSalah('');
            setCatatanTerbuka(false);
          }}>Simpan keterangan</Button>
          <p className="text-center text-xs text-steel">{pakaiFotoLama ? 'Foto sebelumnya akan dipakai untuk kirim ulang.' : 'Setelah disimpan, layar kembali ke kamera untuk foto.'}</p>
        </div>
      </LembarBawah>

      <LembarBawah terbuka={tanyaPulangAwal} tutup={() => setTanyaPulangAwal(false)} judul="Pulang lebih awal?">
        {t.bolehPulang != null && (
          <div className="flex flex-col gap-3">
            <p id="pulang-awal-rinci" className="text-sm text-steel">
              Boleh pulang {t.bolehPulang}, masih kurang {formatKurang(kurangMenit)}. Tetap Absen Pulang?
            </p>
            <p className="text-sm text-steel">
              Patokannya {keteranganPulang(t)}.{t.targetAsal !== 'FLEKSIBEL' && ' Datang lebih awal tidak memajukan jam pulang.'}
            </p>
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
            Wajah tidak cocok, jadi absen masuk antrean HR. Keterangan wajib diisi sebelum dikirim.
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
        selesai={() => navigate(rumah, { replace: true })}
        cobaLagi={() => setGagalKirim('')}
        bisaKirimUlang={payload !== null && !hasil}
        kirimUlangSibuk={sibuk}
        onKirimUlang={() => void kirimUlang()}
      />
    </>
  );

  return (
    <div className={cn('absen-layar', fotoPenuh && 'absen-penuh')}>
      <div className="absen-kepala shrink-0 border-b border-hairline-soft bg-canvas px-4 pb-3 pt-[calc(8px+env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          {langkah === 2 ? (
            <Button variant="ghost" size="icon" onClick={() => pindah(1)} disabled={sibuk} aria-label="Kembali ke langkah lokasi" className={cn(fotoPenuh && 'text-white hover:bg-black/50 data-disabled:text-white/70')}>
              <ArrowLeft size={20} aria-hidden />
            </Button>
          ) : (
            <Button asChild variant="ghost" size="icon" className="text-xl">
              <TautanLayar ke={rumah} arah="kiri" label={labelRumah}>
                <span aria-hidden>‹</span>
              </TautanLayar>
            </Button>
          )}
          <div className="flex-1 text-center">
            <h1 className="text-lg font-medium tracking-tight">{judul}</h1>
            <p className={cn('text-xs', fotoPenuh ? 'text-white/80' : 'text-steel')}>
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
            >
              <ArrowClockwise size={20} aria-hidden className={mencariGps ? 'berputar' : undefined} />
            </Button>
          ) : (
            <span aria-hidden className="min-w-11" />
          )}
        </div>
        <div className="absen-rinci mt-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-ink">{labelShift(t.shift, labelBlok)}</p>
            <p className="text-xs text-steel">{t.tgl}</p>
          </div>
          {posisi && area?.dalam && dekat && (
            <p className="flex items-center gap-1 text-xs font-medium text-moss-dark"><CheckCircle size={16} aria-hidden />Lokasi sesuai</p>
          )}
        </div>
        {!fotoPenuh && (pesanBlok || pesanDw) !== '' && <p className="mt-2 text-xs text-steel">{pesanBlok || pesanDw}</p>}
        {!fotoPenuh && t.sisaKemarin != null && t.sisaKemarin.perlu_koreksi && arah === 'PULANG' && konteks.masuk == null && (
          <p role="status" className="mt-2 rounded-lg bg-surface-yellow px-3 py-2 text-xs text-ink">
            Absen pulang untuk {teksHariSisa(t.sisaKemarin)} (masuk {t.sisaKemarin.masuk_jam}) harus lewat koreksi absen dengan jam pulang yang sebenarnya.{' '}
            <TautanLayar ke={tautanTutup(t.sisaKemarin)} className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-2 flex w-fit`}>Isi jam pulang</TautanLayar>
          </p>
        )}
      </div>

      {langkah === 1 && (
        <div className={cn('flex flex-col gap-3 px-4 pt-3', pernahPindah && `langkah-masuk-${arahGerak}`)}>
          {isiSatu}
        </div>
      )}
      {langkah === 2 && (
        <div className={cn('absen-foto', pernahPindah && `langkah-masuk-${arahGerak}`)}>
          {isiDua}
        </div>
      )}
    </div>
  );
}
