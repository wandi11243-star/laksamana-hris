import { useEffect, useState } from 'react';
import { pesanError } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError } from '../../../lib/api';

// One note sheet for the DW decisions that carry a nota: reject, cancel.
export function SheetPutus({
  judul, teksKirim, notaWajib, terbuka, tutup, kirim, petunjuk,
}: {
  judul: string;
  teksKirim: string;
  notaWajib: boolean;
  terbuka: boolean;
  tutup: () => void;
  kirim: (nota: string) => Promise<void>;
  /** Short line above the field, e.g. what the decision means for pay. */
  petunjuk?: string;
}) {
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  useEffect(() => {
    if (terbuka) {
      setNota('');
      setSalah('');
    }
  }, [terbuka]);
  const jalan = async () => {
    if (notaWajib && nota.trim() === '') return setSalah('Isi catatannya dulu.');
    setSibuk(true);
    setSalah('');
    try {
      await kirim(nota.trim());
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan.');
    } finally {
      setSibuk(false);
    }
  };
  return (
    <LembarBawah
      pusat
      terbuka={terbuka}
      tutup={tutup}
      sibuk={sibuk}
      judul={judul}
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void jalan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : teksKirim}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {petunjuk && <p className="text-sm text-slate">{petunjuk}</p>}
        <Label>
          Catatan{notaWajib ? '' : ' (opsional)'}
          <Textarea value={nota} maxLength={255} onChange={(e) => setNota(e.target.value)} rows={3} />
        </Label>
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
