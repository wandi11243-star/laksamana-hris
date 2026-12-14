import { useState } from 'react';
import { pesanError, type DwKoreksiBaris } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Pilih } from '@/komponen/Pilih';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { HADIR_DW, jamAbsenDw, labelDivisiDw } from '../../../lib/dw';
import { LihatFotoKoreksi } from '../../../komponen/FotoKoreksi';
import { JUDUL_JENIS, STATUS_KOREKSI, VARIAN_KOREKSI, jamPendek, useKoreksiHrd, type SaringKoreksi } from '../../../lib/dw-riwayat';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';

// HRD queue of DW attendance corrections. Each row sets what is recorded now
// next to what the DW says happened, so the decision needs no other screen.

/** What the record says today: the hadir value and the punches. */
export function keadaanSekarang(b: Pick<DwKoreksiBaris, 'hadir' | 'absen'>): string {
  const hadir = HADIR_DW[b.hadir] ?? 'Belum ada hasil';
  const jam = jamAbsenDw(b.absen);
  return jam === '' ? `${hadir}, belum ada absen` : `${hadir}, ${jam}`;
}

export function TabKoreksi({ setuju, tolak }: { setuju: (b: DwKoreksiBaris) => void; tolak: (b: DwKoreksiBaris) => void }) {
  const [saring, setSaring] = useState<SaringKoreksi>('MENUNGGU');
  const q = useKoreksiHrd(saring);
  const baris = q.data ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="max-w-xs">
        <Pilih
          label="Tampilkan"
          nilai={saring}
          ubah={(v) => setSaring(v as SaringKoreksi)}
          opsi={[{ kunci: 'MENUNGGU', label: 'Perlu diputuskan' }, { kunci: 'SEMUA', label: 'Semua' }]}
        />
      </div>
      <StatusAsync
        status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Daftar koreksi DW belum dapat dimuat.') : ''}
        cobaLagi={() => void q.refetch()}
        offline={!navigator.onLine}
      >
        {() => baris.length === 0 ? (
          <Card asChild>
            <p role="status" className="text-sm text-steel">{saring === 'MENUNGGU' ? 'Tidak ada koreksi DW yang perlu diputuskan.' : 'Belum ada koreksi DW.'}</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {baris.map((b) => <BarisKoreksi key={b.id} b={b} setuju={setuju} tolak={tolak} />)}
          </ul>
        )}
      </StatusAsync>
    </div>
  );
}

function BarisKoreksi({ b, setuju, tolak }: { b: DwKoreksiBaris; setuju: (b: DwKoreksiBaris) => void; tolak: (b: DwKoreksiBaris) => void }) {
  const diminta = b.jenis === 'HADIR' ? `Masuk ${jamPendek(b.jam_masuk)}` : `Pulang ${jamPendek(b.jam_pulang)}`;
  return (
    <li>
      <Card className="flex flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-ink">{b.nama}</span>
          <span className="text-sm text-slate">{labelTanggalPanjang(b.tgl)}</span>
          <Badge variant={VARIAN_KOREKSI[b.status]} className="ml-auto">{STATUS_KOREKSI[b.status]}</Badge>
        </div>
        <p className="text-sm text-slate">
          Shift {jamPendek(b.mulai)}–{jamPendek(b.selesai)} · {labelDivisiDw(b.divisi)}{b.posisi ? ` · ${b.posisi}` : ''}
        </p>
        <p className="text-sm font-medium text-ink">{JUDUL_JENIS[b.jenis]}</p>
        <dl className="grid grid-cols-1 gap-1 rounded-xl bg-surface p-3 text-sm sm:grid-cols-2 sm:gap-4">
          <div>
            <dt className="text-steel">Tercatat sekarang</dt>
            <dd className="font-medium tabular-nums text-ink">{keadaanSekarang(b)}</dd>
          </div>
          <div>
            <dt className="text-steel">Diminta DW</dt>
            <dd className="font-medium tabular-nums text-ink">{diminta}</dd>
          </div>
        </dl>
        <p className="text-sm text-ink">Alasan: {b.alasan}</p>
        {b.ada_foto && <LihatFotoKoreksi id={b.id} />}
        {b.catatan_hrd && <p className="text-sm text-slate">Catatan HR: {b.catatan_hrd}</p>}
        {b.status === 'MENUNGGU' && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" onClick={() => setuju(b)} aria-label={`Setujui koreksi ${b.nama}`}>Setujui</Button>
            <Button size="sm" variant="outline" onClick={() => tolak(b)} aria-label={`Tolak koreksi ${b.nama}`}>Tolak</Button>
          </div>
        )}
      </Card>
    </li>
  );
}
