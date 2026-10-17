import { useState } from 'react';
import { pesanError, type HrisSettings } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

function angka(v: unknown, jauh: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : jauh;
}

function cek(v: unknown): boolean {
  return v === true;
}

// HR settings: partial save via {data}. Server refuses unknown keys, so
// only known keys are ever sent.
export function Pengaturan() {
  const q = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [cekbox, setCekbox] = useState<Record<string, boolean>>({});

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
  const nilai = (kunci: string, jauh: string): string => form[kunci] ?? String(s[kunci] ?? jauh);
  const nilaiCek = (kunci: string): boolean => cekbox[kunci] ?? cek(s[kunci]);

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    const data: Record<string, unknown> = {
      awalMenit: Number(nilai('awalMenit', '60')),
      akhirMenit: Number(nilai('akhirMenit', '180')),
      toleransiTelat: Number(nilai('toleransiTelat', '5')),
      perhatianTelatMenit: Number(nilai('perhatianTelatMenit', '15')),
      perhatianPulangMenit: Number(nilai('perhatianPulangMenit', '60')),
      tanpaShiftBoleh: nilaiCek('tanpaShiftBoleh'),
      wajahWajib: nilaiCek('wajahWajib'),
      wajahAmbang: {
        ...((s.wajahAmbang as Record<string, unknown> | undefined) ?? {}),
        default: { metric: 'cosine', ambang: Number(form.wajahAmbang ?? ambang?.ambang ?? 0.4) },
      },
    };
    try {
      await klien.put('/hris/settings', { data });
      setForm({});
      setOk('Pengaturan tersimpan.');
      void q.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  const bidang = (kunci: string, label: string, min: number, max: number) => (
    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={nilai(kunci, '')}
        onChange={(e) => setForm((f) => ({ ...f, [kunci]: e.target.value }))}
        className="input-teks"
      />
    </label>
  );

  const saklar = (kunci: string, label: string) => (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-hairline bg-canvas p-3 text-sm text-ink">
      <input
        type="checkbox"
        checked={nilaiCek(kunci)}
        onChange={(e) => setCekbox((c) => ({ ...c, [kunci]: e.target.checked }))}
        className="h-5 w-5 accent-brand-yellow"
      />
      {label}
    </label>
  );

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengaturan</h1>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {bidang('awalMenit', 'Buka awal (menit)', 0, 720)}
        {bidang('akhirMenit', 'Tutup akhir (menit)', 0, 720)}
        {bidang('toleransiTelat', 'Toleransi telat (menit)', 0, 120)}
        {bidang('perhatianTelatMenit', 'Ingatkan belum masuk (menit)', 5, 240)}
        {bidang('perhatianPulangMenit', 'Ingatkan belum pulang (menit)', 5, 720)}
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Ambang wajah cosine (0–1)
          <input
            type="number"
            min={0.05}
            max={1}
            step={0.01}
            value={form.wajahAmbang ?? String(ambang?.ambang ?? 0.4)}
            onChange={(e) => setForm((f) => ({ ...f, wajahAmbang: e.target.value }))}
            className="input-teks"
          />
        </label>
        {saklar('tanpaShiftBoleh', 'Absen boleh tanpa shift')}
        {saklar('wajahWajib', 'Wajah wajib untuk absen')}
      </div>
      <p className="text-xs text-steel">Angka saat ini: awal {angka(s.awalMenit, 60)}, akhir {angka(s.akhirMenit, 180)}.</p>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      <button
        type="button"
        onClick={() => void simpan()}
        disabled={sibuk}
        className="btn btn-primer disabled:opacity-60"
      >
        {sibuk ? 'Menyimpan…' : 'Simpan pengaturan'}
      </button>
    </div>
  );
}
