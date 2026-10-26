import type { Shift } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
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
}

export function EditorSelRoster(props: EditorSelRosterProps) {
  return (
    <LembarBawah
      pusat
      ukuran="ringkas"
      terbuka={props.terbuka}
      tutup={props.cegah.mintaTutup}
      judul={props.banyak > 0 ? `Isi ${props.banyak} sel` : 'Isi sel'}
    >
      <div className="flex flex-col gap-3">
        <Label>
          Shift
          <NativeSelect value={props.shiftKode} onChange={(e) => props.setShiftKode(e.target.value)}>
            <option value="">Pilih shift</option>
            {props.shift.map((item) => (
              <option key={item.kode} value={item.kode}>
                {`${item.kode} (${item.libur ? 'libur' : `${item.mulai}-${item.selesai}`})`}
              </option>
            ))}
          </NativeSelect>
        </Label>
        <div className="grid grid-cols-2 gap-2">
          <Label>
            Jam mulai (opsional)
            <Input type="time" value={props.jamMulai} onChange={(e) => props.setJamMulai(e.target.value)} disabled={props.berblok} />
          </Label>
          <Label>
            Jam selesai (opsional)
            <Input type="time" value={props.jamSelesai} onChange={(e) => props.setJamSelesai(e.target.value)} disabled={props.berblok} />
          </Label>
        </div>
        {props.berblok && <p className="text-xs text-steel">Shift berblok memakai jam master; isian jam diabaikan.</p>}
        <Label>
          Catatan (opsional)
          <Input value={props.catatan} onChange={(e) => props.setCatatan(e.target.value)} maxLength={120} placeholder="Misal lembur 2 jam" />
        </Label>
        {props.salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{props.salah}</p>}
        {props.cegah.tanya && <KonfirmasiBuang lanjut={props.cegah.lanjut} buang={props.cegah.buang} />}
        <div className="flex gap-2">
          <Button onClick={props.terapkan} className="flex-1">
            {props.banyak > 0 ? `Isi ${props.banyak} sel` : 'Tampung sel'}
          </Button>
          <Button variant="outline" onClick={props.kosongkan}>Kosongkan</Button>
        </div>
        <Button variant="ghost" onClick={props.cegah.mintaTutup} className="w-full">
          Tutup editor
        </Button>
      </div>
    </LembarBawah>
  );
}
