import { useState } from 'react';
import { FileText } from '@phosphor-icons/react';
import type { BerkasMeta } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { bukaTerlindungi } from '../lib/unduh';

// Opens a protected contract/document file. The API never exposes a public
// path, so the file is fetched with the Bearer token and shown from a blob.
export function TombolBerkas({ berkas, label = 'Lihat berkas' }: { berkas: BerkasMeta; label?: string }) {
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const buka = async () => {
    setSibuk(true);
    setSalah('');
    try {
      await bukaTerlindungi(berkas.url, berkas.nama);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Berkas gagal dimuat.');
    } finally {
      setSibuk(false);
    }
  };
  return (
    <span className="flex flex-col items-start gap-1">
      <Button variant="outline" size="sm" onClick={() => void buka()} disabled={sibuk} aria-label={`${label}: ${berkas.nama}`}>
        <FileText aria-hidden size={18} />
        {sibuk ? 'Membuka…' : label}
      </Button>
      {salah !== '' && <span role="alert" className="text-xs font-medium text-coral-dark">{salah}</span>}
    </span>
  );
}
