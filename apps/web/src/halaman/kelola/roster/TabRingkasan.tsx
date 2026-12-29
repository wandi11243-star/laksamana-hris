import type { DwOverview, RosterRingkasan } from '@laksamana/api';
import { ArrowRight, CheckCircle, Clock, WarningCircle } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { Paginasi } from '../../../komponen/Paginasi';
import type { AturHalaman } from '../../../lib/halaman';
import { ringkasDwDivisi } from '../../../lib/dw';
import { inisial, tintDivisi } from '../organisasi/warna';

type DivisiRingkasan = RosterRingkasan['divisi'][number];

// Tab Ringkasan: kelengkapan per divisi + tenggat + tanda selesai.
// Murni tampil; query dan aksi tulis milik Roster.
export function TabRingkasan({ bulan, gantiBulan, menunggu, gagal, data, muatUlang, hal, total, belum, sibuk, tglHariIni, dw, bukaDivisi, ubahSelesai, mintaKonfirmasi }: {
  bulan: string;
  gantiBulan: (bulan: string) => void;
  menunggu: boolean;
  gagal: boolean;
  /** One page of divisions; `total` and `belum` count all of them. */
  data: RosterRingkasan | undefined;
  hal: AturHalaman;
  total: number;
  belum: number;
  sibuk?: boolean;
  muatUlang: () => void;
  tglHariIni?: string;
  /** DW of the month; absent without DW access, which hides the DW column. */
  dw?: DwOverview | null;
  bukaDivisi: (kode: string) => void;
  ubahSelesai: (selesai: boolean, target?: DivisiRingkasan) => void;
  mintaKonfirmasi: (d: DivisiRingkasan) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-ink text-lg font-bold lg:text-xl">
          Kelengkapan {new Intl.DateTimeFormat('id-ID', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          }).format(new Date(`${bulan}-01T12:00:00Z`))}
        </h2>
        <Label className="w-48">Bulan<Input type="month" value={bulan} onChange={(e) => gantiBulan(e.target.value)} /></Label>
      </div>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yellow-deep bg-surface-yellow p-4">
          <div>
            <p className="font-semibold text-ink">
              Tenggat {new Date(`${data.tenggat}T12:00:00`).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
            <p className="text-sm text-steel">
              Pastikan seluruh divisi menyelesaikan pengisian roster sebelum tenggat waktu.
            </p>
          </div>
          <span className="rounded-field bg-gold-soft px-4 py-2 text-sm font-semibold text-ink">
            {belum} divisi belum selesai
          </span>
        </div>
      )}
      {menunggu || gagal || !data ? (
        <StatusAsync
          status={menunggu ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat ringkasan roster."
          cobaLagi={muatUlang}
          offline={!navigator.onLine}
        >
          {() => null}
        </StatusAsync>
      ) : total === 0 ? (
        <Card asChild><p role="status" className="text-sm text-steel">Belum ada Divisi roster.</p></Card>
      ) : (
        <div className="w-full max-w-full overflow-x-auto rounded-xl border border-hairline bg-canvas">
          <Table className={dw ? 'min-w-[66rem]' : 'min-w-[58rem]'}>
            <TableHeader>
              <TableRow>
                <TableHead>Divisi</TableHead><TableHead>Terisi</TableHead><TableHead>Kosong</TableHead>
                <TableHead>Peringatan</TableHead>{dw && <TableHead>Pekerja harian</TableHead>}<TableHead>Simpan terakhir</TableHead><TableHead>Status</TableHead><TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>{data.divisi.map((d) => {
              const tanpaPosisi = d.sel_wajib === 0;
              return (
              <TableRow key={d.divisi_id}>
                <TableCell className="font-medium">
                  <span className={cn('mr-2 inline-grid size-10 place-items-center rounded-full text-xs', tintDivisi(d.kode))}>
                    {inisial(d.divisi)}
                  </span>
                  {d.divisi}
                  <span className="block pl-12 text-xs font-normal text-steel">
                    {d.kepala.map((k) => k.nama).join(', ') || 'Belum ada kepala'}
                  </span>
                </TableCell>
                <TableCell>
                  {tanpaPosisi ? (
                    <span className="text-xs text-steel">Belum ada posisi</span>
                  ) : (
                    <div className="min-w-36">
                      <div
                        className="h-2 overflow-hidden rounded-full bg-surface"
                        role="progressbar"
                        aria-label={`Kelengkapan ${d.divisi}`}
                        aria-valuenow={d.persen}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span className="block h-full bg-gold" style={{ width: `${d.persen}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-steel">{d.persen}% · {d.sel_terisi}/{d.sel_wajib} shift</p>
                    </div>
                  )}
                </TableCell>
                <TableCell>{tanpaPosisi ? '—' : d.sel_kosong}</TableCell>
                <TableCell>
                  {tanpaPosisi
                    ? 'Belum ada posisi.'
                    : d.sel_kosong > 0
                      ? `Masih ada ${d.sel_kosong} sel kosong.`
                      : d.peringatan > 0
                        ? `${d.peringatan} peringatan.`
                        : 'Semua posisi terisi.'}
                </TableCell>
                {dw && (() => {
                  const r = ringkasDwDivisi(dw.ajuan, [d.kode, d.divisi], bulan);
                  return (
                    <TableCell>
                      {r.shift === 0 && r.menunggu === 0 ? <span className="text-steel">–</span> : (
                        <span className="flex flex-col gap-1">
                          <span className="inline-flex w-fit rounded-md bg-surface-pricing px-2.5 py-0.5 text-xs font-medium text-blue-pressed">{r.shift} shift DW</span>
                          {r.menunggu > 0 && <span className="inline-flex w-fit rounded-md bg-surface-yellow px-2.5 py-0.5 text-xs font-medium text-yellow-dark">{r.menunggu} menunggu</span>}
                        </span>
                      )}
                    </TableCell>
                  );
                })()}
                <TableCell>
                  {d.simpan_terakhir ? <>
                    <time dateTime={new Date(d.simpan_terakhir.at).toISOString()}>
                      {new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' }).format(-Math.floor((Date.now() - d.simpan_terakhir.at) / 86400000), 'day')}
                    </time>
                    <span className="block text-xs text-steel">oleh {d.simpan_terakhir.oleh}</span>
                  </> : 'Belum ada'}
                </TableCell>
                <TableCell>
                  {tanpaPosisi ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-steel">
                      Belum ada posisi
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${!data.terkunci && !d.selesai && tglHariIni != null && tglHariIni > data.tenggat ? 'bg-coral-light text-coral-dark' : d.selesai ? 'bg-teal-light text-moss-dark' : 'bg-surface-yellow text-yellow-dark'}`}>
                      {d.selesai ? (
                        <CheckCircle size={16} aria-hidden />
                      ) : !data.terkunci && tglHariIni != null && tglHariIni > data.tenggat ? (
                        <WarningCircle size={16} aria-hidden />
                      ) : (
                        <Clock size={16} aria-hidden />
                      )}
                      {d.selesai
                        ? 'Selesai dicek'
                        : !data.terkunci && tglHariIni != null && tglHariIni > data.tenggat
                          ? 'Lewat tenggat'
                          : 'Belum'}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      onClick={() => bukaDivisi(d.kode)}
                    >
                      Buka roster <ArrowRight size={16} aria-hidden />
                    </Button>
                    {!data.terkunci && !tanpaPosisi && <Button variant="ghost" size="sm" onClick={() => {
                      if (d.selesai) void ubahSelesai(false, d);
                      else if (d.sel_kosong > 0) { mintaKonfirmasi(d); }
                      else void ubahSelesai(true, d);
                    }}>{d.selesai ? 'Batalkan selesai' : 'Tandai selesai'}</Button>}
                  </div>
                </TableCell>
              </TableRow>
              );
            })}</TableBody>
          </Table>
        </div>
      )}
      {data && <Paginasi {...hal} total={total} satuan="divisi" sibuk={sibuk} />}
    </div>
  );
}
