import { useState } from 'react';
import { BellRinging, Clock, Fingerprint, MapPin, Plus, Target, Trash, Users } from '@phosphor-icons/react';
import { pesanError, type DurasiKerja, type FaceRow, type HrisSettings } from '@laksamana/api';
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
      setOrang(null);
      setOk('Pengaturan tersimpan.');
      void q.refetch();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'validation_failed') {
        try {
          await klien.put('/hris/settings', { data: lama });
          setForm({});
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

  const bidang = (kunci: string, label: string, min: number, max: number, deskripsi?: string, badge?: string) => (
    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
      <span className="flex flex-wrap items-center gap-2">
        {label}
        {badge && <span className="lencana lencana-tunggu">{badge}</span>}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        value={nilai(kunci, '')}
        onChange={(e) => setForm((f) => ({ ...f, [kunci]: e.target.value }))}
        className="input-teks"
      />
      {deskripsi && <span className="text-xs font-normal text-steel">{deskripsi}</span>}
    </label>
  );

  const saklar = (kunci: string, label: string, deskripsi?: string) => (
    <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-hairline bg-canvas p-3 text-sm text-ink">
      <input
        type="checkbox"
        checked={nilaiCek(kunci)}
        onChange={(e) => setCekbox((c) => ({ ...c, [kunci]: e.target.checked }))}
        className="mt-0.5 h-5 w-5 shrink-0 accent-brand-yellow"
      />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        {deskripsi && <span className="text-xs font-normal text-steel">{deskripsi}</span>}
      </span>
    </label>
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

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengaturan</h1>
      <p className="text-sm text-steel">Aturan absen, lokasi, wajah, pengingat, dan target jam kerja. Berlaku untuk semua kru setelah disimpan.</p>

      <section aria-label="Jendela absen masuk" className="kartu flex flex-col gap-3">
        {kepalaKartu(Clock, 'Jendela absen masuk', 'Kapan kru boleh menekan Absen Masuk.', 'bg-yellow-light')}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {bidang('awalMenit', 'Buka awal (menit)', 0, 720, 'Absen masuk dibuka sekian menit sebelum shift mulai. Contoh 180 = boleh masuk 3 jam lebih awal.')}
          {bidang('akhirMenit', 'Tutup akhir (menit)', 0, 720, 'Tidak lagi dipakai untuk absen masuk. Dipertahankan agar server lama tetap kompatibel.', 'Legacy')}
          {bidang('toleransiTelat', 'Toleransi telat (menit)', 0, 120, 'Lewat sekian menit dari jam mulai tetap tercatat, tapi ditandai telat.')}
          {saklar('tanpaShiftBoleh', 'Absen boleh tanpa shift', 'Bila mati, absen tanpa jadwal masuk antrean persetujuan HR.')}
        </div>
      </section>

      <section aria-label="Pulang dan durasi kerja" className="kartu flex flex-col gap-3">
        {kepalaKartu(Target, 'Pulang dan durasi kerja', 'Kapan absen pulang dihitung cukup lama.', 'bg-teal-light')}
        {bidang('pulangLewatMenit', 'Tenggang pulang lewat (menit)', 0, 720, 'Pulang lebih lama dari target + sekian menit dicatat di luar shift.')}
        <label className="flex max-w-md flex-col gap-1 text-sm font-medium text-ink">
          Durasi default (jam:menit)
          <input
            value={form.durasiDefault ?? menitKeJamMenit(durasi.default ?? 540)}
            onChange={(e) => setForm((f) => ({ ...f, durasiDefault: e.target.value }))}
            placeholder="9:00"
            inputMode="numeric"
            className="input-teks"
          />
          <span className="text-xs font-normal text-steel">Target jam dari Masuk sampai Pulang bila jadwal dan aturan per orang tidak ada. Urutan: Jadwal, lalu Per orang, lalu Default ini.</span>
        </label>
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
                  <button type="button" onClick={() => hapusOrang(id)} aria-label={`Hapus durasi ${namaOrang(id)}`} className="btn btn-sekunder gap-1 px-4 py-2">
                    <Trash size={16} weight="duotone" aria-hidden />
                    Hapus
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_140px_auto]">
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Orang
              <select value={orangPilih} onChange={(e) => setOrangPilih(e.target.value)} className="input-teks" aria-label="Pilih orang">
                <option value="">Pilih orang</option>
                {opsiOrang.map((o) => (
                  <option key={o.kunci} value={o.kunci}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Durasi
              <input value={orangDurasi} onChange={(e) => setOrangDurasi(e.target.value)} placeholder="9:00" inputMode="numeric" className="input-teks" aria-label="Durasi orang" />
            </label>
            <button type="button" onClick={tambahOrang} className="btn btn-sekunder gap-1 self-end">
              <Plus size={16} weight="duotone" aria-hidden />
              Tambah
            </button>
          </div>
          {wajah.isError && <p className="text-xs text-steel">Daftar orang tidak termuat, isi manual tetap tersimpan.</p>}
        </div>
      </section>

      <section aria-label="Lokasi dan GPS" className="kartu flex flex-col gap-3">
        {kepalaKartu(MapPin, 'Lokasi dan GPS', 'Di mana absen dianggap di dalam area.', 'bg-coral-light')}
        {bidang('akurasiMaks', 'Batas akurasi GPS (meter)', 10, 1000, 'Tolak titik GPS bila akurasinya lebih besar dari angka ini. Kecil = ketat. Acuan 100.')}
      </section>

      <section aria-label="Wajah" className="kartu flex flex-col gap-3">
        {kepalaKartu(Fingerprint, 'Wajah', 'Seberapa mirip wajah agar diterima sistem.', 'bg-rose-light')}
        <label className="flex max-w-md flex-col gap-1 text-sm font-medium text-ink">
          Ambang wajah (0–1)
          <input
            type="number"
            min={0.05}
            max={1}
            step={0.01}
            value={form.wajahAmbang ?? String(ambang?.ambang ?? 0.637)}
            onChange={(e) => setForm((f) => ({ ...f, wajahAmbang: e.target.value }))}
            className="input-teks"
          />
          <span className="text-xs font-normal text-steel">
            Naikkan bila wajah asli sering ditolak, turunkan bila orang lain lolos. Acuan awal 0,637.
          </span>
        </label>
      </section>

      <section aria-label="Pengingat" className="kartu flex flex-col gap-3">
        {kepalaKartu(BellRinging, 'Pengingat', 'Kapan HR diingatkan soal kru yang belum absen.', 'bg-yellow-light')}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {bidang('perhatianTelatMenit', 'Ingatkan belum masuk (menit)', 5, 240, 'Ingatkan bila kru belum Absen Masuk sekian menit setelah jam mulai.')}
          {bidang('perhatianPulangMenit', 'Ingatkan belum pulang (menit)', 5, 720, 'Ingatkan bila kru belum Absen Pulang sekian menit setelah boleh pulang.')}
        </div>
      </section>

      <AturanRoster />

      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      <button
        type="button"
        onClick={() => void simpan()}
        disabled={sibuk}
        className="btn btn-primer self-start px-8 disabled:opacity-60"
      >
        {sibuk ? 'Menyimpan…' : 'Simpan pengaturan'}
      </button>
    </div>
  );
}
