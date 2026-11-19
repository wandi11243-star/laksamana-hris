import { useState } from 'react';
import { Copy, WhatsappLogo } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { pesanWaAkunDw, tautanWaAkunDw } from '../lib/akun-dw';

// Shows a freshly set login and PIN to HRD. The PIN is on screen only until
// this panel closes: the server never returns it again, so the WhatsApp
// button is the way to hand it over.
export function PinDwSekali({ nama, hp, login, pin }: { nama: string; hp?: string; login: string; pin: string }) {
  const [tersalin, setTersalin] = useState(false);
  const [gagalSalin, setGagalSalin] = useState(false);
  const wa = tautanWaAkunDw(hp, nama, login, pin);

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(pesanWaAkunDw(nama, login, pin));
      setTersalin(true);
      setGagalSalin(false);
    } catch {
      setTersalin(false);
      setGagalSalin(true);
    }
  };

  return (
    <Card variant="kuning" role="status" className="flex flex-col gap-3 p-5">
      <p className="font-semibold text-ink">Akun {nama} siap.</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-ink/70">Login</dt>
        <dd className="break-all font-mono text-base font-semibold text-ink">{login}</dd>
        <dt className="text-ink/70">PIN</dt>
        <dd className="font-mono text-2xl font-semibold tracking-widest text-ink">{pin}</dd>
      </dl>
      <p className="text-sm text-ink">PIN hanya tampil sekarang. Kirim ke DW sebelum menutup layar ini.</p>
      <div className="flex flex-wrap gap-2">
        {wa !== '' ? (
          <Button asChild>
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <WhatsappLogo aria-hidden="true" />Kirim lewat WhatsApp
            </a>
          </Button>
        ) : (
          <p className="text-sm text-ink">No. HP DW belum valid, salin pesannya lalu kirim manual.</p>
        )}
        <Button variant="outline" onClick={() => void salin()}>
          <Copy aria-hidden="true" />{tersalin ? 'Tersalin' : 'Salin pesan'}
        </Button>
      </div>
      {gagalSalin && <p role="alert" className="text-sm font-medium text-ink">Browser menolak menyalin. Tulis login dan PIN di atas secara manual.</p>}
    </Card>
  );
}
