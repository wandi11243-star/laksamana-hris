import { Button } from '@/komponen/ui/button';
import type { Shift } from '@laksamana/api';

interface AlatIsiProps {
  shift: Shift[];
  kuas: string;
  setKuas: (kode: string) => void;
  selesaiKuas: () => void;
  mulaiKuas: () => void;
  undo: () => void;
  redo: () => void;
  langkahUndo: number;
  langkahRedo: number;
  salinMinggu: () => void;
  salinBulan: () => void;
  salin: () => void;
  pola: () => void;
  simpan: () => void;
  perubahan: number;
  sibuk: boolean;
}

export function AlatIsi(props: AlatIsiProps) {
  return (
    <>
      <div className="hidden flex-wrap items-center gap-2 md:flex" aria-label="Alat pengisian roster">
        <Button variant={props.kuas ? 'default' : 'outline'} onClick={props.kuas ? props.selesaiKuas : props.mulaiKuas}>
          {props.kuas ? 'Selesai kuas' : 'Kuas'}
        </Button>
        <Button variant="outline" onClick={props.salinMinggu}>Salin minggu</Button>
        <Button variant="outline" onClick={props.salinBulan}>Salin bulan lalu</Button>
        <Button variant="outline" onClick={props.pola}>Pola</Button>
        <Button variant="outline" onClick={props.undo} disabled={props.langkahUndo === 0}>Urungkan ({props.langkahUndo})</Button>
        <Button variant="outline" onClick={props.redo} disabled={props.langkahRedo === 0}>Ulangi ({props.langkahRedo})</Button>
        <Button onClick={props.simpan} disabled={props.sibuk || props.perubahan === 0}>
          {props.sibuk ? 'Menyimpan…' : `Simpan ${props.perubahan} perubahan`}
        </Button>
      </div>
      {props.kuas !== '' && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih shift untuk kuas">
          {props.shift.map((s) => (
            <Button key={s.kode} variant={props.kuas === s.kode ? 'default' : 'outline'} onClick={() => props.setKuas(s.kode)} className="min-h-11">
              {s.kode} · {s.libur ? 'Libur' : s.nama}
            </Button>
          ))}
        </div>
      )}
      <div className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 gap-1 border-t border-hairline bg-canvas p-2 md:hidden">
        <Button className="min-h-11 px-1 text-xs" variant={props.kuas ? 'default' : 'outline'} onClick={props.kuas ? props.selesaiKuas : props.mulaiKuas}>{props.kuas ? 'Selesai' : 'Kuas'}</Button>
        <Button className="min-h-11 px-1 text-xs" variant="outline" onClick={props.salin}>Salin</Button>
        <Button className="min-h-11 px-1 text-xs" variant="outline" onClick={props.pola}>Pola</Button>
        <Button className="min-h-11 px-1 text-xs" variant="outline" onClick={props.undo} disabled={props.langkahUndo === 0}>Urungkan</Button>
        <Button className="min-h-11 px-1 text-xs" onClick={props.simpan} disabled={props.sibuk || props.perubahan === 0}>Simpan</Button>
      </div>
    </>
  );
}
