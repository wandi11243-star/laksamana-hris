import type { MutasiItem, SaldoRow } from '@laksamana/api';
import { pesanError } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { StatusAsync } from '../../komponen/StatusAsync';
import { labelTanggalPanjang } from '@/lib/tanggal-wib';
import { isEarnPH, kedaluwarsaTerdekat, labelSisaHari, sisaHariHangus } from './saldo-helpers';

export const BATAS_RIWAYAT = 200;

type FilterJenis = '' | 'CUTI' | 'PH';

export function labelSumberMutasi(sumber: string): string {
  if (sumber === 'CUTI_BULANAN') return 'Jatah bulanan';
  return sumber;
}

// Body of the history drawer: balance summary, type filter, ledger and the
// per-row expiry correction. The drawer shell (LembarBawah) and every write
// dialog stay in Saldo.tsx; this component only reports intent upward.
export function PanelRiwayatSaldo({
  baris,
  mutasi,
  total,
  status,
  galat,
  jenis,
  ubahJenis,
  bolehUbah,
  sibukEkspor,
  sesuaikan,
  ekspor,
  koreksi,
  muatUlang,
}: {
  baris: SaldoRow | null;
  mutasi: MutasiItem[];
  /** Mutation count before the display cap. */
  total: number;
  status: 'memuat' | 'siap' | 'gagal';
  galat: unknown;
  jenis: FilterJenis;
  ubahJenis: (j: FilterJenis) => void;
  bolehUbah: boolean;
  sibukEkspor: boolean;
  sesuaikan: () => void;
  ekspor: () => void;
  koreksi: (m: MutasiItem) => void;
  muatUlang: () => void;
}) {
  const sisaHangus = baris ? sisaHariHangus(baris) : null;
  const tanggalHangus = baris ? kedaluwarsaTerdekat(baris) : null;
  return (
    <div className="flex flex-col gap-4 pt-2">
      {baris && (
        <section aria-label="Ringkasan saldo" className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-surface p-3">
            <p className="text-xs font-medium text-steel">Cuti</p>
            <p className="mt-1 text-lg font-semibold tracking-tight text-ink">
              {baris.CUTI.saldo} <span className="text-sm font-normal text-steel">/ {baris.CUTI.jatah_tahunan}</span>
            </p>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <p className="text-xs font-medium text-steel">PH</p>
            <p className="mt-1 text-lg font-semibold tracking-tight text-ink">{baris.PH.saldo}</p>
          </div>
          <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface p-3">
            <div>
              <p className="text-xs font-medium text-steel">Hangus terdekat</p>
              <p className="mt-1 text-sm font-semibold text-ink">{tanggalHangus ? labelTanggalPanjang(tanggalHangus) : '—'}</p>
            </div>
            {sisaHangus !== null && <Badge variant="tunggu">{labelSisaHari(sisaHangus)}</Badge>}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        {bolehUbah && <Button onClick={sesuaikan}>Sesuaikan saldo</Button>}
        <Button variant="outline" onClick={ekspor} disabled={sibukEkspor || status !== 'siap'}>
          {sibukEkspor ? 'Mengekspor…' : 'Ekspor riwayat'}
        </Button>
      </div>

      <ToggleGroup
        aria-label="Jenis saldo"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[jenis === '' ? 'semua' : jenis]}
        onSelectionChange={(k) => {
          const v = [...k][0];
          ubahJenis(v === 'CUTI' || v === 'PH' ? v : '');
        }}
      >
        <ToggleGroupItem id="semua">Semua</ToggleGroupItem>
        <ToggleGroupItem id="CUTI">Cuti</ToggleGroupItem>
        <ToggleGroupItem id="PH">PH</ToggleGroupItem>
      </ToggleGroup>

      {status !== 'siap' ? (
        <StatusAsync
          status={status}
          kosong={false}
          salah={galat ? pesanError((galat as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : 'Gagal memuat riwayat.'}
          cobaLagi={muatUlang}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : mutasi.length === 0 ? (
        <p role="status" className="text-sm text-steel">Belum ada mutasi.</p>
      ) : (
        <>
          {total > BATAS_RIWAYAT && <p className="text-xs text-steel">{`Menampilkan ${BATAS_RIWAYAT} terbaru dari ${total} mutasi.`}</p>}
          <ul aria-label="Daftar mutasi" className="flex flex-col">
            {mutasi.map((m) => (
              <li key={m.id} className="flex flex-col gap-1 border-b border-hairline-soft py-3 last:border-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-ink">
                    {m.jenis === 'CUTI' ? 'Cuti' : m.jenis}{' '}
                    <span className={m.delta > 0 ? 'text-moss-dark' : 'text-coral-dark'}>
                      {m.delta > 0 ? '+' : ''}{m.delta} hari
                    </span>
                  </p>
                  <p className="text-xs text-steel">{labelTanggalPanjang(m.tanggal)}</p>
                </div>
                <p className="text-xs text-steel">
                  {labelSumberMutasi(m.sumber)}
                  {m.kedaluwarsa ? ` · hangus ${m.kedaluwarsa}` : ''}
                  {m.catatan !== '' ? ` · ${m.catatan}` : ''}
                </p>
                {bolehUbah && isEarnPH(m) && (
                  <div>
                    <Button size="sm" variant="outline" onClick={() => koreksi(m)}>
                      Koreksi kedaluwarsa
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
