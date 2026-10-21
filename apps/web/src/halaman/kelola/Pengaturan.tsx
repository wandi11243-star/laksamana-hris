import { useState } from 'react';
import { BellRinging, Clock, Fingerprint, MapPin, Plus, Target, Trash, Users } from '@phosphor-icons/react';
import { pesanError, type DurasiKerja, type FaceRow, type HrisSettings } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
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
import { AturanRoster } from './Roster';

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

const KUNCI_MENIT = new Set([
  'awalMenit',
  'toleransiTelat',
  'pulangLewatMenit',
  'perhatianTelatMenit',
  'perhatianPulangMenit',
]);

// "9:00" to 540; null when the shape is wrong or outside 60-1440.
function jamMenitKeMenit(s: string): number | null {
  const cocok = /^(\d{1,3}):([0-5]\d)$/.exec(s.trim());
  if (!cocok) return null;
  const v = Number(cocok[1]) * 60 + Number(cocok[2]);
  return v >= 60 && v <= 1440 ? v : null;
}

// HR settings: partial save via {data}. Unknown keys are refused by old
// servers, so a 422 retries with the legacy subset and says so.
export function Pengaturan() {
  const q = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const wajah = useQueryAman(['wajah-semua'], () => klien.get<FaceRow[]>('/hris/faces'));
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [cekbox, setCekbox] = useState<Record<string, boolean>>({});
  const [orang, setOrang] = useState<Record<string, number> | null>(null);
  const [orangPilih, setOrangPilih] = useState('');
  const [orangDurasi, setOrangDurasi] = useState('9:00');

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
  const ambang = (s.wajahAmbang as Record<string, { metric: string; ambang: number }> | undefined)?.default;
  const durasi = bacaDurasi(s.durasiKerja);
  const orangAktif = orang ?? durasi.orang ?? {};
  const nilai = (kunci: string, jauh: string): string => form[kunci] ?? String(s[kunci] ?? jauh);
  const nilaiCek = (kunci: string): boolean => cekbox[kunci] ?? cek(s[kunci]);

  const namaOrang = (id: string): string => wajah.data?.find((w) => w.user_id === id)?.nama ?? id;
  const opsiOrang = (wajah.data ?? []).map((w) => ({ kunci: w.user_id, label: `${w.nama} (${w.user_id})` }));
  for (const id of Object.keys(orangAktif)) {
    if (!opsiOrang.some((o) => o.kunci === id)) opsiOrang.push({ kunci: id, label: id });
  }

  const tambahOrang = () => {
    const menit = jamMenitKeMenit(orangDurasi);
    if (orangPilih === '' || menit === null) {
      setSalah('Pilih orang dan isi durasi format jam:menit, contoh 9:00.');
      return;
    }
    setSalah('');
    setOrang({ ...orangAktif, [orangPilih]: menit });
    setOrangPilih('');
  };

  const hapusOrang = (id: string) => {
    const salin = { ...orangAktif };
    delete salin[id];
    setOrang(salin);
  };

  const simpan = async () => {
    const durasiDefault = jamMenitKeMenit(form.durasiDefault ?? menitKeJamMenit(durasi.default ?? 540));
    if (durasiDefault === null) {
      setSalah('Durasi default wajib format jam:menit (60-1440 menit), contoh 9:00.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    const baru = {
      akurasiMaks: Number(nilai('akurasiMaks', '100')),
      pulangLewatMenit: Number(nilai('pulangLewatMenit', '180')),
      durasiKerja: { default: durasiDefault, orang: orangAktif },
    };
    const lama = {
      awalMenit: Number(nilai('awalMenit', '180')),
      akhirMenit: Number(nilai('akhirMenit', '180')),
      toleransiTelat: Number(nilai('toleransiTelat', '5')),
      perhatianTelatMenit: Number(nilai('perhatianTelatMenit', '15')),
      perhatianPulangMenit: Number(nilai('perhatianPulangMenit', '60')),
      tanpaShiftBoleh: nilaiCek('tanpaShiftBoleh'),
      wajahAmbang: {
        ...((s.wajahAmbang as Record<string, unknown> | undefined) ?? {}),
        default: { metric: 'cosine', ambang: Number(form.wajahAmbang ?? ambang?.ambang ?? 0.637) },
      },
    };
    try {
      await klien.put('/hris/settings', { data: { ...lama, ...baru } });
      setForm({});
      setCekbox({});
      setOrang(null);
      setOk('Pengaturan tersimpan.');
      void q.refetch();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'validation_failed') {
        try {
          await klien.put('/hris/settings', { data: lama });
          setForm({});
          setCekbox({});
          setOk('Pengaturan tersimpan (server lama: akurasi, pulang lewat, dan durasi tidak tersimpan).');
          void q.refetch();
          return;
        } catch {
          // Fall through to the generic message below.
        }
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  // Unsaved-change state drives the sticky save bar: any pending edit in
  // the draft fields, switches, or the per-person duration list counts.
  const adaPerubahan =
    Object.keys(form).length > 0 || Object.keys(cekbox).length > 0 || orang !== null;

  const bidang = (kunci: string, label: string, min: number, max: number, deskripsi?: string, badge?: string) => (
    <Label>
      <span className="flex flex-wrap items-center gap-2">
        {label}
        {badge && <Badge variant="tunggu">{badge}</Badge>}
      </span>
      <Input
        type="number"
        min={min}
        max={max}
        value={nilai(kunci, '')}
        onChange={(e) => setForm((f) => ({ ...f, [kunci]: e.target.value }))}
      />
      {KUNCI_MENIT.has(kunci) && Number.isFinite(Number(nilai(kunci, ''))) && (
        <span className="text-xs font-medium text-ink">
          Saat ini: {nilai(kunci, '')} menit = {padananMenit(Number(nilai(kunci, '')))}.
        </span>
      )}
      {deskripsi && <span className="text-xs font-normal text-steel">{deskripsi}</span>}
    </Label>
  );

  const saklar = (kunci: string, label: string, deskripsi?: string) => (
    <Switch
      isSelected={nilaiCek(kunci)}
      onChange={(v) => setCekbox((c) => ({ ...c, [kunci]: v }))}
      className="items-start rounded-lg border border-hairline bg-canvas p-3"
    >
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        {deskripsi && <span className="text-xs font-normal text-steel">{deskripsi}</span>}
      </span>
    </Switch>
  );

  const kepalaKartu = (Ikon: typeof Clock, judul: string, deskripsi: string, chip: string) => (
    <div className="flex items-center gap-2">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink ${chip}`}>
        <Ikon size={20} weight="duotone" aria-hidden />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-medium tracking-tight text-ink">{judul}</h2>
        <p className="text-sm text-steel">{deskripsi}</p>
      </div>
    </div>
  );

  // Section index: one line of anchors at the top so a long page stays
  // navigable without scrolling blind. Anchors are plain #hash links.
  const SEKSI = [
    { hash: 'jendela-masuk', label: 'Jendela masuk' },
    { hash: 'pulang-durasi', label: 'Pulang & durasi' },
    { hash: 'lokasi', label: 'Lokasi' },
    { hash: 'wajah', label: 'Wajah' },
    { hash: 'pengingat', label: 'Pengingat' },
    { hash: 'roster', label: 'Roster' },
  ];

  return (
    <div className="flex max-w-3xl flex-col gap-4 xl:max-w-none">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengaturan</h1>
        <p className="mt-1 text-sm text-steel">
          Aturan absen, lokasi, wajah, pengingat, dan target jam kerja. Berlaku untuk semua kru setelah disimpan.
        </p>
      </div>

      <nav aria-label="Seksi pengaturan" className="flex flex-wrap gap-2">
        {SEKSI.map((s2) => (
          <a
            key={s2.hash}
            href={`#${s2.hash}`}
            className="baris-tekan flex min-h-11 items-center rounded-full border border-hairline bg-canvas px-3 text-sm font-medium text-steel"
          >
            {s2.label}
          </a>
        ))}
      </nav>

      {/* Wide screens: two columns grouped by content weight, long forms
          left, short cards right, so the full-width shell is not one
          narrow strip beside dead space. Single column below xl. */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <div className="flex max-w-3xl flex-col gap-4 xl:max-w-none">
          <section id="jendela-masuk" aria-label="Jendela absen masuk" className={cn(cardVariants(), 'flex scroll-mt-4 flex-col gap-3')}>
            {kepalaKartu(Clock, 'Jendela absen masuk', 'Kapan kru boleh menekan Absen Masuk.', 'bg-yellow-light')}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {bidang('awalMenit', 'Buka awal absen masuk (menit)', 0, 720, 'Absen masuk dibuka sekian menit sebelum shift mulai. Contoh 180 = boleh masuk 3 jam lebih awal.')}
              {bidang('toleransiTelat', 'Toleransi telat (menit)', 0, 120, 'Lewat sekian menit dari jam mulai tetap tercatat, tapi ditandai telat. Contoh 5 = 5 mnt.')}
              {saklar('tanpaShiftBoleh', 'Absen boleh tanpa shift', 'ON = kru tanpa jadwal tetap bisa absen (langsung tercatat). OFF = masuk antrean persetujuan HR (alasan wajib).')}
            </div>
            <details className="rounded-lg border border-hairline bg-canvas px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium text-steel">Pengaturan lama (tak dipakai)</summary>
              <div className="mt-2">
                {bidang('akhirMenit', 'Tutup akhir (menit)', 0, 720, 'Tidak lagi dipakai untuk absen masuk. Dipertahankan agar server lama tetap kompatibel. Jangan diubah kecuali diminta.', 'Legacy')}
              </div>
            </details>
          </section>

          <section id="pulang-durasi" aria-label="Pulang dan durasi kerja" className={cn(cardVariants(), 'flex scroll-mt-4 flex-col gap-3')}>
            {kepalaKartu(Target, 'Pulang dan durasi kerja', 'Kapan absen pulang dihitung cukup lama.', 'bg-teal-light')}
            {bidang('pulangLewatMenit', 'Batas pulang lewat (menit)', 0, 720, 'Pulang lebih lama dari target + sekian menit dicatat di luar shift. Contoh 180 = 3 jam.')}
            <Label className="max-w-md">
              Durasi default (jam:menit)
              <Input
                value={form.durasiDefault ?? menitKeJamMenit(durasi.default ?? 540)}
                onChange={(e) => setForm((f) => ({ ...f, durasiDefault: e.target.value }))}
                placeholder="9:00"
                inputMode="numeric"
              />
              <span className="text-xs font-normal text-steel">Target jam dari Masuk sampai Pulang bila jadwal dan aturan per orang tidak ada. Urutan yang dipakai: 1) Jadwal Roster hari itu, 2) Durasi per orang, 3) Default ini. Contoh 9:00 = 9 jam.</span>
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
          </section>
        </div>

        <div className="flex max-w-3xl flex-col gap-4 xl:max-w-none">
          <section id="lokasi" aria-label="Lokasi dan GPS" className={cn(cardVariants(), 'flex scroll-mt-4 flex-col gap-3')}>
            {kepalaKartu(MapPin, 'Lokasi dan GPS', 'Di mana absen dianggap di dalam area.', 'bg-coral-light')}
            {bidang('akurasiMaks', 'Batas akurasi GPS (meter)', 10, 1000, 'Tolak titik GPS bila akurasinya lebih besar dari angka ini. Kecil = ketat. Acuan 100.')}
          </section>

          <section id="wajah" aria-label="Wajah" className={cn(cardVariants(), 'flex scroll-mt-4 flex-col gap-3')}>
            {kepalaKartu(Fingerprint, 'Wajah', 'Seberapa mirip wajah agar diterima sistem.', 'bg-rose-light')}
            <Label className="max-w-md xl:max-w-none">
              Ambang wajah (0–1)
              <Input
                type="number"
                min={0.05}
                max={1}
                step={0.01}
                value={form.wajahAmbang ?? String(ambang?.ambang ?? 0.637)}
                onChange={(e) => setForm((f) => ({ ...f, wajahAmbang: e.target.value }))}
              />
              <span className="text-xs font-normal text-steel">
                Naikkan bila wajah asli sering ditolak, turunkan bila orang lain lolos. Acuan awal 0,637.
              </span>
            </Label>
          </section>

          <section id="pengingat" aria-label="Pengingat" className={cn(cardVariants(), 'flex scroll-mt-4 flex-col gap-3')}>
            {kepalaKartu(BellRinging, 'Pengingat', 'Kapan HR diingatkan soal kru yang belum absen.', 'bg-yellow-light')}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {bidang('perhatianTelatMenit', 'Ingatkan belum masuk (menit)', 5, 240, 'Ingatkan bila kru belum Absen Masuk sekian menit setelah jam mulai. Contoh 15 = 15 mnt.')}
              {bidang('perhatianPulangMenit', 'Ingatkan belum pulang (menit)', 5, 720, 'Ingatkan bila kru belum Absen Pulang sekian menit setelah boleh pulang. Contoh 60 = 1 jam.')}
            </div>
          </section>

          <div id="roster" className="scroll-mt-4">
            <AturanRoster />
          </div>
        </div>
      </div>

      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {/* Sticky save bar: stays visible while scrolling long settings; shows
          an unsaved-changes dot so HR knows when edits are still pending.
          Roster rules keep their own save button (separate endpoint). */}
      <div
        className={cn(
          'sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t px-4 py-3 md:-mx-6 md:px-6',
          adaPerubahan ? 'border-hairline-strong bg-surface-yellow' : 'border-hairline bg-canvas',
        )}
      >
        <span className="flex min-w-0 items-center gap-2 text-sm text-steel">
          {adaPerubahan && (
            <>
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-yellow-deep" />
              <span className="truncate font-medium text-ink">Ada perubahan belum disimpan</span>
            </>
          )}
        </span>
        <Button onClick={() => void simpan()} disabled={sibuk} className="shrink-0">
          {sibuk ? 'Menyimpan…' : 'Simpan pengaturan'}
        </Button>
      </div>
    </div>
  );
}
