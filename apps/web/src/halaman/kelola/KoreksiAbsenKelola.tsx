import { useState } from 'react';
import { pesanError, type MetaHalaman, type RiwayatKoreksiResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { LencanaStatus } from '../../komponen/LencanaStatus';
import { LembarPutusanKoreksi } from '../../komponen/PutuskanKoreksi';
import { Pilih } from '../../komponen/Pilih';
import { StatusAsync } from '../../komponen/StatusAsync';

// Kelola koreksi absen: antrean fallback HR (divisi tanpa kepala, atau
// pengaju adalah kepala) plus riwayat semua koreksi. Menyetujui menulis
// ketukan tanggal+arah itu; penolakan wajib catatan. Admin Modul HRIS only.
const STATUS_OPSI = [
  { kunci: '', label: 'Semua' },
  { kunci: 'MENUNGGU', label: 'Menunggu' },
  { kunci: 'DISETUJUI', label: 'Disetujui' },
  { kunci: 'DITOLAK', label: 'Ditolak' },
  { kunci: 'DIBATALKAN', label: 'Dibatalkan' },
];

export function KoreksiAbsenKelola() {
  const [status, setStatus] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [idPutus, setIdPutus] = useState<string | null>(null);

  const kunci = ['kelola-koreksi-absen', status, String(halaman)];
  const daftar = useQueryAman(kunci, () => {
    const q = new URLSearchParams({ page: String(halaman), per_page: '20' });
    if (status !== '') q.set('status', status);
    return klien.halaman<RiwayatKoreksiResponse['data'], MetaHalaman & { menunggu_hr: RiwayatKoreksiResponse['meta']['menunggu_hr'] }>(
      `/hris/kelola/koreksi-absen?${q}`,
    );
  });

  const data = daftar.data?.data ?? [];
  const menunggu = daftar.data?.meta?.menunggu_hr ?? [];
  const meta = daftar.data?.meta;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Riwayat koreksi absen</h1>
        <p className="mt-1 text-sm text-steel">Clock-in/out susulan yang diajukan kru. Persetujuan menulis ketukan tanggal itu.</p>
      </div>

      {menunggu.length > 0 && (
        <section aria-label="Menunggu pemutus HR" className={cardVariants({ variant: 'kuning' })}>
          <h2 className="text-base font-medium text-ink">Menunggu pemutus HR ({menunggu.length})</h2>
          <p className="mt-0.5 text-sm text-steel">Divisi tanpa kepala, atau pengaju adalah kepala.</p>
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {menunggu.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
                  <p className="text-xs text-steel">{p.tanggal_kerja} · {p.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {p.jam}</p>
                </div>
                <Button size="sm" onClick={() => setIdPutus(p.id)}>
                  Periksa
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:items-end">
        <Pilih label="Tahap" nilai={status} ubah={(v) => { setStatus(v); setHalaman(1); }} opsi={STATUS_OPSI} />
      </div>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat koreksi.') : ''}
          cobaLagi={() => void daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : data.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada koreksi absen yang tercatat.</p>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {data.map((p) => (
              <li key={p.id} className={cardVariants()}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
                    <p className="mt-0.5 text-xs text-steel">
                      {p.tanggal_kerja} · {p.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {p.jam}
                      {p.divisi ? ` · ${p.divisi.nama}` : ''}
                    </p>
                  </div>
                  <LencanaStatus status={p.status} />
                </div>
                <Button size="sm" variant="outline" onClick={() => setIdPutus(p.id)} className="mt-2">
                  Periksa
                </Button>
              </li>
            ))}
          </ul>
          <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm text-steel">
            <p role="status">Total {meta?.total ?? 0} pengajuan</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setHalaman((h) => Math.max(1, h - 1))} disabled={halaman <= 1}>
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHalaman((h) => h + 1)}
                disabled={meta != null && halaman * meta.per_page >= meta.total}
              >
                Berikutnya
              </Button>
            </div>
          </nav>
        </>
      )}

      <LembarPutusanKoreksi id={idPutus} pemeriksa="kelola" tutup={() => setIdPutus(null)} segarkan={() => void daftar.refetch()} />
    </div>
  );
}
