import { useState } from 'react';
import { Copy } from '@phosphor-icons/react';
import {
  linkDenganSumber,
  SUMBER_LINK_KARIR,
  type Lowongan,
  type SumberLinkKarir,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';

// Copy link for a published vacancy. The source marker only becomes `?dari=`
// on the copied link, so HRIS can tell where an applicant came from.
export function TautanLowongan({ lowongan }: { lowongan: Lowongan }) {
  const [sumber, setSumber] = useState<SumberLinkKarir>('wa');
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState('');
  const url = lowongan.url_publik;
  if (!url) return null;

  const salin = async () => {
    setPesan('');
    setSalah('');
    try {
      await navigator.clipboard.writeText(linkDenganSumber(url, sumber));
      setPesan('Link disalin.');
    } catch {
      setSalah('Link belum bisa disalin. Salin manual:');
    }
  };

  return (
    <section aria-label={`Link ${lowongan.posisi}`} className="flex flex-col gap-2 text-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Label className="min-w-0 sm:flex-1">
          Bagikan link lewat
          <NativeSelect value={sumber} onChange={(e) => setSumber(e.target.value as SumberLinkKarir)}>
            {SUMBER_LINK_KARIR.map((s) => (
              <option key={s.kunci} value={s.kunci}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </Label>
        <Button onClick={() => void salin()}>
          <Copy aria-hidden size={17} />
          Salin link
        </Button>
      </div>
      {pesan && <p role="status" className="text-moss-dark">{pesan}</p>}
      {salah && (
        <p role="alert" className="text-coral-dark">
          {salah} <span className="font-medium break-all text-ink select-all">{linkDenganSumber(url, sumber)}</span>
        </p>
      )}
    </section>
  );
}
