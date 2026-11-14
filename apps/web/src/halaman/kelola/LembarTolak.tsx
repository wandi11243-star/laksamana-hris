import { useEffect, useState } from 'react';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../komponen/LembarBawah';

// The server refuses a rejection without a note, because the crew reads it.
export function LembarTolak({
  terbuka,
  judul,
  sibuk,
  tutup,
  kirim,
  label = 'Alasan untuk kru',
  placeholder = 'Contoh: jadwal event batal',
  teksKirim = 'Tolak',
  penjelasan,
}: {
  terbuka: boolean;
  judul: string;
  sibuk: boolean;
  tutup: () => void;
  kirim: (nota: string) => void;
  label?: string;
  placeholder?: string;
  teksKirim?: string;
  penjelasan?: string;
}) {
  const [nota, setNota] = useState('');

  useEffect(() => {
    if (terbuka) setNota('');
  }, [terbuka]);

  return (
    <LembarBawah pusat terbuka={terbuka} tutup={tutup} judul={judul} sibuk={sibuk}>
      {penjelasan && <p className="mb-3 text-sm text-steel">{penjelasan}</p>}
      <Label>
        {label}
        <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder={placeholder} rows={2} />
      </Label>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
        <Button onClick={() => kirim(nota.trim())} disabled={sibuk || nota.trim() === ''}>{teksKirim}</Button>
      </div>
    </LembarBawah>
  );
}
