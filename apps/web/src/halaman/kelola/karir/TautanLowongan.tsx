import { useState } from 'react';
import { ArrowSquareOut, Copy } from '@phosphor-icons/react';
import {
  linkDenganSumber,
  SUMBER_LINK_KARIR,
  type Lowongan,
  type SumberLinkKarir,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';

// Copy link + preview for a published vacancy. The source marker only becomes
// `?dari=` on the copied link; "Lihat di website" opens the plain URL so HR's
// own visit is not counted as a WhatsApp or Instagram click.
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
      setSalah('Link belum bisa disalin. Salin manual dari alamat di atas.');
    }
  };

  return (
    <section
      aria-label={`Link ${lowongan.posisi}`}
      className="flex flex-col gap-3 rounded-xl bg-surface p-3 text-sm"
    >
      <div>
        <p className="text-xs text-steel">
          {lowongan.tampil === 'LINK'
            ? 'Hanya lewat link'
            : 'Tampil di website karir'}
        </p>
        <p className="mt-1 break-all font-medium text-ink">{url}</p>
      </div>
      <Label>
        Link untuk dibagikan lewat
        <NativeSelect
          value={sumber}
          onChange={(e) => setSumber(e.target.value as SumberLinkKarir)}
        >
          {SUMBER_LINK_KARIR.map((s) => (
            <option key={s.kunci} value={s.kunci}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </Label>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button variant="lembut" className="sm:grow" onClick={() => void salin()}>
          <Copy aria-hidden size={17} />
          Salin link
        </Button>
        <Button asChild variant="lembut" className="sm:grow">
          <a href={url} target="_blank" rel="noopener">
            <ArrowSquareOut aria-hidden size={17} />
            Lihat di website
          </a>
        </Button>
      </div>
      {pesan && (
        <p role="status" className="text-sm text-moss-dark">
          {pesan}
        </p>
      )}
      {salah && (
        <p role="alert" className="text-sm text-coral-dark">
          {salah}
        </p>
      )}
    </section>
  );
}
