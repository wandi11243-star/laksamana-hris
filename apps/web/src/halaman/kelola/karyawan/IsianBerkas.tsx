import { useState } from 'react';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ACCEPT_BERKAS, validasiBerkas } from './kontrak-berkas';

// File picker with the API's type and size limits checked before upload.
// A rejected file is dropped from state so it can never be submitted.
export function IsianBerkas({
  label, bantu, wajib = false, onPilih, salahLuar = '',
}: {
  label: string;
  bantu?: string;
  wajib?: boolean;
  onPilih: (file: File | null) => void;
  /** Error from the submit step (e.g. "Pilih berkas…"). */
  salahLuar?: string;
}) {
  const [salah, setSalah] = useState('');
  const pesan = salah || salahLuar;
  return (
    <div className="flex flex-col gap-1">
      <Label>
        <span>{label}{wajib && <span className="text-destructive"> *</span>}</span>
        <Input
          type="file"
          accept={ACCEPT_BERKAS}
          aria-invalid={pesan !== ''}
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            const masalah = file ? validasiBerkas(file) : '';
            setSalah(masalah);
            if (masalah !== '') e.target.value = '';
            onPilih(file && masalah === '' ? file : null);
          }}
        />
      </Label>
      {bantu && pesan === '' && <p className="text-xs text-steel">{bantu}</p>}
      {pesan !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{pesan}</p>}
    </div>
  );
}
