import { Link } from 'react-router';
import { ArrowSquareOut, Bank, CheckCircle, Download, FileText, Warning } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import type { AturHalaman } from '../../../lib/halaman';
import { Paginasi } from '../../../komponen/Paginasi';
import type { BarisRun, RunBaca } from '../../../lib/payroll-api';

export interface Tahap6BayarProps {
  bulan: string;
  run: RunBaca | null;
  baris: BarisRun[];
  paginasi: AturHalaman & { total: number; sibuk: boolean };
  terkunci: boolean;
  financeSaja: boolean;
  unduhBank: () => void;
  ekspor: () => void;
  eksporSibuk: boolean;
  rapelKru: string;
  setRapelKru: (v: string) => void;
  rapelNominal: string;
  setRapelNominal: (v: string) => void;
  kirimRapel: () => void;
  sibuk: boolean;
  rp: (n: number) => string;
  // Account numbers follow the same eye as the amounts.
  rekeningTampil?: boolean;
}

export function Tahap6Bayar({
  bulan,
  run,
  baris,
  paginasi,
  terkunci,
  financeSaja,
  unduhBank,
  ekspor,
  eksporSibuk,
  rapelKru,
  setRapelKru,
  rapelNominal,
  setRapelNominal,
  kirimRapel,
  sibuk,
  rp,
  rekeningTampil = true,
}: Tahap6BayarProps) {
  const dariTalenta = run?.dariTalenta === true;
  const totalThp = run?.total_thp ?? 0;

  return (
    <section aria-label="5. Pembayaran dan slip gaji" className={`${cardVariants()} flex flex-col gap-5`}>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-yellow-dark">TAHAP 5</span>
          <CardTitle className="text-xl">Pembayaran &amp; Buka Slip</CardTitle>
        </div>
        <p className="text-sm text-steel">
          {dariTalenta
            ? 'Gaji bulan ini sudah dibayar lewat Talenta. Rinciannya disimpan sebagai catatan.'
            : 'Unduh file transfer bank, simpan berkas rekap resmi, buka slip per orang, atau catat rapel koreksi.'}
        </p>
      </div>

      {!terkunci && (
        <div className="flex items-start gap-3 rounded-xl border border-yellow-deep/30 bg-surface-yellow p-4 text-sm text-yellow-dark">
          <Warning size={20} weight="bold" className="shrink-0 mt-0.5" aria-hidden />
          <div>
            <p className="font-semibold text-ink">Gaji bulanan belum dikunci</p>
            <p className="mt-0.5 text-steel">
              File transfer bank dan slip gaji resmi baru dapat digunakan sepenuhnya setelah gaji bulanan dikunci pada Tahap 5. Anda tetap dapat melihat tautan laporan dan draf ekspor di bawah.
            </p>
          </div>
        </div>
      )}

      {/* Unduhan dan Ekspor */}
      <div className="rounded-xl border border-hairline bg-surface p-4">
        <h3 className="text-sm font-semibold text-ink">Unduhan &amp; Laporan</h3>
        <p className="mt-0.5 text-xs text-steel">
          File siap pakai untuk pembayaran payroll ke bank dan dokumentasi audit.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {terkunci && !dariTalenta && (
            <Button onClick={unduhBank} disabled={eksporSibuk} className="gap-2">
              <Bank size={18} aria-hidden />
              {eksporSibuk ? 'Menyiapkan…' : 'Unduh file bank BCA'}
            </Button>
          )}

          <Button variant="outline" onClick={ekspor} disabled={eksporSibuk || baris.length === 0} className="gap-2">
            <Download size={18} aria-hidden />
            {eksporSibuk ? 'Mengekspor…' : terkunci ? 'Ekspor Excel resmi' : 'Ekspor Excel draf'}
          </Button>

          <Button variant="ghost" asChild className="gap-2">
            <Link to={`/kelola/payroll/laporan?bulan=${encodeURIComponent(bulan)}`}>
              <FileText size={18} aria-hidden />
              Buka Laporan Payroll
              <ArrowSquareOut size={16} aria-hidden />
            </Link>
          </Button>
        </div>
      </div>

      {/* Daftar Slip Gaji Per Orang */}
      <div className="rounded-xl border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/60 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">Slip Gaji Kru ({paginasi.total})</h3>
            <p className="text-xs text-steel">
              Total payroll bulan ini: <strong className="text-ink">{rp(totalThp)}</strong>
            </p>
          </div>
          {terkunci && !dariTalenta && (
            <Badge variant="sukses" className="gap-1">
              <CheckCircle size={14} weight="fill" aria-hidden />
              Slip siap dilihat kru
            </Badge>
          )}
        </div>

        <div className="mt-3 divide-y divide-hairline/60">
          {baris.map((b) => (
            <div key={b.kru} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-ink truncate">{b.nama}</p>
                {!dariTalenta && <p className="text-xs text-steel">
                  {b.bank ? `${b.bank} · ${b.rekening ? (rekeningTampil ? b.rekening : '••••••') : 'Tanpa no rek'}` : 'Tanpa rekening'}
                </p>}
              </div>

              <div className="flex items-center gap-4">
                <span className="font-semibold text-ink">{rp(b.slip.thp)}</span>
                <Button variant="outline" size="sm" asChild>
                  <Link
                    to={`/kelola/payroll/slip/${encodeURIComponent(b.kru)}?bulan=${encodeURIComponent(run?.bulan ?? bulan)}`}
                    aria-label={`Lihat slip ${b.nama}`}
                  >
                    Buka slip
                    <ArrowSquareOut size={14} aria-hidden />
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
        {paginasi.total > 0 && <Paginasi {...paginasi} satuan="slip" className="mt-3" />}
      </div>

      {/* Rapel Koreksi */}
      {terkunci && !dariTalenta && !financeSaja && baris.length > 0 && (
        <div className="rounded-xl border border-hairline bg-surface p-4">
          <h3 className="text-sm font-semibold text-ink">Rapel Koreksi untuk Bulan Berikutnya</h3>
          <p className="mt-1 text-xs text-steel">
            Gaji bulan ini sudah terkunci dan tidak dapat diubah langsung. Jika ada kekurangan atau kelebihan bayar, catat di sini agar otomatis dihitung pada gaji bulan depan.
          </p>

          <CardContent className="mt-3 grid grid-cols-1 gap-3 p-0 md:grid-cols-2">
            <Label>
              Kru penerima rapel
              <NativeSelect value={rapelKru} onChange={(e) => setRapelKru(e.target.value)} aria-label="Kru rapel">
                <option value="">Pilih kru</option>
                {(run?.kru ?? []).map((b) => (
                  <option key={b.kru} value={b.kru}>
                    {b.nama}
                  </option>
                ))}
              </NativeSelect>
            </Label>
            <Label>
              Selisih nominal (Rp, bisa negatif)
              <Input
                inputMode="numeric"
                value={rapelNominal}
                onChange={(e) => setRapelNominal(e.target.value)}
                placeholder="Contoh: 50000 atau -20000"
              />
            </Label>
          </CardContent>

          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={kirimRapel} disabled={sibuk}>
              {sibuk ? 'Menyimpan…' : 'Kirim rapel'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
