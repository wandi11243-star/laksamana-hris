import { ArrowRight, Download, FileText, Warning } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import type { BarisRun, RunBaca } from '../../../lib/payroll-api';

export interface Tahap3SusunDrafProps {
  run: RunBaca | null;
  baris: BarisRun[];
  susun: () => void;
  ekspor: () => void;
  sibuk: boolean;
  eksporSibuk: boolean;
  perluSusun: boolean;
  terkunci: boolean;
  financeSaja: boolean;
  berubah: boolean;
  rp: (n: number) => string;
  rpKurang: (n: number) => string;
  kodeKomponenUnik: { kode: string; nama: string }[];
  adaTunjanganJabatan: boolean;
  adaTransportMakan: boolean;
  adaTunjanganKehadiran: boolean;
  adaUangMakan: boolean;
  adaLembur: boolean;
  adaThr: boolean;
  adaKlaim: boolean;
  adaRapel: boolean;
  adaBonus: boolean;
  adaPajak: boolean;
  adaBpjs: boolean;
  adaPotonganLain: boolean;
  adaDenda: boolean;
  onLanjut: () => void;
}

export function Tahap3SusunDraf({
  run,
  baris,
  susun,
  ekspor,
  sibuk,
  eksporSibuk,
  perluSusun,
  terkunci,
  financeSaja,
  berubah,
  rp,
  rpKurang,
  kodeKomponenUnik,
  adaTunjanganJabatan,
  adaTransportMakan,
  adaTunjanganKehadiran,
  adaUangMakan,
  adaLembur,
  adaThr,
  adaKlaim,
  adaRapel,
  adaBonus,
  adaPajak,
  adaBpjs,
  adaPotonganLain,
  adaDenda,
  onLanjut,
}: Tahap3SusunDrafProps) {
  const drafTersimpan = Boolean(run && run.status !== 'BELUM');
  const perluSusunUlang = drafTersimpan && (run?.draf_berubah === true || berubah);

  return (
    <section aria-label="3. Susun draf dan pratinjau slip" className={`${cardVariants()} flex flex-col gap-4`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-yellow-dark">TAHAP 3</span>
            <CardTitle className="text-xl">Susun Draf Gaji Bersih (THP)</CardTitle>
          </div>
          <p className="mt-1 text-sm text-steel">
            Hitungan gaji per kru berdasarkan struktur resmi, lembur/klaim yang disetujui, dan absensi bulan ini.
          </p>
        </div>

        {drafTersimpan && !perluSusunUlang && (
          <Button onClick={onLanjut} variant="outline" size="sm" className="self-start sm:self-auto shrink-0">
            Lanjut ke Pemeriksaan Finance
            <ArrowRight size={16} weight="bold" aria-hidden />
          </Button>
        )}
      </div>

      {/* Peringatan Draf Perlu Disusun Ulang (Hanya kalau draf tersimpan sudah ada dan berubah) */}
      {perluSusunUlang && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-coral-light bg-coral-light/30 p-3.5 text-sm text-coral-dark"
        >
          <Warning size={20} className="shrink-0 mt-0.5 text-coral-dark" aria-hidden />
          <div>
            <p className="font-semibold">Draf perlu disusun ulang</p>
            <p className="text-xs text-coral-dark/90 mt-0.5">
              Data (kehadiran, struktur gaji, bonus/potongan, lembur, atau klaim) berubah sejak draf terakhir disimpan.
              Tekan <strong>Susun ulang draf</strong> agar perhitungan terbaru tersimpan di server.
            </p>
          </div>
        </div>
      )}

      {/* Ringkasan Total THP (Hanya Tampil Bila Draf Sudah Disimpan) */}
      {drafTersimpan ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-surface p-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-steel">
              Total Gaji Bersih (THP) {terkunci ? 'Terkunci' : 'Draf'}
            </span>
            <p className="text-2xl font-bold tracking-tight text-ink mt-0.5">
              {rp(run?.total_thp ?? 0)}
            </p>
            <span className="text-xs text-steel">
              Total {baris.length} kru terdaftar dalam draf gaji ini.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!terkunci && !financeSaja && (
              <Button
                onClick={() => void susun()}
                disabled={sibuk || baris.length === 0}
                variant={perluSusun ? 'default' : 'outline'}
              >
                <FileText size={18} aria-hidden />
                {sibuk ? 'Menyusun…' : 'Susun ulang draf'}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => void ekspor()}
              disabled={eksporSibuk || baris.length === 0}
            >
              <Download size={18} aria-hidden />
              {eksporSibuk ? 'Mengekspor…' : 'Unduh Excel Draf'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-hairline bg-surface-soft p-6 text-center">
          <FileText size={32} className="text-steel" aria-hidden />
          <div>
            <h3 className="text-base font-semibold text-ink">Draf Gaji Belum Disusun</h3>
            <p className="text-xs text-steel max-w-md mt-1">
              Total THP baru akan dihitung dan ditampilkan setelah Anda menyusun draf pertama kali.
            </p>
          </div>
          {!terkunci && !financeSaja && (
            <Button
              onClick={() => void susun()}
              disabled={sibuk || baris.length === 0}
              className="mt-1"
            >
              <FileText size={18} aria-hidden />
              {sibuk ? 'Menyusun draf…' : 'Susun draf'}
            </Button>
          )}
        </div>
      )}

      {/* Tabel Slip Gaji Per Kru (Hanya tampil bila draf tersimpan sudah ada) */}
      {drafTersimpan && baris.length > 0 && (
        <div className="w-full overflow-x-auto rounded-xl border border-hairline">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-hairline bg-surface text-steel">
                <th scope="col" className="py-2.5 px-3 font-semibold">Kru</th>
                <th scope="col" className="py-2.5 px-2 text-right font-semibold">Pokok</th>
                {kodeKomponenUnik.map((k) => (
                  <th key={k.kode} scope="col" className="py-2.5 px-2 text-right font-semibold">
                    {k.nama}
                  </th>
                ))}
                {adaTunjanganJabatan && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Tunj. jabatan</th>}
                {adaTransportMakan && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Transport + makan</th>}
                {adaTunjanganKehadiran && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Tunj. kehadiran</th>}
                {adaUangMakan && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Uang makan</th>}
                {adaLembur && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Lembur</th>}
                {adaThr && <th scope="col" className="py-2.5 px-2 text-right font-semibold">THR</th>}
                {adaKlaim && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Klaim</th>}
                {adaRapel && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Rapel</th>}
                {adaBonus && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Bonus</th>}
                {adaPajak && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Tunjangan pajak</th>}
                {adaPajak && <th scope="col" className="py-2.5 px-2 text-right font-semibold" title="PPh 21 dengan tarif efektif rata-rata (TER)">PPh 21</th>}
                {adaBpjs && <th scope="col" className="py-2.5 px-2 text-right font-semibold">BPJS karyawan</th>}
                {adaPotonganLain && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Potongan</th>}
                {adaDenda && <th scope="col" className="py-2.5 px-2 text-right font-semibold">Denda</th>}
                <th scope="col" className="py-2.5 px-3 text-right font-bold text-ink" title="Take home pay: yang diterima karyawan">Gaji bersih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {baris.map((b) => {
                const { kru, nama, slip, tambahan, potonganLain, komponen, uangMakan } = b;
                const punyaKomponen = Array.isArray(komponen) && komponen.length > 0;
                return (
                  <tr key={kru} className="hover:bg-surface text-[13px]">
                    <td className="py-2 px-3 font-medium text-ink">{nama}</td>
                    <td className="py-2 px-2 text-right font-mono">{rp(slip.pokok)}</td>
                    {kodeKomponenUnik.map((k) => {
                      const itemK = komponen?.find((x) => x.kode === k.kode);
                      return (
                        <td key={k.kode} className="py-2 px-2 text-right font-mono">
                          {rp(itemK?.nilai ?? 0)}
                        </td>
                      );
                    })}
                    {adaTunjanganJabatan && (
                      <td className="py-2 px-2 text-right font-mono">
                        {rp(punyaKomponen ? 0 : slip.tunjanganJabatan)}
                      </td>
                    )}
                    {adaTransportMakan && (
                      <td className="py-2 px-2 text-right font-mono">
                        {rp(punyaKomponen ? 0 : slip.transportMakan)}
                      </td>
                    )}
                    {adaTunjanganKehadiran && (
                      <td className="py-2 px-2 text-right font-mono">
                        {rp(punyaKomponen ? 0 : slip.tunjanganKehadiran)}
                      </td>
                    )}
                    {adaUangMakan && <td className="py-2 px-2 text-right font-mono">{rp(uangMakan)}</td>}
                    {adaLembur && <td className="py-2 px-2 text-right font-mono">{rp(slip.lembur)}</td>}
                    {adaThr && <td className="py-2 px-2 text-right font-mono">{rp(slip.thr)}</td>}
                    {adaKlaim && <td className="py-2 px-2 text-right font-mono">{rp(slip.klaim)}</td>}
                    {adaRapel && <td className="py-2 px-2 text-right font-mono">{rp(slip.rapel)}</td>}
                    {adaBonus && (
                      <td className="py-2 px-2 text-right font-mono">
                        {rp(tambahan.reduce((n, t) => n + t.nominal, 0))}
                      </td>
                    )}
                    {adaPajak && <td className="py-2 px-2 text-right font-mono">{rp(slip.tunjanganPajak)}</td>}
                    {adaPajak && <td className="py-2 px-2 text-right font-mono">{rp(slip.pphTer)}</td>}
                    {adaBpjs && (
                      <td className="py-2 px-2 text-right font-mono text-coral-dark">
                        {rpKurang(slip.bpjsKaryawan.total)}
                      </td>
                    )}
                    {adaPotonganLain && (
                      <td className="py-2 px-2 text-right font-mono text-coral-dark">
                        {rpKurang(potonganLain.reduce((n, p) => n + p.nominal, 0))}
                      </td>
                    )}
                    {adaDenda && (
                      <td className="py-2 px-2 text-right font-mono text-coral-dark">
                        {rpKurang(slip.dendaTelat + slip.dendaAlpa)}
                      </td>
                    )}
                    <td className="py-2 px-3 text-right font-mono font-bold text-ink">
                      {rp(slip.thp)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {drafTersimpan && (
              <tfoot>
                <tr className="border-t-2 border-hairline bg-surface font-semibold text-ink text-[13px]">
                  <td colSpan={2} className="py-2.5 px-3">
                    Total Gaji Bersih ({baris.length} kru)
                  </td>
                  <td
                    colSpan={
                      kodeKomponenUnik.length +
                      (adaTunjanganJabatan ? 1 : 0) +
                      (adaTransportMakan ? 1 : 0) +
                      (adaTunjanganKehadiran ? 1 : 0) +
                      (adaUangMakan ? 1 : 0) +
                      (adaLembur ? 1 : 0) +
                      (adaThr ? 1 : 0) +
                      (adaKlaim ? 1 : 0) +
                      (adaRapel ? 1 : 0) +
                      (adaBonus ? 1 : 0) +
                      (adaPajak ? 2 : 0) +
                      (adaBpjs ? 1 : 0) +
                      (adaPotonganLain ? 1 : 0) +
                      (adaDenda ? 1 : 0)
                    }
                  />
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-base text-ink">
                    {rp(run?.total_thp ?? 0)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  );
}
