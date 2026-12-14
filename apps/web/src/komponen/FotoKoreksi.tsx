import { useEffect, useState } from 'react';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { fotoKeBase64 } from '../lib/absen-manual';
import { pratinjauTerlindungi } from '../lib/unduh';

/** Evidence photo of a new correction: camera or gallery, sent as downscaled JPEG base64. */
export function PilihFotoKoreksi({ foto, ubah }: { foto: string; ubah: (base64: string) => void }) {
  const [salah, setSalah] = useState('');
  const pilih = async (file: File | undefined) => {
    if (!file) return;
    setSalah('');
    try {
      ubah(await fotoKeBase64(file));
    } catch (e) {
      ubah('');
      setSalah(e instanceof Error ? e.message : 'Foto tidak bisa dibaca.');
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <Label>
        Foto bukti absen
        <Input type="file" accept="image/*" onChange={(e) => void pilih(e.target.files?.[0])} />
      </Label>
      {foto && <img src={`data:image/jpeg;base64,${foto}`} alt="Foto bukti yang dipilih" className="max-h-40 w-fit rounded-xl" />}
      {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
    </div>
  );
}

/** The photo of a filed correction, fetched only when asked for. */
export function LihatFotoKoreksi({ id }: { id: string }) {
  const [url, setUrl] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const buka = async () => {
    setSibuk(true);
    setSalah('');
    try {
      setUrl(await pratinjauTerlindungi(`/hris/koreksi-absen/${encodeURIComponent(id)}/foto`));
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dimuat.');
    } finally {
      setSibuk(false);
    }
  };
  if (url) return <img src={url} alt="Foto bukti koreksi" className="max-h-[50dvh] w-fit max-w-full rounded-xl" />;
  return (
    <div className="flex flex-col items-start gap-1">
      <Button size="sm" variant="outline" onClick={() => void buka()} disabled={sibuk}>{sibuk ? 'Memuat foto…' : 'Lihat foto bukti'}</Button>
      {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
    </div>
  );
}
