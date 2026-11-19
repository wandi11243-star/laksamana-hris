import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { pesanError, type DwAkunSiapBaru, type DwPekerja } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, CardTitle } from '@/komponen/ui/card';
import { PinDwSekali } from '../../../komponen/PinDwSekali';
import { ApiError } from '../../../lib/api';
import { KUNCI_DW } from '../../../lib/dw';
import { kunciAkunDw, labelAkunDw, siapkanAkunDw, useAkunDw } from '../../../lib/akun-dw';

// HRD card on the DW profile: whether the worker has a HRIS login, whether
// their face is enrolled, and the two actions. A new or reset PIN is shown
// once, here, with the WhatsApp button.
export function KartuAkunDw({ p }: { p: DwPekerja }) {
  const qc = useQueryClient();
  const akun = useAkunDw(p.id, true);
  const [baru, setBaru] = useState<DwAkunSiapBaru | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const d = akun.data;
  const ada = d?.ada === true;

  const jalankan = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await siapkanAkunDw(p.id);
      setBaru(hasil);
      qc.setQueryData(kunciAkunDw(p.id), hasil.status);
      void qc.invalidateQueries({ queryKey: KUNCI_DW });
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Akun belum bisa disiapkan. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <Card>
      <CardTitle>Akun HRIS</CardTitle>
      {akun.isPending && <p className="mt-3 text-sm text-steel">Memuat status akun…</p>}
      {akun.isError && (
        <p role="alert" className="mt-3 text-sm font-medium text-coral-dark">
          Status akun belum dapat dimuat.{' '}
          <Button variant="link" onClick={() => void akun.refetch()} className="min-h-11">Coba lagi</Button>
        </p>
      )}
      {d && (
        <>
          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
              <dt className="text-steel sm:w-40 sm:shrink-0">Status</dt>
              <dd>
                <Badge variant={d.status === 'AKTIF' ? 'sukses' : d.status === 'NONAKTIF' ? 'tolak' : 'netral'}>{labelAkunDw(d.status)}</Badge>
              </dd>
            </div>
            {ada && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="text-steel sm:w-40 sm:shrink-0">Login</dt>
                <dd className="break-all font-mono text-ink">{d.login}</dd>
              </div>
            )}
            {ada && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="text-steel sm:w-40 sm:shrink-0">Wajah terdaftar</dt>
                <dd className="text-ink">{d.wajah_terdaftar ? 'Ya' : 'Belum'}</dd>
              </div>
            )}
          </dl>
          {/* No separate disable button: the server ties the login to the DW status. */}
          <p className="mt-3 text-sm text-steel">
            {ada && d.status === 'NONAKTIF'
              ? 'Akun nonaktif karena status DW tidak Aktif. Akun aktif lagi saat status DW kembali Aktif.'
              : 'Akun mengikuti status DW: aktif selama DW berstatus Aktif. Untuk menutup akses, ubah status DW.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant={ada ? 'outline' : 'default'} onClick={() => void jalankan()} disabled={sibuk}>
              {sibuk ? 'Memproses…' : ada ? 'Reset PIN' : 'Buat akun'}
            </Button>
          </div>
        </>
      )}
      {salah && <p role="alert" className="mt-3 text-sm font-medium text-coral-dark">{salah}</p>}
      {baru && (
        <div className="mt-4">
          <PinDwSekali nama={p.nama} hp={p.hp} login={baru.login} pin={baru.pin} />
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setBaru(null)}>Sembunyikan PIN</Button>
        </div>
      )}
    </Card>
  );
}
