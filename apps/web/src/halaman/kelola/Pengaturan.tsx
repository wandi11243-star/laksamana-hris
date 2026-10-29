import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarX,
  Clock,
  MapPin,
  PencilLine,
  Plus,
  SignIn,
  SignOut,
  Smiley,
  Trash,
  Users,
} from '@phosphor-icons/react';
import { pesanError, type DurasiKerja, type FaceRow, type HrisSettings } from '@laksamana/api';
import { Link } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Switch } from '@/komponen/ui/switch';
import { cn } from '@/lib/utils';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { StatusAsync } from '../../komponen/StatusAsync';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { AturanRoster } from './roster/AturanRoster';

type Kat = 'masuk' | 'pulang' | 'durasi' | 'lokasi' | 'wajah' | 'pengingat' | 'koreksi' | null;

// Keys the old server never learned. A validation_failed naming one of
// these retries with the legacy subset of the same category only.
const KUNCI_BARU = new Set(['akurasiMaks', 'pulangLewatMenit', 'durasiKerja', 'koreksiMaksHari']);

const LABEL_KUNCI: Record<string, string> = {
  awalMenit: 'Buka awal',
  toleransiTelat: 'Toleransi telat',
  tanpaShiftBoleh: 'Absen tanpa shift',
  pulangLewatMenit: 'Batas pulang lewat',
  durasiKerja: 'Durasi kerja',
  akurasiMaks: 'Batas akurasi GPS',
  wajahAmbang: 'Ambang wajah',
  koreksiMaksHari: 'Batas koreksi absensi',
  perhatianTelatMenit: 'Pengingat belum masuk',
  perhatianPulangMenit: 'Pengingat belum pulang',
};

function cek(v: unknown): boolean {
  return v === true;
}

function bacaDurasi(v: unknown): DurasiKerja {
  if (typeof v !== 'object' || v === null) return {};
  const d = v as { default?: unknown; orang?: unknown };
  const orang: Record<string, number> = {};
  if (typeof d.orang === 'object' && d.orang !== null) {
    for (const [k, m] of Object.entries(d.orang as Record<string, unknown>)) {
      if (typeof m === 'number' && Number.isFinite(m)) orang[k] = m;
    }
  }
  return { default: typeof d.default === 'number' ? d.default : undefined, orang };
}

type AmbangMap = Record<string, { metric: string; ambang: number }>;

function bacaAmbang(v: unknown): AmbangMap {
  if (typeof v !== 'object' || v === null) return {};
  const keluar: AmbangMap = {};
  for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
    if (typeof d !== 'object' || d === null) continue;
    const r = d as { metric?: unknown; ambang?: unknown };
    if (typeof r.ambang !== 'number' || !Number.isFinite(r.ambang)) continue;
    keluar[k] = { metric: r.metric === 'euclidean' ? 'euclidean' : 'cosine', ambang: r.ambang };
  }
  return keluar;
}

function menitKeJamMenit(m: number): string {
  return `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;
}

// P0-2: "180 menit = 3 jam" next to every minute setting, so HR never has
// to divide by 60 in their head.
function padananMenit(menit: number): string {
  if (!Number.isFinite(menit)) return '';
  const m = Math.round(menit);
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} jam` : `${h} jam ${r} mnt`;
}

// "9:00" to 540; null when the shape is wrong or outside 60-1440.
function jamMenitKeMenit(s: string): number | null {
  const cocok = /^(\d{1,3}):([0-5]\d)$/.exec(s.trim());
  if (!cocok) return null;
  const v = Number(cocok[1]) * 60 + Number(cocok[2]);
  return v >= 60 && v <= 1440 ? v : null;
}

function bulat(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}

function dalamBatas(n: number | null, min: number, max: number): n is number {
  return n !== null && n >= min && n <= max;
}

// Attendance rules are summarized as questions; editors retain the validated save flows.
// Every save sends only its own keys ({data} partial); nested durasiKerja
// and wajahAmbang go as whole objects, roster goes to its own endpoint.
export function Pengaturan() {
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const q = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const wajah = useQueryAman(['wajah-semua'], () => klien.get<FaceRow[]>('/hris/faces'));

  const [editor, setEditor] = useState<Kat>(null);
  const [salahEditor, setSalahEditor] = useState('');
  const [okHalaman, setOkHalaman] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const galatRef = useRef<HTMLParagraphElement | null>(null);

  // Category drafts live here, seeded on open from the server snapshot.
  // Refetch while open never overwrites them; Batal discards them.
  const [dAwal, setDAwal] = useState('');
  const [dToler, setDToler] = useState('');
  const [dTanpa, setDTanpa] = useState(false);
  const [sMasuk, setSMasuk] = useState({ awal: '', toler: '', tanpa: false });

  const [dLewat, setDLewat] = useState('');
  const [dDef, setDDef] = useState('9:00');
  const [orang, setOrang] = useState<Record<string, number> | null>(null);
  const [orangPilih, setOrangPilih] = useState('');
  const [orangDurasi, setOrangDurasi] = useState('9:00');
  const [sPulang, setSPulang] = useState({ lewat: '', def: '9:00', orang: {} as Record<string, number> });

  const [dAkur, setDAkur] = useState('');
  const [sLokasi, setSLokasi] = useState('');

  const [dWajah, setDWajah] = useState('');
  const [sWajah, setSWajah] = useState('');
  const [sAmbangMap, setSAmbangMap] = useState<AmbangMap>({});

  const [dTelat, setDTelat] = useState('');
  const [dPulangIngat, setDPulangIngat] = useState('');
  const [sIngat, setSIngat] = useState({ telat: '', pulang: '' });
  const [dKoreksi, setDKoreksi] = useState('');
  const [sKoreksi, setSKoreksi] = useState('');


  useEffect(() => {
    if (salahEditor !== '') galatRef.current?.focus();
  }, [salahEditor]);

  const tutupAsli = () => {
    setEditor(null);
    setSalahEditor('');
  };

  const kotor =
    editor === 'masuk'
      ? dAwal !== sMasuk.awal || dToler !== sMasuk.toler || dTanpa !== sMasuk.tanpa
      : editor === 'pulang' || editor === 'durasi'
        ? dLewat !== sPulang.lewat ||
          dDef !== sPulang.def ||
          JSON.stringify(Object.entries(orang ?? sPulang.orang).sort()) !==
            JSON.stringify(Object.entries(sPulang.orang).sort()) ||
          orangPilih !== '' ||
          orangDurasi !== '9:00'
        : editor === 'lokasi'
          ? dAkur !== sLokasi
          : editor === 'wajah'
            ? dWajah !== sWajah
            : editor === 'pengingat'
              ? dTelat !== sIngat.telat || dPulangIngat !== sIngat.pulang
              : editor === 'koreksi'
                ? dKoreksi !== sKoreksi
              : false;
  const cegah = useTanyaBuang(editor !== null, kotor, sibuk, tutupAsli);
  // Single guard state shared with the hook-driven close paths.
  const mintaTutup = cegah.mintaTutup;
  const konfirmasiBuang = mintaTutup;

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengaturan</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat pengaturan.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const s = q.data;
  const ambangMap = bacaAmbang(s.wajahAmbang);
  const ambangDefault = ambangMap.default;
  const durasi = bacaDurasi(s.durasiKerja);
  const orangAktif = orang ?? sPulang.orang;
  const metricDefault = ambangDefault?.metric ?? 'cosine';
  const metricWajahAktif = ambangMap['sface-2021dec-int8']?.metric ?? metricDefault;
  const metricEditor = sAmbangMap.default?.metric ?? 'cosine';

  const namaOrang = (id: string): string => wajah.data?.find((w) => w.user_id === id)?.nama ?? id;
  const opsiOrang = (wajah.data ?? []).map((w) => ({ kunci: w.user_id, label: `${w.nama} (${w.user_id})` }));
  for (const id of Object.keys(orangAktif)) {
    if (!opsiOrang.some((o) => o.kunci === id)) opsiOrang.push({ kunci: id, label: id });
  }

  const bukaEditor = (kat: Exclude<Kat, null>) => {
    setSalahEditor('');
    if (kat === 'masuk') {
      const awal = String(s.awalMenit ?? 180);
      const toler = String(s.toleransiTelat ?? 5);
      const tanpa = cek(s.tanpaShiftBoleh);
      setDAwal(awal);
      setDToler(toler);
      setDTanpa(tanpa);
      setSMasuk({ awal, toler, tanpa });
    } else if (kat === 'pulang' || kat === 'durasi') {
      const lewat = String(s.pulangLewatMenit ?? 180);
      const def = menitKeJamMenit(durasi.default ?? 540);
      setDLewat(lewat);
      setDDef(def);
      setOrang(null);
      setOrangPilih('');
      setOrangDurasi('9:00');
      setSPulang({ lewat, def, orang: { ...(durasi.orang ?? {}) } });
    } else if (kat === 'lokasi') {
      const akur = String(s.akurasiMaks ?? 100);
      setDAkur(akur);
      setSLokasi(akur);
    } else if (kat === 'wajah') {
      const a = String(ambangDefault?.ambang ?? 0.637);
      setDWajah(a);
      setSWajah(a);
      setSAmbangMap(ambangMap);
    } else if (kat === 'koreksi') {
      const hari = String(s.koreksiMaksHari ?? 7);
      setDKoreksi(hari);
      setSKoreksi(hari);
    } else {
      const telat = String(s.perhatianTelatMenit ?? 15);
      const pulang = String(s.perhatianPulangMenit ?? 60);
      setDTelat(telat);
      setDPulangIngat(pulang);
      setSIngat({ telat, pulang });
    }
    setEditor(kat);
  };

  const tambahOrang = () => {
    const menit = jamMenitKeMenit(orangDurasi);
    if (orangPilih === '' || menit === null) {
      setSalahEditor('Pilih orang dan isi durasi format jam:menit, contoh 9:00.');
      return;
    }
    setSalahEditor('');
    setOrang({ ...orangAktif, [orangPilih]: menit });
    setOrangPilih('');
  };

  const hapusOrang = (id: string) => {
    const salin = { ...orangAktif };
    delete salin[id];
    setOrang(salin);
  };

  // Partial save of one category. Unknown-key failures on old servers retry
  // with the legacy subset of the same category only; a category whose
  // whole payload is unsupported stays open with an honest message.
  const simpanKategori = async (kat: Exclude<Kat, null>, payload: Record<string, unknown>) => {
    setSibuk(true);
    setSalahEditor('');
    try {
      await klien.put('/hris/settings', { data: payload });
      tutupAsli();
      setOkHalaman('Pengaturan tersimpan.');
      void q.refetch();
    } catch (e) {
      if (
        e instanceof ApiError &&
        e.code === 'validation_failed' &&
        /tidak dikenal/.test(e.message) &&
        Object.keys(payload).some((k) => KUNCI_BARU.has(k))
      ) {
        const lawas: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(payload)) {
          if (!KUNCI_BARU.has(k)) lawas[k] = v;
        }
        const hilang = Object.keys(payload)
          .filter((k) => KUNCI_BARU.has(k))
          .map((k) => LABEL_KUNCI[k] ?? k);
        if (Object.keys(lawas).length === 0) {
          setSalahEditor(
            `Tidak tersimpan di server lama: ${hilang.join(', ')}. Nilai draft tetap ada, coba lagi setelah server diperbarui.`,
          );
          return;
        }
        try {
          await klien.put('/hris/settings', { data: lawas });
          tutupAsli();
          setOkHalaman(`Tersimpan sebagian (server lama): ${hilang.join(', ')} tidak tersimpan.`);
          void q.refetch();
          return;
        } catch {
          // Fall through to the generic message below.
        }
      }
      setSalahEditor(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanMasuk = async () => {
    const awal = bulat(dAwal);
    const toler = bulat(dToler);
    if (!dalamBatas(awal, 0, 720)) {
      setSalahEditor('Buka awal harus angka bulat 0-720 menit.');
      return;
    }
    if (!dalamBatas(toler, 0, 120)) {
      setSalahEditor('Toleransi telat harus angka bulat 0-120 menit.');
      return;
    }
    await simpanKategori('masuk', { awalMenit: awal, toleransiTelat: toler, tanpaShiftBoleh: dTanpa });
  };

  const simpanPulang = async () => {
    const lewat = bulat(dLewat);
    if (!dalamBatas(lewat, 0, 720)) {
      setSalahEditor('Batas pulang lewat harus angka bulat 0-720 menit.');
      return;
    }
    await simpanKategori('pulang', { pulangLewatMenit: lewat });
  };

  const simpanDurasi = async () => {
    const def = jamMenitKeMenit(dDef);
    if (def === null) {
      setSalahEditor('Durasi default wajib format jam:menit (60-1440 menit), contoh 9:00.');
      return;
    }
    for (const [id, m] of Object.entries(orangAktif)) {
      if (!Number.isInteger(m) || m < 60 || m > 1440) {
        setSalahEditor(`Durasi ${namaOrang(id)} harus 60-1440 menit.`);
        return;
      }
    }
    await simpanKategori('durasi', { durasiKerja: { default: def, orang: orangAktif } });
  };

  const simpanLokasi = async () => {
    const akur = bulat(dAkur);
    if (!dalamBatas(akur, 10, 1000)) {
      setSalahEditor('Batas akurasi GPS harus angka bulat 10-1000 meter.');
      return;
    }
    await simpanKategori('lokasi', { akurasiMaks: akur });
  };

  const simpanWajah = async () => {
    const ambang = Number(dWajah);
    // Validate against the metric actually edited; never silently convert
    // euclidean to cosine when only the ambang changes.
    if (metricEditor === 'euclidean') {
      if (!(ambang > 0 && ambang <= 4)) {
        setSalahEditor('Ambang euclidean harus lebih dari 0 sampai 4.');
        return;
      }
    } else if (!(ambang >= 0.05 && ambang <= 1)) {
      setSalahEditor('Ambang cosine harus 0,05 sampai 1.');
      return;
    }
    const peta: AmbangMap = { ...sAmbangMap };
    peta.default = { metric: metricEditor, ambang };
    if (Object.keys(peta).length === 0) {
      setSalahEditor('Ambang wajah tidak boleh kosong.');
      return;
    }
    await simpanKategori('wajah', { wajahAmbang: peta });
  };

  const simpanIngat = async () => {
    const telat = bulat(dTelat);
    const pulang = bulat(dPulangIngat);
    if (!dalamBatas(telat, 5, 240)) {
      setSalahEditor('Pengingat belum masuk harus angka bulat 5-240 menit.');
      return;
    }
    if (!dalamBatas(pulang, 5, 720)) {
      setSalahEditor('Pengingat belum pulang harus angka bulat 5-720 menit.');
      return;
    }
    await simpanKategori('pengingat', { perhatianTelatMenit: telat, perhatianPulangMenit: pulang });
  };

  const simpanKoreksi = async () => {
    const hari = bulat(dKoreksi);
    if (!dalamBatas(hari, 1, 31)) {
      setSalahEditor('Batas koreksi harus angka bulat 1-31 hari.');
      return;
    }
    await simpanKategori('koreksi', { koreksiMaksHari: hari });
  };

  const judulEditor =
    editor === 'masuk'
      ? 'Ubah jendela absen masuk'
      : editor === 'pulang'
        ? 'Ubah batas pulang lewat'
        : editor === 'durasi'
          ? 'Ubah durasi kerja cadangan'
        : editor === 'lokasi'
          ? 'Ubah lokasi dan GPS'
          : editor === 'wajah'
            ? 'Ubah kemiripan wajah'
            : editor === 'pengingat'
              ? 'Ubah pengingat'
                : editor === 'koreksi'
                  ? 'Ubah batas koreksi'
              : 'Ubah pengaturan';

  const nilaiBox = (label: string, nilai: string) => (
    <div className="rounded-lg bg-surface px-3 py-2">
      <dt className="text-xs text-steel">{label}</dt>
      <dd className="text-sm font-medium text-ink">{nilai}</dd>
    </div>
  );

  return (
    <div className="flex max-w-3xl flex-col gap-4 xl:max-w-none">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengaturan absensi</h1>
        <p className="mt-1 text-sm text-steel">Atur waktu absen dan aturan peninjauan untuk kru.
          {!bolehTulis && ' Hanya Admin HRIS yang bisa mengubah.'}
        </p>
      </div>
      {okHalaman !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{okHalaman}</p>}
      {!bolehTulis && <p className="rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-steel">Hanya Admin HRIS yang bisa mengubah aturan.</p>}
      <p className="rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-steel">Jadwal resmi mengikuti sel roster. Sel kosong berarti tidak terjadwal. Absen masuk antrean HR.</p>

      <div className="flex flex-col gap-3">
        {(() => {
          const awal = Number(s.awalMenit ?? 180);
          const toler = Number(s.toleransiTelat ?? 5);
          const buka = ((14 * 60 - awal) % 1440 + 1440) % 1440;
          const ambangTelat = (14 * 60 + toler) % 1440;
          const selesai = 23 * 60;
          const batasPulang = selesai + Number(s.pulangLewatMenit ?? 180);
          const labelJam = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}${m >= 1440 ? ' besok' : ''}`;
          // Timelines illustrate one example shift (14:00–23:00); the caption
          // says so, so HR never mistakes the example hours for fixed rules.
          // Every card also states when a saved value takes effect.
          const garis = (poin: { waktu: string; label: string }[], contoh = 'Contoh untuk shift 14:00–23:00; jam menyesuaikan shift tiap kru.') => <>
            <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">{poin.map((p) => <li key={p.label} className="border-t-2 border-hairline-strong pt-2"><span className="block font-semibold text-ink">{p.waktu}</span><span className="text-sm text-steel">{p.label}</span></li>)}</ol>
            <p className="mt-1 text-xs text-steel">{contoh}</p>
          </>;
          const EFEK = 'Berlaku mulai disimpan; tidak mengubah catatan yang sudah ada.';
          // Topic icons mark each card at a glance (sign in/out for the work
          // window, a bell for reminders); titles stay questions because the
          // page reads as "when/how" answers for non-technical HR.
          const ikonTopik = (tint: string, ikon: React.ReactNode) => (
            <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tint} text-ink`}>{ikon}</span>
          );
          const kartuPertanyaan = (tint: string, ikon: React.ReactNode, judul: string, jawab: React.ReactNode, isi: React.ReactNode, kat: Exclude<Kat, null>, ekstra?: React.ReactNode, efek = EFEK) => (
            <section className={cn(cardVariants(), 'grid gap-4 xl:grid-cols-[minmax(14rem,0.85fr)_minmax(0,1.5fr)_auto] xl:items-center')}>
              <div>
                <div className="flex items-center gap-2">{ikonTopik(tint, ikon)}<h2 className="text-lg font-semibold tracking-tight text-ink">{judul}</h2></div>
                <p className="mt-1 text-sm text-steel">{jawab}</p>
                <p className="mt-1 text-xs text-steel">{efek}</p>
                {ekstra}
              </div>
              <div className="min-w-0">{isi}</div>
              <div className="flex flex-col items-start gap-1"><Button variant="outline" onClick={() => bukaEditor(kat)} disabled={!bolehTulis}>Ubah</Button>{!bolehTulis && <span className="text-xs text-steel">Khusus Admin HRIS</span>}</div>
            </section>
          );
          return <>
            {kartuPertanyaan('bg-teal-light', <SignIn size={20} weight="duotone" aria-hidden />, 'Kapan kru boleh absen masuk?', <>Mulai {awal} menit ({padananMenit(awal)}) sebelum shift. Telat setelah toleransi {toler} menit.</>, garis([{ waktu: labelJam(buka), label: 'Boleh masuk' }, { waktu: '14:00', label: 'Mulai shift' }, { waktu: labelJam(ambangTelat), label: 'Batas toleransi' }, { waktu: labelJam(ambangTelat + 1), label: 'Mulai dihitung telat' }]), 'masuk')}
            {kartuPertanyaan('bg-yellow-light', <SignOut size={20} weight="duotone" aria-hidden />, 'Kapan dihitung pulang cepat?', <>Pulang sebelum 23:00 ditandai pulang cepat. Lewat {padananMenit(Number(s.pulangLewatMenit ?? 180))} setelah selesai masuk antrean HR.</>, garis([{ waktu: '14:00', label: 'Mulai shift' }, { waktu: '23:00', label: 'Selesai shift' }, { waktu: labelJam(batasPulang), label: 'Batas pulang lewat' }, { waktu: labelJam(batasPulang + 1), label: 'Masuk antrean' }]), 'pulang', <span className="mt-1 block text-xs text-steel">Datang lebih awal tidak memajukan jam pulang.</span>)}
            {kartuPertanyaan('bg-rose-light', <CalendarX size={20} weight="duotone" aria-hidden />, 'Bagaimana jika kru absen tanpa jadwal?', <>Sel kosong berarti tidak terjadwal. Absen tanpa jadwal {cek(s.tanpaShiftBoleh) ? 'diizinkan' : 'masuk antrean HR'}.</>, <div className="rounded-lg bg-surface p-3 text-sm text-ink">{cek(s.tanpaShiftBoleh) ? 'Boleh absen tanpa jadwal' : 'Absen tanpa jadwal masuk antrean HR'}<span className="mt-1 block text-steel">Shift bawaan hanya untuk staf nonshift dan kantor.</span></div>, 'masuk')}
            {kartuPertanyaan('bg-surface-pricing', <PencilLine size={20} weight="duotone" aria-hidden />, 'Berapa hari kru boleh mengajukan koreksi absen?', <>{Number(s.koreksiMaksHari ?? 7)} hari ke belakang. Periode yang sudah dikunci tidak bisa dikoreksi.</>, <div className="flex flex-wrap items-center gap-3 text-sm"><span className="font-medium text-ink">Hari ini</span><span className="h-px min-w-12 flex-1 bg-hairline-strong"/><span className="font-medium text-ink">{Number(s.koreksiMaksHari ?? 7)} hari sebelumnya</span></div>, 'koreksi', <Link className="mt-1 inline-block min-h-11 py-2 text-sm text-brand-blue underline" to="/kelola/uang-makan">Lihat periode terkunci di Uang makan</Link>)}
            {kartuPertanyaan('bg-sky-light', <MapPin size={20} weight="duotone" aria-hidden />, 'Seberapa ketat GPS?', <>Titik GPS yang akurasinya lebih buruk dari {s.akurasiMaks ?? 100} meter masuk antrean HR.</>, garis([{ waktu: `Di bawah ${s.akurasiMaks ?? 100} m`, label: 'Diterima bila di area' }, { waktu: `${s.akurasiMaks ?? 100} m`, label: 'Batas tersimpan' }, { waktu: `Di atas ${s.akurasiMaks ?? 100} m`, label: 'Masuk antrean' }], 'Makin kecil angkanya, makin ketat. Nilai awal 100 meter.'), 'lokasi', <Link className="mt-1 inline-block min-h-11 py-2 text-sm text-brand-blue underline" to="/kelola/lokasi">Atur radius lokasi</Link>)}
            {kartuPertanyaan('bg-yellow-light', <Bell size={20} weight="duotone" aria-hidden />, 'Kapan kru diingatkan?', <>Belum masuk: {padananMenit(Number(s.perhatianTelatMenit ?? 15))} setelah mulai. Belum pulang: {padananMenit(Number(s.perhatianPulangMenit ?? 60))} setelah selesai.</>, garis([{ waktu: '14:00', label: 'Mulai shift' }, { waktu: labelJam(14 * 60 + Number(s.perhatianTelatMenit ?? 15)), label: 'Ingatkan masuk' }, { waktu: '23:00', label: 'Selesai shift' }, { waktu: labelJam(23 * 60 + Number(s.perhatianPulangMenit ?? 60)), label: 'Ingatkan pulang' }]), 'pengingat')}
            <section className={cn(cardVariants(), 'grid gap-4 xl:grid-cols-[minmax(14rem,0.85fr)_minmax(0,1.5fr)_auto] xl:items-center')}>
              <div>
                <div className="flex items-center gap-2">{ikonTopik('bg-coral-light', <Clock size={20} weight="duotone" aria-hidden />)}<h2 className="text-lg font-semibold tracking-tight text-ink">Berapa jam dihitung bila absen tanpa jadwal?</h2></div>
                <p className="mt-1 text-sm text-steel">Dipakai saat absen tanpa jadwal diizinkan, atau sebagai durasi khusus staf nonshift.</p>
                <p className="mt-1 text-xs text-steel">{EFEK}</p>
              </div>
              <div className="min-w-0">
                <p className="text-sm text-ink">Default {menitKeJamMenit(durasi.default ?? 540)}.</p>
                {Object.keys(durasi.orang ?? {}).length === 0
                  ? <p className="text-sm text-steel">Belum ada durasi khusus per orang.</p>
                  : <ul className="mt-1 text-sm text-steel">{Object.entries(durasi.orang ?? {}).map(([id, menit]) => <li key={id}>{namaOrang(id)} · {menitKeJamMenit(menit)}</li>)}</ul>}
              </div>
              <div className="flex flex-col items-start gap-1"><Button variant="outline" onClick={() => bukaEditor('durasi')} disabled={!bolehTulis}>Ubah durasi</Button>{!bolehTulis && <span className="text-xs text-steel">Khusus Admin HRIS</span>}</div>
            </section>
            <AturanRoster />
            <PengaturanMulaiRoster nilai={Number(s.rosterHariMulai ?? 20)} bolehTulis={bolehTulis} />
            <details className="rounded-xl border border-hairline bg-canvas p-4">
              <summary className="min-h-11 cursor-pointer font-semibold text-ink">Pengaturan teknis</summary>
              <div className="mt-3 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2">{ikonTopik('bg-teal-light', <Smiley size={20} weight="duotone" aria-hidden />)}<div><h2 className="font-medium text-ink">Seberapa mirip wajah agar dikenali?</h2><p className="text-sm text-steel">Hanya ubah bila ada masalah wajah: wajah asli sering ditolak, atau orang lain lolos.</p></div></div>
                  <Button variant="outline" onClick={() => bukaEditor('wajah')} disabled={!bolehTulis}>Ubah</Button>
                </div>
                <dl className="grid gap-2 text-sm md:grid-cols-3">{nilaiBox('Skor minimal', `${ambangMap['sface-2021dec-int8']?.ambang ?? ambangDefault?.ambang ?? 0.637} dari 1`)}{nilaiBox('Model aktif', 'sface-2021dec-int8')}{nilaiBox('Cara hitung', metricWajahAktif)}</dl>
              </div>
            </details>
          </>;
        })()}
      </div>

      <LembarBawah
        pusat
        ukuran={editor === 'pulang' || editor === 'durasi' ? 'lebar' : 'ringkas'}
        sibuk={sibuk}
        terbuka={editor !== null}
        tutup={mintaTutup}
        judul={judulEditor}
      >
        {editor === 'masuk' && (
          <div className="flex flex-col gap-3">
            <Label>
              Boleh absen mulai (menit sebelum shift)
              <Input type="number" min={0} max={720} value={dAwal} onChange={(e) => setDAwal(e.target.value)} />
              <span className="text-xs font-normal text-steel">
                Saat ini: {dAwal} menit = {padananMenit(Number(dAwal))}. Contoh 180 = 3 jam lebih awal.
              </span>
            </Label>
            <Label>
              Toleransi telat (menit)
              <Input type="number" min={0} max={120} value={dToler} onChange={(e) => setDToler(e.target.value)} />
              <span className="text-xs font-normal text-steel">Lewat sekian menit tetap tercatat, tapi ditandai telat.</span>
            </Label>
            <Switch
              isSelected={dTanpa}
              onChange={setDTanpa}
              className="items-start rounded-lg border border-hairline bg-canvas p-3"
            >
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">Boleh absen tanpa jadwal shift</span>
                <span className="text-xs font-normal text-steel">
                  Nyala = kru tanpa jadwal tetap bisa absen (langsung tercatat). Mati = masuk antrean persetujuan HR.
                </span>
              </span>
            </Switch>
            {salahEditor !== '' && (
              <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
                {salahEditor}
              </p>
            )}
            {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
            <div className="flex gap-2">
              <Button onClick={() => void simpanMasuk()} disabled={sibuk} className="flex-1">
                {sibuk ? 'Menyimpan…' : 'Simpan kategori'}
              </Button>
              <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk}>
                Batal
              </Button>
            </div>
          </div>
        )}

        {(editor === 'pulang' || editor === 'durasi') && (
          <div className="flex flex-col gap-3">
            {editor === 'pulang' && <Label className="max-w-md">
              Batas pulang lewat (menit)
              <Input type="number" min={0} max={720} value={dLewat} onChange={(e) => setDLewat(e.target.value)} />
              <span className="text-xs font-normal text-steel">Lewat waktu selesai shift + batas ini, absen pulang masuk antrean HR.</span>
            </Label>}
            {editor === 'durasi' && <Label className="max-w-md">
              Durasi default (jam:menit)
              <Input value={dDef} onChange={(e) => setDDef(e.target.value)} placeholder="9:00" inputMode="numeric" />
              <span className="text-xs font-normal text-steel">
                Dipakai hanya bila absen tanpa jadwal diizinkan, atau sebagai durasi khusus staf nonshift.
              </span>
            </Label>}
            {editor === 'durasi' && <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-canvas text-steel">
                  <Users size={18} weight="duotone" aria-hidden />
                </span>
                <h3 className="text-sm font-medium text-ink">Durasi per orang</h3>
              </div>
              {Object.keys(orangAktif).length === 0 ? (
                <p role="status" className="text-sm text-steel">Belum ada durasi khusus. Semua kru memakai durasi default.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {Object.entries(orangAktif).map(([id, menit]) => (
                    <li key={id} className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm text-ink">
                      <span>{namaOrang(id)} · {menitKeJamMenit(menit)}</span>
                      <Button variant="outline" size="sm" onClick={() => hapusOrang(id)} aria-label={`Hapus durasi ${namaOrang(id)}`} className="gap-1">
                        <Trash size={16} weight="duotone" aria-hidden />
                        Hapus
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_140px_auto]">
                <Label>
                  Orang
                  <NativeSelect value={orangPilih} onChange={(e) => setOrangPilih(e.target.value)} aria-label="Pilih orang">
                    <option value="">Pilih orang</option>
                    {opsiOrang.map((o) => (
                      <option key={o.kunci} value={o.kunci}>{o.label}</option>
                    ))}
                  </NativeSelect>
                </Label>
                <Label>
                  Durasi
                  <Input value={orangDurasi} onChange={(e) => setOrangDurasi(e.target.value)} placeholder="9:00" inputMode="numeric" aria-label="Durasi orang" />
                </Label>
                <Button variant="outline" onClick={tambahOrang} className="gap-1 self-end">
                  <Plus size={16} weight="duotone" aria-hidden />
                  Tambah
                </Button>
              </div>
              {wajah.isError && <p className="text-xs text-steel">Daftar orang tidak termuat, isi manual tetap tersimpan.</p>}
            </div>}
            {salahEditor !== '' && (
              <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
                {salahEditor}
              </p>
            )}
            {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
            <div className="flex gap-2">
              <Button onClick={() => void (editor === 'durasi' ? simpanDurasi() : simpanPulang())} disabled={sibuk} className="flex-1">
                {sibuk ? 'Menyimpan…' : editor === 'durasi' ? 'Simpan durasi' : 'Simpan kategori'}
              </Button>
              <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk}>
                Batal
              </Button>
            </div>
          </div>
        )}

        {editor === 'lokasi' && (
          <div className="flex flex-col gap-3">
            <Label>
              Batas akurasi GPS (meter)
              <Input type="number" min={10} max={1000} value={dAkur} onChange={(e) => setDAkur(e.target.value)} />
              <span className="text-xs font-normal text-steel">Tolak titik GPS bila akurasinya lebih besar dari angka ini. Acuan 100.</span>
            </Label>
            {salahEditor !== '' && (
              <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
                {salahEditor}
              </p>
            )}
            {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
            <div className="flex gap-2">
              <Button onClick={() => void simpanLokasi()} disabled={sibuk} className="flex-1">
                {sibuk ? 'Menyimpan…' : 'Simpan kategori'}
              </Button>
              <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk}>
                Batal
              </Button>
            </div>
          </div>
        )}

        {editor === 'koreksi' && (
          <div className="flex flex-col gap-3">
            <Label>Batas pengajuan koreksi (hari)
              <Input type="number" min={1} max={31} value={dKoreksi} onChange={(e) => setDKoreksi(e.target.value)} />
            </Label>
            <p className="text-sm text-steel">Periode yang sudah dikunci di Uang makan tidak bisa dikoreksi.</p>
            {salahEditor !== '' && <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">{salahEditor}</p>}
            {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
            <div className="flex gap-2"><Button onClick={() => void simpanKoreksi()} disabled={sibuk} className="flex-1">{sibuk ? 'Menyimpan…' : 'Simpan batas koreksi'}</Button><Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk}>Batal</Button></div>
          </div>
        )}

        {editor === 'wajah' && (
          <div className="flex flex-col gap-3">
            <Label className="max-w-md">
              Skor kemiripan minimal ({metricEditor})
              <Input
                type="number"
                min={metricEditor === 'euclidean' ? 0 : 0.05}
                max={metricEditor === 'euclidean' ? 4 : 1}
                step={0.01}
                value={dWajah}
                onChange={(e) => setDWajah(e.target.value)}
              />
              <span className="text-xs font-normal text-steel">
                0,64 berarti kemiripan 64%. Naikkan bila wajah asli sering ditolak, turunkan bila orang lain lolos.
                Model lain ({Object.keys(sAmbangMap).filter((k) => k !== 'default').join(', ') || 'tidak ada'}) tetap
                dipertahankan dengan metric masing-masing.
              </span>
            </Label>
            {salahEditor !== '' && (
              <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
                {salahEditor}
              </p>
            )}
            {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
            <div className="flex gap-2">
              <Button onClick={() => void simpanWajah()} disabled={sibuk} className="flex-1">
                {sibuk ? 'Menyimpan…' : 'Simpan kategori'}
              </Button>
              <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk}>
                Batal
              </Button>
            </div>
          </div>
        )}

        {editor === 'pengingat' && (
          <div className="flex flex-col gap-3">
            <Label>
              Ingatkan belum masuk (menit)
              <Input type="number" min={5} max={240} value={dTelat} onChange={(e) => setDTelat(e.target.value)} />
              <span className="text-xs font-normal text-steel">Ingatkan bila kru belum Absen Masuk sekian menit setelah jam mulai.</span>
            </Label>
            <Label>
              Ingatkan belum pulang (menit)
              <Input type="number" min={5} max={720} value={dPulangIngat} onChange={(e) => setDPulangIngat(e.target.value)} />
              <span className="text-xs font-normal text-steel">Ingatkan bila kru belum Absen Pulang sekian menit setelah boleh pulang.</span>
            </Label>
            {salahEditor !== '' && (
              <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
                {salahEditor}
              </p>
            )}
            {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
            <div className="flex gap-2">
              <Button onClick={() => void simpanIngat()} disabled={sibuk} className="flex-1">
                {sibuk ? 'Menyimpan…' : 'Simpan kategori'}
              </Button>
              <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk}>
                Batal
              </Button>
            </div>
          </div>
        )}
      </LembarBawah>
    </div>
  );
}

function PengaturanMulaiRoster({ nilai, bolehTulis }: { nilai: number; bolehTulis: boolean }) {
  const q = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const [hari, setHari] = useState(String(nilai));
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  useEffect(() => setHari(String(q.data?.rosterHariMulai ?? nilai)), [q.data?.rosterHariMulai, nilai]);
  const simpan = async () => {
    const n = bulat(hari);
    if (!dalamBatas(n, 1, 28)) {
      setPesan('Tanggal mulai harus angka bulat 1-28.');
      return;
    }
    setSibuk(true);
    setPesan('');
    try {
      await klien.put('/hris/settings', { data: { rosterHariMulai: n } });
      setPesan('Tanggal mulai roster tersimpan.');
      void q.refetch();
    } catch (e) {
      setPesan(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan tanggal mulai roster.');
    } finally {
      setSibuk(false);
    }
  };
  return (
    <section className={cn(cardVariants(), 'grid gap-4 xl:grid-cols-[minmax(14rem,0.85fr)_minmax(0,1.5fr)_auto] xl:items-center')}>
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">Mulai tanggal berapa kepala Divisi mengisi roster bulan depan?</h2>
        <p className="mt-1 text-sm text-steel">Tenggatnya selalu hari terakhir bulan itu. Kepala Divisi mendapat pengingat di Beranda, dan pengumuman otomatis terbit di tanggal ini.</p>
      </div>
      <Label className="max-w-28">
        Tanggal mulai
        <Input aria-label="Tanggal mulai roster" type="number" min={1} max={28} value={hari} onChange={(e) => setHari(e.target.value)} disabled={!bolehTulis} />
      </Label>
      <Button onClick={() => void simpan()} disabled={!bolehTulis || sibuk}>
        {sibuk ? 'Menyimpan…' : 'Simpan'}
      </Button>
      {pesan !== '' && <p role={pesan.includes('tersimpan') ? 'status' : 'alert'} className="text-sm text-steel xl:col-span-3">{pesan}</p>}
    </section>
  );
}
