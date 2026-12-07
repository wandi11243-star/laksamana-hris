import type { DwSetting } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';

// Date and hours of a DW shift, with the setting's hour presets as quick picks.
export function KolomWaktu({
  tgl, m, s, setting, ubah, min,
}: {
  tgl: string;
  m: string;
  s: string;
  setting: DwSetting | null;
  ubah: (k: 'tgl' | 'm' | 's', v: string) => void;
  /** Earliest date the picker offers (YYYY-MM-DD). */
  min?: string;
}) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Label>
          Tanggal
          <Input type="date" value={tgl} {...(min ? { min } : {})} onChange={(e) => ubah('tgl', e.target.value)} />
        </Label>
        <Label>
          Jam mulai
          <Input type="time" value={m} onChange={(e) => ubah('m', e.target.value)} />
        </Label>
        <Label>
          Jam selesai
          <Input type="time" value={s} onChange={(e) => ubah('s', e.target.value)} />
        </Label>
      </div>
      {(setting?.jam ?? []).length > 0 && (
        <div className="-mt-2 flex flex-wrap gap-2">
          {(setting?.jam ?? []).map((j) => (
            <Button key={`${j.n}${j.m}${j.s}`} variant="outline" size="sm" onClick={() => { ubah('m', j.m); ubah('s', j.s); }}>
              {j.n} {j.m}–{j.s}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
