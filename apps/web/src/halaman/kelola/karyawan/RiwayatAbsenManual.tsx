import { Card, CardTitle } from '@/komponen/ui/card';
import { Badge } from '@/komponen/ui/badge';
import { useRiwayatManual } from '../../../lib/absen-manual';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';

// HRD card on the DW profile: every attendance entered by hand for this person.
export function RiwayatAbsenManual({ dwId }: { dwId: string }) {
  const q = useRiwayatManual(dwId, true);
  const baris = q.data ?? [];
  return (
    <Card>
      <CardTitle>Riwayat absen manual</CardTitle>
      {q.isPending && <p role="status" className="mt-3 text-sm text-slate">Memuat…</p>}
      {q.isError && <p className="mt-3 text-sm text-coral-dark">Riwayat belum dapat dimuat.</p>}
      {q.isSuccess && baris.length === 0 && <p className="mt-3 text-sm text-slate">Belum ada absen yang dicatat manual.</p>}
      {baris.length > 0 && (
        <ul aria-label="Riwayat absen manual" className="mt-3 flex flex-col divide-y divide-hairline">
          {baris.map((r) => (
            <li key={`${r.waktu}-${r.tgl}`} className="flex flex-col gap-1 py-3">
              <p className="text-sm font-semibold text-ink">
                {labelTanggalPanjang(r.tgl)} · masuk {r.jam_masuk ?? '–'}{r.jam_pulang ? `, pulang ${r.jam_pulang}` : ', belum pulang'}
                {r.telat_menit > 0 && <Badge variant="tunggu" className="ml-2">Telat {r.telat_menit} mnt</Badge>}
              </p>
              <p className="text-sm text-steel">Alasan: {r.alasan || '–'}</p>
              <p className="text-xs text-slate">
                Dicatat {r.oleh || 'HRD'} · {new Date(r.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
