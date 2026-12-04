import type { Shift } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { warnaShift } from './warna-shift';
import { cn } from '@/lib/utils';
import { KonfirmasiBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';

interface EditorSelRosterProps {
  terbuka: boolean;
  banyak: number;
  shift: Shift[];
  shiftKode: string;
  setShiftKode: (value: string) => void;
  jamMulai: string;
  setJamMulai: (value: string) => void;
  jamSelesai: string;
  setJamSelesai: (value: string) => void;
  catatan: string;
  setCatatan: (value: string) => void;
  berblok: boolean;
  salah: string;
  cegah: { mintaTutup: () => void; tanya: boolean; lanjut: () => void; buang: () => void };
  terapkan: () => void;
  kosongkan: () => void;
  mulaiPindah: () => void;
  mulaiTukar: () => void;
}

export function EditorSelRoster(props: EditorSelRosterProps) {
  return (
    <LembarBawah
      pusat
      ukuran="ringkas"
      terbuka={props.terbuka}
      tutup={props.cegah.mintaTutup}
      judul={props.banyak > 0 ? `Isi ${props.banyak} sel` : 'Isi sel'}
      kaki={<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {props.banyak === 0 ? <div className="flex gap-2">
          <Button variant="outline" onClick={props.mulaiPindah} className="min-h-11 flex-1">Pindah</Button>
          <Button variant="outline" onClick={props.mulaiTukar} className="min-h-11 flex-1">Tukar dengan…</Button>
        </div> : <span className="hidden sm:block" />}
        <div className="flex gap-2 sm:ml-auto">
          <Button onClick={props.terapkan} className="min-h-12 flex-1 sm:flex-none bg-primary text-on-primary">
            {props.banyak > 0 ? `Isi ${props.banyak} sel` : 'Simpan'}
          </Button>
          <Button variant="outline" onClick={props.kosongkan} className="min-h-11">Kosongkan</Button>
        </div>
        <Button variant="ghost" onClick={props.cegah.mintaTutup} className="w-full sm:w-auto">Tutup editor</Button>
      </div>}
    >
      <div className="flex flex-col gap-3">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Pilih shift</legend>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {props.shift.map((item) => {
              const tint = warnaShift(item.kode, item.libur);
              const dipilih = props.shiftKode === item.kode;
              return <label
                key={item.kode}
                className={cn('flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border-2 p-3 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 md:min-h-12', tint.latar, dipilih ? 'border-yellow-deep' : 'border-transparent')}
              >
                <input
                  className="sr-only"
                  type="radio"
                  name="shift-roster"
                  value={item.kode}
                  checked={dipilih}
                  onChange={() => props.setShiftKode(item.kode)}
                />
                <span className={cn('grid size-12 shrink-0 place-items-center rounded-lg text-lg font-bold', tint.latar, tint.teks)}>{item.kode}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink">{item.nama}</span>
                  <span className="block text-sm text-steel">
                    {item.libur ? 'Hari libur' : `${item.mulai}–${item.selesai}`}
                  </span>
                </span>
                <span
                  aria-hidden
                  className={cn('grid size-6 place-items-center rounded-full border-2', dipilih ? 'border-yellow-deep' : 'border-stone')}
                >
                  {dipilih && <span className="size-3 rounded-full bg-yellow-deep" />}
                </span>
              </label>;
            })}
          </div>
        </fieldset>
        <details className="rounded-lg border border-hairline px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-ink">Ubah jam (opsional)</summary>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Label>
            Jam mulai (opsional)
            <Input type="time" value={props.jamMulai} onChange={(e) => props.setJamMulai(e.target.value)} disabled={props.berblok} />
          </Label>
          <Label>
            Jam selesai (opsional)
            <Input type="time" value={props.jamSelesai} onChange={(e) => props.setJamSelesai(e.target.value)} disabled={props.berblok} />
          </Label>
          </div>
        </details>
        {props.berblok && <p className="text-xs text-steel">Shift berblok memakai jam master; isian jam diabaikan.</p>}
        <Label>
          Catatan
          <Input value={props.catatan} onChange={(e) => props.setCatatan(e.target.value)} maxLength={120} placeholder="Misal lembur 2 jam" />
        </Label>
        {props.salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{props.salah}</p>}
        {props.cegah.tanya && <KonfirmasiBuang lanjut={props.cegah.lanjut} buang={props.cegah.buang} />}
      </div>
    </LembarBawah>
  );
}
