import { useEffect, useRef, useState } from 'react';
import { Clock, Fingerprint, MapPin, Plus, Target, Trash, Users } from '@phosphor-icons/react';
import { pesanError, type DurasiKerja, type FaceRow, type HrisSettings, type TodayResponse } from '@laksamana/api';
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
import { StatusAsync } from '../../komponen/StatusAsync';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { AturanRoster } from './Roster';

type Kat = 'masuk' | 'pulang' | 'lokasi' | 'wajah' | 'pengingat' | null;

// Keys the old server never learned. A validation_failed naming one of
// these retries with the legacy subset of the same category only.
const KUNCI_BARU = new Set(['akurasiMaks', 'pulangLewatMenit', 'durasiKerja']);

const LABEL_KUNCI: Record<string, string> = {
  awalMenit: 'Buka awal',
  toleransiTelat: 'Toleransi telat',
  tanpaShiftBoleh: 'Absen tanpa shift',
  pulangLewatMenit: 'Batas pulang lewat',
  durasiKerja: 'Durasi kerja',
  akurasiMaks: 'Batas akurasi GPS',
  wajahAmbang: 'Ambang wajah',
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

function jamMenit(menit: number): string {
  const hari = Math.floor(menit / 1440);
  const jam = Math.floor((menit % 1440) / 60);
  const sisa = menit % 60;
  return `${hari > 0 ? `+${hari} hari · ` : ''}${String(jam).padStart(2, '0')}.${String(sisa).padStart(2, '0')}`;
}

function menitDariJam(jam: string): number | null {
  const cocok = /^([0-2]\d):([0-5]\d)$/.exec(jam);
  if (!cocok || Number(cocok[1]) > 23) return null;
  return Number(cocok[1]) * 60 + Number(cocok[2]);
}

function labelDurasi(menit: number): string {
  const jam = Math.floor(menit / 60);
  const sisa = menit % 60;
  if (jam === 0) return `${sisa} menit`;
  return sisa === 0 ? `${jam} jam` : `${jam} jam ${sisa} menit`;
}

function SimulasiAturan({ toleransi, batasLewat, durasiCadangan, tanpaShiftBoleh, bukaAwal }: {
  toleransi: number;
  batasLewat: number;
  durasiCadangan: number;
  tanpaShiftBoleh: boolean;
  bukaAwal: number;
}) {
  const [bentuk, setBentuk] = useState<'biasa' | 'split'>('biasa');
  const [sumberJam, setSumberJam] = useState<'ROSTER' | 'BAWAAN' | 'TANPA'>('ROSTER');
  const [masuk, setMasuk] = useState('09:20');
  const [pulang, setPulang] = useState('19:00');
  const [adaOverride, setAdaOverride] = useState(false);
  const [durasiOrangSim, setDurasiOrangSim] = useState('8:00');
  const [awalMenit, setAwalMenit] = useState(String(bukaAwal));
  const [shiftBiasa, setShiftBiasa] = useState({ mulai: '09:00', selesai: '19:00' });
  const [blokSplit, setBlokSplit] = useState([{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }]);
  const [lintasHari, setLintasHari] = useState(false);

  const blok = bentuk === 'split'
    ? blokSplit
    : [shiftBiasa];
  const datangMenit = menitDariJam(masuk);
  const pulangMenit = menitDariJam(pulang);
  const awal = bulat(awalMenit);
  const awalEfektif = dalamBatas(awal, 0, 1440) ? awal : null;
  const validRentang = blok.every((b, i) => {
    const mulai = menitDariJam(b.mulai);
    const selesai = menitDariJam(b.selesai);
    if (mulai === null || selesai === null || mulai === selesai) return false;
    return i === blok.length - 1 || selesai > mulai && selesai <= menitDariJam(blok[i + 1]!.mulai)!;
  });
  const validJam = datangMenit !== null && pulangMenit !== null && validRentang;
  const blokAktif = bentuk === 'split' && datangMenit !== null
    ? (() => {
      for (let i = 0; i < blok.length - 1; i++) {
        const akhir = menitDariJam(blok[i]!.selesai)!;
        const berikut = menitDariJam(blok[i + 1]!.mulai)!;
        if (datangMenit < Math.floor((akhir + berikut) / 2)) return i;
      }
      return blok.length - 1;
    })()
    : 0;
  const mulaiShift = sumberJam === 'TANPA' || !validJam ? null : blok[blokAktif] ?? null;
  const mulaiBlokMenit = mulaiShift ? menitDariJam(mulaiShift.mulai) : null;
  const selesaiBlokMenit = mulaiShift ? menitDariJam(mulaiShift.selesai) : null;
  const durasiBlok = mulaiBlokMenit === null || selesaiBlokMenit === null ? 0 : (selesaiBlokMenit - mulaiBlokMenit + 1440) % 1440;
  const durasiPribadi = jamMenitKeMenit(durasiOrangSim);
  const pakaiBlok = bentuk === 'split' && sumberJam !== 'TANPA';
  const durasiTarget = pakaiBlok
    ? durasiBlok
    : sumberJam === 'ROSTER' && durasiBlok > 0
    ? durasiBlok
      : sumberJam !== 'ROSTER' && adaOverride && durasiPribadi !== null
      ? durasiPribadi
      : sumberJam === 'BAWAAN' && durasiBlok > 0
        ? durasiBlok
        : durasiCadangan;
  const asal = adaOverride && durasiPribadi === null
    ? 'Durasi orang belum valid'
    : pakaiBlok
    ? sumberJam === 'ROSTER' ? 'Roster hari itu' : 'Shift bawaan'
    : sumberJam === 'ROSTER' && durasiBlok > 0
    ? 'Roster hari itu'
      : sumberJam !== 'ROSTER' && adaOverride && durasiPribadi !== null
      ? 'Durasi khusus per orang'
      : sumberJam === 'BAWAAN' && durasiBlok > 0
        ? 'Shift bawaan'
        : 'Durasi cadangan';
  const targetAbsolut = datangMenit === null || (sumberJam !== 'TANPA' && !validJam) || (adaOverride && durasiPribadi === null) ? null : datangMenit + durasiTarget;
  const pulangAbsolut = pulangMenit === null || datangMenit === null ? null : pulangMenit < datangMenit ? pulangMenit + 1440 : pulangMenit;
  const selisihPulang = pulangAbsolut === null || targetAbsolut === null ? null : pulangAbsolut - targetAbsolut;
  const telat = mulaiBlokMenit === null || datangMenit === null ? null : Math.max(0, datangMenit - mulaiBlokMenit - toleransi);
  const awalBlokAbsolut = mulaiBlokMenit === null || awalEfektif === null ? null : mulaiBlokMenit - awalEfektif;
  const windowMulai = awalBlokAbsolut !== null && datangMenit !== null && datangMenit < awalBlokAbsolut % 1440 ? awalBlokAbsolut + 1440 : awalBlokAbsolut;
  const datangAbsolut = datangMenit !== null && windowMulai !== null && datangMenit < windowMulai ? datangMenit + 1440 : datangMenit;
  const akhirBlokAbsolut = mulaiBlokMenit !== null && selesaiBlokMenit !== null ? mulaiBlokMenit + ((selesaiBlokMenit - mulaiBlokMenit + 1440) % 1440) : null;
  const dalamJendela = datangAbsolut !== null && windowMulai !== null && akhirBlokAbsolut !== null && datangAbsolut >= windowMulai && datangAbsolut <= akhirBlokAbsolut;
  const totalSplit = blok.reduce((total, b) => {
    const m = menitDariJam(b.mulai); const s = menitDariJam(b.selesai);
    return total + (m === null || s === null ? 0 : (s - m + 1440) % 1440);
  }, 0);

  return (
    <details open className="rounded-xl border border-hairline bg-canvas p-4">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-semibold text-ink">Coba aturan ini</span>
          <span className="rounded-full bg-surface px-2.5 py-1 text-xs text-steel">Simulasi lokal</span>
        </span>
        <span className="mt-1 block text-sm text-steel">Contoh jam di bawah hanya untuk simulasi, bukan jadwal produksi.</span>
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <Label>Bentuk jadwal
            <NativeSelect value={bentuk} onChange={(e) => setBentuk(e.target.value as 'biasa' | 'split')}>
              <option value="biasa">Satu rentang · contoh 09:00–19:00</option>
              <option value="split">Dua blok · contoh 11:00–15:00, 18:00–23:00</option>
            </NativeSelect>
          </Label>
          <Label>Sumber jam
            <NativeSelect value={sumberJam} onChange={(e) => setSumberJam(e.target.value as 'ROSTER' | 'BAWAAN' | 'TANPA')}>
              <option value="ROSTER">Roster hari itu</option>
              <option value="BAWAAN">Shift bawaan karyawan</option>
              <option value="TANPA">Tanpa jadwal dan shift bawaan</option>
            </NativeSelect>
          </Label>
          {bentuk === 'biasa' ? (
            <div className="grid grid-cols-2 gap-3">
              <Label>Mulai shift contoh<Input type="time" value={shiftBiasa.mulai} onChange={(e) => setShiftBiasa({ ...shiftBiasa, mulai: e.target.value })} /></Label>
              <Label>Selesai shift contoh<Input type="time" value={shiftBiasa.selesai} onChange={(e) => setShiftBiasa({ ...shiftBiasa, selesai: e.target.value })} /></Label>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {blokSplit.map((b, i) => <div className="grid grid-cols-2 gap-3" key={i}>
                <Label>Mulai blok {i + 1}<Input type="time" value={b.mulai} onChange={(e) => setBlokSplit(blokSplit.map((x, j) => j === i ? { ...x, mulai: e.target.value } : x))} /></Label>
                <Label>Selesai blok {i + 1}<Input type="time" value={b.selesai} onChange={(e) => setBlokSplit(blokSplit.map((x, j) => j === i ? { ...x, selesai: e.target.value } : x))} /></Label>
              </div>)}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Label>Absen masuk simulasi<Input type="time" value={masuk} onChange={(e) => setMasuk(e.target.value)} /></Label>
            <Label>Absen pulang simulasi<Input type="time" value={pulang} onChange={(e) => setPulang(e.target.value)} /></Label>
          <Label>Jendela buka awal (menit)<Input inputMode="numeric" value={awalMenit} onChange={(e) => setAwalMenit(e.target.value)} /></Label>
          {bentuk === 'biasa' && <Switch isSelected={lintasHari} onChange={(v) => {
            setLintasHari(v);
            setShiftBiasa(v ? { mulai: '21:00', selesai: '05:00' } : { mulai: '09:00', selesai: '19:00' });
            setMasuk(v ? '21:20' : '09:20');
            setPulang(v ? '06:30' : '19:00');
          }} className="items-start rounded-lg border border-hairline p-3">
            <span className="text-sm">Contoh shift melewati tengah malam</span>
          </Switch>}
          </div>
          <Switch isSelected={adaOverride} onChange={setAdaOverride} className="items-start rounded-lg border border-hairline p-3">
            <span className="text-sm">Ada override durasi per orang dalam simulasi</span>
          </Switch>
          {adaOverride && <Label>Durasi orang contoh<Input value={durasiOrangSim} onChange={(e) => setDurasiOrangSim(e.target.value)} /></Label>}
        </div>
        <div className="rounded-lg bg-surface p-4 text-sm">
          <p className="font-medium text-ink">Asal target: {asal}</p>
          {!validJam || datangMenit === null || pulangMenit === null ? <p role="status" className="mt-2 text-coral">Periksa jam masuk, pulang, dan rentang shift; jam harus terisi, berurutan, dan tidak bertumpuk.</p> : null}
          {adaOverride && durasiPribadi === null && <p role="status" className="mt-2 text-coral">Isi durasi orang dalam format jam:menit (minimal 1 jam).</p>}
          {!dalamBatas(awal, 0, 1440) && <p role="status" className="mt-2 text-coral">Jendela buka awal harus antara 0 dan 1440 menit.</p>}
          {sumberJam !== 'TANPA' && bentuk === 'split' && validJam && (
            <>
              <p className="mt-1 text-steel">Total kerja contoh {labelDurasi(totalSplit)} tanpa jeda. Setiap blok punya pasangan masuk dan pulang.</p>
              <ul className="mt-2 flex flex-col gap-1 text-steel">
                {blok.map((b, i) => {
                  const m = menitDariJam(b.mulai)!; const s = menitDariJam(b.selesai)!;
                  const d = (s - m + 1440) % 1440;
                  return <li key={i}>Blok {i + 1}: {labelDurasi(d)} kerja{blokAktif === i ? ` · dipilih dari absen masuk ${masuk}` : ''}</li>;
                })}
              </ul>
            </>
          )}
          {telat !== null && <p className="mt-2 text-steel">Telat setelah toleransi {toleransi} menit: {labelDurasi(telat)}.</p>}
          {sumberJam !== 'TANPA' && !dalamJendela && validJam && awalEfektif !== null && <p className="mt-2 rounded-lg bg-coral-light px-3 py-2 text-ink">Masuk di luar jendela blok aktif {awalEfektif} menit sebelum mulai sampai waktu selesai; bisa masuk pengecualian.</p>}
          {targetAbsolut !== null && <p className="mt-3 rounded-lg bg-teal-light px-3 py-2 font-medium text-ink">Target blok pulang {jamMenit(targetAbsolut)} · durasi {labelDurasi(durasiTarget)}</p>}
          <p className="mt-2 text-steel">
            {selisihPulang === null ? adaOverride && durasiPribadi === null ? 'Hasil belum dihitung karena durasi orang belum valid.' : sumberJam !== 'TANPA' && !validJam ? 'Hasil belum dihitung karena rentang shift atau jam masuk/pulang belum valid.' : 'Masukkan jam pulang yang valid untuk menghitung hasil.' : selisihPulang < 0
              ? `Pulang awal ${labelDurasi(Math.abs(selisihPulang))}; tetap dapat VALID.`
              : selisihPulang <= batasLewat
                ? `Target tercapai; masih dalam batas lewat ${padananMenit(batasLewat)}.`
                : `Melewati target + batas ${padananMenit(batasLewat)}; masuk pengecualian waktu.`}
          </p>
          {sumberJam === 'TANPA' && <p className="mt-2 text-steel">Kebijakan saat ini: absen tanpa shift {tanpaShiftBoleh ? 'diizinkan langsung' : 'masuk antrean HR'}.</p>}
        </div>
      </div>
    </details>
  );
}

// HR settings as six summaries with one category editor open at a time.
// Every save sends only its own keys ({data} partial); nested durasiKerja
// and wajahAmbang go as whole objects, roster goes to its own endpoint.
export function Pengaturan() {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const q = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const wajah = useQueryAman(['wajah-semua'], () => klien.get<FaceRow[]>('/hris/faces'));
  const [bagian, setBagian] = useState<'shift' | 'aturan' | 'gps'>('aturan');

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
      : editor === 'pulang'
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
    } else if (kat === 'pulang') {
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
    await simpanKategori('pulang', { pulangLewatMenit: lewat, durasiKerja: { default: def, orang: orangAktif } });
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

  const judulEditor =
    editor === 'masuk'
      ? 'Ubah jendela absen masuk'
      : editor === 'pulang'
        ? 'Ubah pulang dan durasi'
        : editor === 'lokasi'
          ? 'Ubah lokasi dan GPS'
          : editor === 'wajah'
            ? 'Ubah ambang wajah'
            : editor === 'pengingat'
              ? 'Ubah pengingat'
              : 'Ubah pengaturan';

  const kartu = (
    ikon: React.ReactNode,
    chip: string,
    judul: string,
    deskripsi: string,
    isi: React.ReactNode,
    kat: Exclude<Kat, null>,
  ) => (
    <section aria-label={judul} className={cn(cardVariants(), 'flex flex-col gap-3')}>
      <div className="flex items-center gap-2">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink ${chip}`}>{ikon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-medium tracking-tight text-ink">{judul}</h2>
          <p className="text-sm text-steel">{deskripsi}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => bukaEditor(kat)} disabled={!bolehTulis}>
          Ubah
        </Button>
      </div>
      {isi}
    </section>
  );

  const nilaiBox = (label: string, nilai: string) => (
    <div className="rounded-lg bg-surface px-3 py-2">
      <dt className="text-xs text-steel">{label}</dt>
      <dd className="text-sm font-medium text-ink">{nilai}</dd>
    </div>
  );

  return (
    <div className="flex max-w-3xl flex-col gap-4 xl:max-w-none">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Atur shift dan absensi dengan lebih jelas</h1>
        <p className="mt-1 text-sm text-steel">Lihat sumber jadwal dan pahami dampak aturan sebelum mengubahnya.
          {!bolehTulis && ' Hanya Admin HRIS yang bisa mengubah.'}
        </p>
      </div>
      {okHalaman !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{okHalaman}</p>}

      <div role="tablist" aria-label="Kelompok pengaturan absensi" className="flex gap-2 overflow-x-auto border-b border-hairline">
        {([
          ['shift', 'Shift & roster'], ['aturan', 'Aturan absensi'], ['gps', 'GPS & wajah'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={bagian === id}
            aria-controls={`panel-${id}`}
            tabIndex={bagian === id ? 0 : -1}
            onClick={() => setBagian(id)}
            onKeyDown={(e) => {
              const tab = e.currentTarget;
              const tabs = Array.from(tab.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
              const index = tabs.indexOf(tab);
              const next = e.key === 'ArrowRight' ? (index + 1) % tabs.length
                : e.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
                  : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
              if (next >= 0 && tabs[next]) {
                e.preventDefault();
                tabs[next]!.focus();
                const tujuan = tabs[next]!.getAttribute('aria-controls')?.replace('panel-', '');
                if (tujuan === 'shift' || tujuan === 'aturan' || tujuan === 'gps') setBagian(tujuan);
              }
            }}
            className={cn('min-h-11 shrink-0 border-b-2 px-3 text-sm font-medium', bagian === id ? 'border-brand-yellow text-ink' : 'border-transparent text-steel')}
          >{label}</button>
        ))}
      </div>

      {bagian === 'shift' && (
        <section id="panel-shift" role="tabpanel" aria-label="Shift dan roster" className="flex flex-col gap-4">
          <div className={cardVariants()}>
            <h2 className="text-lg font-medium text-ink">Tiga sumber jadwal</h2>
            <p className="mt-1 text-sm text-steel">Master shift menjelaskan jam kerja. Roster menempatkan shift pada tanggal tertentu. Shift bawaan karyawan menjadi sumber cadangan saat roster hari itu belum berisi sel.</p>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              <li><Link className="text-brand-blue underline" to="/kelola/shift">Buka master Shift</Link> · definisi satu rentang atau beberapa blok.</li>
              <li><Link className="text-brand-blue underline" to="/kelola/roster">Buka Roster</Link> · penempatan shift dan jenis tidak masuk per tanggal.</li>
              <li><Link className="text-brand-blue underline" to="/kelola/karyawan">Buka Karyawan</Link> · shift bawaan tiap kru.</li>
            </ul>
          </div>
          <div className="rounded-xl border border-hairline bg-surface p-4 text-sm text-ink">
            <p className="font-medium">Jenis tidak masuk</p>
            <p className="mt-1 text-steel">OFF, IZIN, CUTI, dan LAIN adalah pilihan eksplisit pada roster; sel roster kosong tetap dapat memakai shift bawaan saat absen.</p>
          </div>
          <AturanRoster />
        </section>
      )}

      {bagian === 'aturan' && (
        <section id="panel-aturan" role="tabpanel" aria-label="Aturan absensi" className="flex flex-col gap-4">
          <p className="rounded-lg border border-yellow-dark/20 bg-yellow-light px-3 py-2 text-sm text-ink">Jam shift menentukan jadwal. Aturan absensi menentukan cara jam masuk dan pulang dinilai.</p>
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
            <div className="flex flex-col gap-4">
          {kartu(
            <Clock size={20} weight="duotone" aria-hidden />,
            'bg-yellow-light',
            'Jendela absen masuk',
            'Kapan kru boleh menekan Absen Masuk.',
            <dl className="grid grid-cols-1 gap-2 text-sm md:grid-cols-2">
              {nilaiBox('Buka awal', `${s.awalMenit ?? 180} menit = ${padananMenit(Number(s.awalMenit ?? 180))}`)}
              {nilaiBox('Toleransi telat', `${s.toleransiTelat ?? 5} menit`)}
              <div className="rounded-lg bg-surface px-3 py-2 md:col-span-2">
                <dt className="text-xs text-steel">Absen tanpa shift</dt>
                <dd className="text-sm font-medium text-ink">{cek(s.tanpaShiftBoleh) ? 'ON' : 'OFF'}</dd>
              </div>
            </dl>,
            'masuk',
          )}

          {kartu(
            <Target size={20} weight="duotone" aria-hidden />,
            'bg-teal-light',
            'Pulang dan durasi kerja',
            'Kapan absen pulang dihitung cukup lama.',
            <>
              <dl className="grid grid-cols-1 gap-2 text-sm md:grid-cols-2">
                {nilaiBox('Batas pulang lewat', `${s.pulangLewatMenit ?? 180} menit`)}
                {nilaiBox('Durasi default', menitKeJamMenit(durasi.default ?? 540))}
              </dl>
              <p className="text-xs text-steel">
                Untuk shift biasa: roster → durasi per orang bila sumbernya bukan roster → shift bawaan → cadangan. Target pulang dihitung dari masuk aktual + durasi. Shift beberapa blok memakai durasi tiap blok dan mengabaikan override orang.
              </p>
              <details className="text-xs text-steel">
                <summary className="min-h-11 cursor-pointer py-2">Lihat durasi khusus per orang</summary>
                {Object.keys(durasi.orang ?? {}).length === 0
                  ? <p>Tidak ada override durasi per orang.</p>
                  : <ul>{Object.entries(durasi.orang ?? {}).map(([id, m]) => <li key={id}>{namaOrang(id)} · {menitKeJamMenit(m)}</li>)}</ul>}
              </details>
            </>,
            'pulang',
          )}
          {kartu(
            <Clock size={20} weight="duotone" aria-hidden />,
            'bg-coral-light',
            'Jika belum ada jadwal',
            'Sel kosong dan pilihan tidak masuk punya arti yang berbeda.',
            <p className="text-sm text-steel">Roster kosong masih dapat memakai shift bawaan. Tanpa roster dan tanpa shift bawaan, absen {cek(s.tanpaShiftBoleh) ? 'diizinkan tanpa jadwal' : 'masuk antrean HR'}.</p>,
            'masuk',
          )}
            </div>
            <SimulasiAturan
              toleransi={Number(s.toleransiTelat ?? 5)}
              batasLewat={Number(s.pulangLewatMenit ?? 180)}
              durasiCadangan={durasi.default ?? 540}
              tanpaShiftBoleh={cek(s.tanpaShiftBoleh)}
              bukaAwal={Number(s.awalMenit ?? 180)}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Button variant="outline" onClick={() => bukaEditor('pengingat')} disabled={!bolehTulis}>Ubah pengingat</Button>
            <Button variant="outline" onClick={() => bukaEditor('pulang')} disabled={!bolehTulis}>Durasi cadangan & pengecualian</Button>
          </div>
        </section>
      )}

      {bagian === 'gps' && (
        <section id="panel-gps" role="tabpanel" aria-label="GPS dan wajah" className="flex flex-col gap-4">
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {kartu(
            <MapPin size={20} weight="duotone" aria-hidden />,
            'bg-coral-light',
            'Lokasi dan GPS',
            'Di mana absen dianggap di dalam area.',
            <dl className="grid grid-cols-1 gap-2 text-sm">
              {nilaiBox('Batas akurasi GPS', `${s.akurasiMaks ?? 100} meter`)}
            </dl>,
            'lokasi',
          )}

          {kartu(
            <Fingerprint size={20} weight="duotone" aria-hidden />,
            'bg-rose-light',
            'Wajah',
            'Seberapa mirip wajah agar diterima sistem.',
            <dl className="grid grid-cols-1 gap-2 text-sm">
              {nilaiBox('Model aktif absensi', `sface-2021dec-int8 · ${metricWajahAktif}`)}
              {nilaiBox('Ambang efektif model aktif', String(ambangMap['sface-2021dec-int8']?.ambang ?? ambangDefault?.ambang ?? 0.637))}
              {nilaiBox('Ambang umum', String(ambangDefault?.ambang ?? 0.637))}
            </dl>,
            'wajah',
          )}
          </div>
          <p className="text-sm text-steel">Ambang khusus model aktif mengesampingkan ambang umum. Mengubah nilai umum tidak mengubah override model. Metric dan ambang model lain disimpan bersama tanpa diubah.</p>
          <details className="rounded-xl border border-hairline p-4 text-sm">
            <summary className="min-h-11 cursor-pointer font-medium">Pengaturan model lanjutan</summary>
            <p className="mt-2 text-steel">Ambang umum ({metricDefault}): {ambangDefault?.ambang ?? 0.637}. Model lain: {Object.keys(ambangMap).filter((k) => k !== 'default').join(', ') || 'belum ada override'}.</p>
            <Button className="mt-3" variant="outline" onClick={() => bukaEditor('wajah')} disabled={!bolehTulis}>Ubah ambang umum</Button>
          </details>
        </section>
      )}

      <LembarBawah
        pusat
        ukuran={editor === 'pulang' ? 'lebar' : 'ringkas'}
        sibuk={sibuk}
        terbuka={editor !== null}
        tutup={mintaTutup}
        judul={judulEditor}
      >
        {editor === 'masuk' && (
          <div className="flex flex-col gap-3">
            <Label>
              Buka awal absen masuk (menit)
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
                <span className="font-medium">Absen boleh tanpa shift</span>
                <span className="text-xs font-normal text-steel">
                  ON = kru tanpa jadwal tetap bisa absen (langsung tercatat). OFF = masuk antrean persetujuan HR.
                </span>
              </span>
            </Switch>
            <p className="rounded-lg border border-hairline bg-canvas px-3 py-2 text-xs text-steel">
              Pengaturan lama tutup akhir sudah tidak dipakai API dan tidak dikirim lagi.
            </p>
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

        {editor === 'pulang' && (
          <div className="flex flex-col gap-3">
            <Label className="max-w-md">
              Batas pulang lewat (menit)
              <Input type="number" min={0} max={720} value={dLewat} onChange={(e) => setDLewat(e.target.value)} />
              <span className="text-xs font-normal text-steel">Pulang lebih lama dari target + sekian menit dicatat di luar shift.</span>
            </Label>
            <Label className="max-w-md">
              Durasi default (jam:menit)
              <Input value={dDef} onChange={(e) => setDDef(e.target.value)} placeholder="9:00" inputMode="numeric" />
              <span className="text-xs font-normal text-steel">
                Target jam dari Masuk sampai Pulang bila jadwal dan aturan per orang tidak ada. Urutan: 1) Jadwal Roster
                hari itu, 2) Durasi per orang, 3) Default ini.
              </span>
            </Label>
            <div className="flex flex-col gap-2">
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
            </div>
            {salahEditor !== '' && (
              <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
                {salahEditor}
              </p>
            )}
            {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
            <div className="flex gap-2">
              <Button onClick={() => void simpanPulang()} disabled={sibuk} className="flex-1">
                {sibuk ? 'Menyimpan…' : 'Simpan kategori'}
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

        {editor === 'wajah' && (
          <div className="flex flex-col gap-3">
            <Label className="max-w-md">
              Ambang wajah ({metricEditor})
              <Input
                type="number"
                min={metricEditor === 'euclidean' ? 0 : 0.05}
                max={metricEditor === 'euclidean' ? 4 : 1}
                step={0.01}
                value={dWajah}
                onChange={(e) => setDWajah(e.target.value)}
              />
              <span className="text-xs font-normal text-steel">
                Naikkan bila wajah asli sering ditolak, turunkan bila orang lain lolos.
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
