import { useState } from 'react';
import { MapPinLine, WarningCircle } from '@phosphor-icons/react';
import { pesanError, type DwDadakanBaris } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Pilih } from '@/komponen/Pilih';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { labelDivisiDw } from '../../../lib/dw';
import { STATUS_DADAKAN, VARIAN_DADAKAN, bendera, jamDadakan, useDadakan, type SaringDadakan } from '../../../lib/dw-dadakan';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';

// HRD queue of DW who punched on a day without an assignment. Pending rows
// carry the actions; the "Semua" filter also shows what was already decided.

export function TabDadakan({
  sahkan, tolak,
}: {
  sahkan: (b: DwDadakanBaris) => void;
  tolak: (b: DwDadakanBaris) => void;
}) {
  const [saring, setSaring] = useState<SaringDadakan>('MENUNGGU');
  const q = useDadakan(saring);
  const baris = q.data ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="max-w-xs">
        <Pilih
          label="Tampilkan"
          nilai={saring}
          ubah={(v) => setSaring(v as SaringDadakan)}
          opsi={[{ kunci: 'MENUNGGU', label: 'Perlu disahkan' }, { kunci: 'SEMUA', label: 'Semua (60 hari)' }]}
        />
      </div>
      <StatusAsync
        status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Daftar DW dadakan belum dapat dimuat.') : ''}
        cobaLagi={() => void q.refetch()}
        offline={!navigator.onLine}
      >
        {() => baris.length === 0 ? (
          <Card asChild>
            <p role="status" className="text-sm text-steel">{saring === 'MENUNGGU' ? 'Tidak ada DW dadakan yang perlu disahkan.' : 'Belum ada DW dadakan.'}</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {baris.map((b) => <BarisDadakan key={b.key} b={b} sahkan={sahkan} tolak={tolak} />)}
          </ul>
        )}
      </StatusAsync>
    </div>
  );
}

function BarisDadakan({ b, sahkan, tolak }: { b: DwDadakanBaris; sahkan: (b: DwDadakanBaris) => void; tolak: (b: DwDadakanBaris) => void }) {
  const tanda = bendera(b);
  return (
    <li>
      <Card className="flex flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-ink">{b.nama}</span>
          <span className="text-sm text-slate">{labelTanggalPanjang(b.tgl)}</span>
          <Badge variant={VARIAN_DADAKAN[b.status]} className="ml-auto">{STATUS_DADAKAN[b.status]}</Badge>
        </div>
        <p className="text-sm font-medium tabular-nums text-ink">{jamDadakan(b.masuk?.jam, b.pulang?.jam)}</p>
        {b.alasan !== '' && <p className="text-sm text-ink">Alasan: {b.alasan}</p>}
        {tanda.length > 0 && (
          <ul aria-label="Perlu dicek" className="flex flex-wrap gap-2">
            {tanda.map((t) => (
              <li key={t.kunci}>
                <Badge variant="tolak">
                  {t.kunci === 'luar_area' ? <MapPinLine size={14} aria-hidden /> : <WarningCircle size={14} aria-hidden />}
                  {t.label}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        {b.ajuan_hari_itu.length > 0 && (
          <p className="text-sm text-slate">
            Penugasan hari itu: {b.ajuan_hari_itu.map((a) => `${a.mulai}–${a.selesai} ${labelDivisiDw(a.divisi)}`).join(', ')}
          </p>
        )}
        {b.status === 'MENUNGGU' && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" onClick={() => sahkan(b)} aria-label={`Sahkan ${b.nama}`}>Sahkan</Button>
            <Button size="sm" variant="outline" onClick={() => tolak(b)} aria-label={`Tolak ${b.nama}`}>Tolak</Button>
          </div>
        )}
      </Card>
    </li>
  );
}
