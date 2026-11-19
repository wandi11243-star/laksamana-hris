import { useEffect, useState } from 'react';
import { pesanError, type AbsenDwSetting, type HrisSettings } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ApiError, klien } from '../../../lib/api';
import { DIVISI_DW_BAWAAN, labelDivisiDw } from '../../../lib/dw';
import { useQueryAman } from '../../../lib/query-aman';
import { hariIniWib, labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { useToday } from '../../../lib/today';

/** Reads the `absenDw` blob defensively: an old server sends none. */
export function bacaAbsenDw(v: unknown): AbsenDwSetting {
  if (typeof v !== 'object' || v === null) return { mulai: '', divisi: [] };
  const d = v as { mulai?: unknown; divisi?: unknown };
  return {
    mulai: typeof d.mulai === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.mulai) ? d.mulai : '',
    divisi: Array.isArray(d.divisi) ? d.divisi.filter((x): x is string => typeof x === 'string') : [],
  };
}

// Switch for DW clock-in/out (admin only, like the API). Once on, a DW
// without a MASUK becomes Tidak hadir (unpaid) by itself, so the screen
// says so next to the date.
export function PengaturanAbsenDw() {
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const q = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const tersimpan = bacaAbsenDw(q.data?.absenDw);
  const [mulai, setMulai] = useState('');
  const [divisi, setDivisi] = useState<string[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const kunci = `${tersimpan.mulai}|${tersimpan.divisi.join(',')}`;

  useEffect(() => {
    setMulai(tersimpan.mulai);
    setDivisi(tersimpan.divisi);
  }, [kunci]);

  const opsi = [...new Set([...DIVISI_DW_BAWAAN, ...divisi])];
  // The ALFA job looks back to `mulai`, so a past date marks shifts that already
  // happened as Tidak hadir. A new past date needs a second, explicit press.
  const mundur = mulai !== '' && mulai < hariIniWib() && mulai !== tersimpan.mulai;
  const [yakinMundur, setYakinMundur] = useState(false);
  useEffect(() => setYakinMundur(false), [mulai]);

  const simpan = async () => {
    if (mundur && !yakinMundur) {
      setYakinMundur(true);
      return;
    }
    setSibuk(true);
    setPesan('');
    try {
      await klien.put('/hris/settings', { data: { absenDw: { mulai, divisi } satisfies AbsenDwSetting } });
      setPesan(mulai === '' ? 'Absen DW dimatikan.' : 'Absen DW tersimpan.');
      void q.refetch();
    } catch (e) {
      setPesan(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan Absen DW.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <section aria-label="Absen DW" className={cardVariants()}>
      <h3 className="text-lg font-semibold tracking-tight text-ink">Absen DW</h3>
      <p className="mt-1 text-sm text-steel">
        Setelah menyala, DW yang tidak absen masuk otomatis ditandai Tidak hadir dan tidak dibayar.
      </p>
      <div className="mt-4 flex flex-col gap-4">
        <Label className="max-w-56">
          Mulai tanggal
          <Input aria-label="Mulai Absen DW" type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} disabled={!bolehTulis} />
          <span className="text-xs font-normal text-steel">Tanpa tanggal, Absen DW mati.</span>
        </Label>
        <fieldset className="flex flex-col gap-1">
          <legend className="text-sm font-medium text-ink">Divisi</legend>
          <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-4">
            {opsi.map((o) => (
              <Checkbox
                key={o}
                isSelected={divisi.includes(o)}
                isDisabled={!bolehTulis}
                onChange={(on) => setDivisi(on ? [...divisi, o] : divisi.filter((x) => x !== o))}
              >
                {labelDivisiDw(o)}
              </Checkbox>
            ))}
          </div>
          <p className="text-xs text-steel">Tidak ada yang dicentang: semua divisi ikut.</p>
        </fieldset>
        {mundur && (
          <p role="alert" className="rounded-xl bg-yellow-light p-3 text-sm text-ink">
            Tanggal ini sudah lewat. Shift DW sejak {labelTanggalPanjang(mulai)} yang tidak punya absen masuk akan ditandai Tidak hadir dan tidak dibayar.
            {yakinMundur && ' Tekan sekali lagi untuk menyimpan.'}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void simpan()} disabled={!bolehTulis || sibuk}>
            {sibuk ? 'Menyimpan…' : yakinMundur ? 'Ya, simpan tanggal lewat' : 'Simpan'}
          </Button>
          {!bolehTulis && <span className="text-xs text-steel">Khusus Admin HRIS</span>}
        </div>
        {pesan !== '' && <p role={pesan.includes('Gagal') ? 'alert' : 'status'} className="text-sm text-steel">{pesan}</p>}
      </div>
    </section>
  );
}
