import { InputUang } from '@/komponen/ui/isian-uang';
import { Link } from 'react-router';
import { ArrowRight, Plus, Trash, UserMinus, Wallet } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import type { BarisRun, ItemRun, KeluarBulanIni, UsulanPencairanCuti } from '../../../lib/payroll-api';
import { useHalamanLokal } from '../../../lib/halaman';
import { Paginasi } from '../../../komponen/Paginasi';

export interface ItemKru {
  tambahan: ItemRun[];
  potongan: ItemRun[];
}

export interface Tahap2BonusPotonganProps {
  /** Everyone in the run (names only). */
  baris: Pick<BarisRun, 'kru' | 'nama'>[];
  keluar: KeluarBulanIni[];
  pencairanCuti: UsulanPencairanCuti[];
  itemDari: (kru: string) => ItemKru;
  ubahItem: (kru: string, jenis: keyof ItemKru, daftar: ItemRun[]) => void;
  itemKru: string;
  setItemKru: (v: string) => void;
  itemJenis: keyof ItemKru;
  setItemJenis: (v: keyof ItemKru) => void;
  itemNama: string;
  setItemNama: (v: string) => void;
  itemNominal: string;
  setItemNominal: (v: string) => void;
  tambahItem: () => void;
  terkunci: boolean;
  financeSaja: boolean;
  rp: (n: number) => string;
  /** Feast date for automatic THR; '' = no automatic THR this month. */
  hariRaya: string;
  setHariRaya: (v: string) => void;
  thrHMinus: number;
  onLanjut: () => void;
}

export function Tahap2BonusPotongan({
  baris,
  keluar,
  pencairanCuti,
  itemDari,
  ubahItem,
  itemKru,
  setItemKru,
  itemJenis,
  setItemJenis,
  itemNama,
  setItemNama,
  itemNominal,
  setItemNominal,
  tambahItem,
  terkunci,
  financeSaja,
  rp,
  hariRaya,
  setHariRaya,
  thrHMinus,
  onLanjut,
}: Tahap2BonusPotonganProps) {
  const adaItemKru = baris.some(
    (b) => itemDari(b.kru).tambahan.length + itemDari(b.kru).potongan.length > 0,
  );

  const semuaItem = baris.flatMap((b) =>
    (['tambahan', 'potongan'] as const).flatMap((jenis) => itemDari(b.kru)[jenis].map((it, i) => ({ b, jenis, it, i }))),
  );
  const hal = useHalamanLokal(semuaItem);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Panel Usulan Pencairan Sisa Cuti (Bila ada) */}
      {!terkunci && !financeSaja && pencairanCuti.length > 0 && (
        <section aria-label="Usulan pencairan sisa cuti" className={`${cardVariants({ variant: 'kuning' })} flex flex-col gap-2.5`}>
          <div className="flex items-center gap-2">
            <Wallet size={18} className="text-yellow-dark" aria-hidden />
            <CardTitle className="text-base text-ink">Usulan Pencairan Sisa Cuti Akhir Tahun</CardTitle>
          </div>
          <p className="text-xs text-steel">
            Karyawan dengan sisa cuti melebihi batas terbawa tahunan. Kompensasi ditambahkan ke slip gaji periode Januari dan memotong saldo saat gaji bulanan dikunci.
          </p>
          <ul className="mt-1 flex flex-col gap-2">
            {pencairanCuti.map((p) => {
              const adaBaris = baris.some((b) => b.kru === p.userId);
              const sudah =
                p.ditambahkan ||
                itemDari(p.userId).tambahan.some(
                  (t) =>
                    t.nama === 'Pencairan sisa cuti' ||
                    (t.kompensasi_cuti_hari !== undefined && t.kompensasi_cuti_hari === p.hariUsulan),
                );

              return (
                <li
                  key={p.userId}
                  className="flex flex-col gap-2 rounded-xl border border-hairline bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-[13px] text-ink">
                    <p className="font-semibold">{p.nama}</p>
                    <p className="text-xs text-steel">
                      Sisa akhir tahun <strong>{p.sisaAkhirTahun} hari</strong> (batas terbawa {p.batas} hari) · usulan cair{' '}
                      <strong>{p.hariUsulan} hari</strong> × {rp(p.upahHarian)} ={' '}
                      <strong className="text-ink">{rp(p.usulan)}</strong>
                    </p>
                  </div>
                  {sudah ? (
                    <Badge variant="sukses">Pencairan ditambahkan</Badge>
                  ) : p.hariUsulan > 0 ? (
                    adaBaris ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          ubahItem(p.userId, 'tambahan', [
                            ...itemDari(p.userId).tambahan,
                            {
                              nama: 'Pencairan sisa cuti',
                              nominal: p.usulan,
                              kompensasi_cuti_hari: p.hariUsulan,
                            },
                          ])
                        }
                      >
                        Tambahkan ke Slip
                      </Button>
                    ) : (
                      <Link
                        className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
                        to={`/kelola/payroll/struktur?id=${encodeURIComponent(p.userId)}`}
                      >
                        Isi struktur gajinya dulu
                      </Link>
                    )
                  ) : (
                    <span className="text-xs text-steel">Tidak ada usulan</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 2. Panel Karyawan Keluar Bulan Ini (Bila ada) */}
      {!terkunci && !financeSaja && keluar.length > 0 && (
        <section aria-label="Karyawan keluar bulan ini" className={`${cardVariants({ variant: 'kuning' })} flex flex-col gap-2.5`}>
          <div className="flex items-center gap-2">
            <UserMinus size={18} className="text-yellow-dark" aria-hidden />
            <CardTitle className="text-base text-ink">Karyawan Keluar Bulan Ini</CardTitle>
          </div>
          <p className="text-xs text-steel">
            Gaji akhir mengikuti hari kerjanya sampai tanggal keluar. Kompensasi sisa cuti hanya dibayar kalau ditambahkan di sini; saldo terpotong saat gaji bulanan dikunci.
          </p>
          <ul className="mt-1 flex flex-col gap-2">
            {keluar.map((k) => {
              const adaBaris = baris.some((b) => b.kru === k.userId);
              const sudah = itemDari(k.userId).tambahan.some((t) => (t.kompensasi_cuti_hari ?? 0) > 0);

              return (
                <li
                  key={k.userId}
                  className="flex flex-col gap-2 rounded-xl border border-hairline bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-[13px] text-ink">
                    <p className="font-semibold">{k.nama} · keluar {k.tanggalKeluar}</p>
                    <p className="text-xs text-steel">
                      {k.sisaCuti > 0
                        ? `Sisa cuti ${k.sisaCuti} hari × ${rp(k.upahHarian)} = ${rp(k.usulanKompensasi)}`
                        : 'Tidak ada sisa cuti.'}
                    </p>
                  </div>
                  {sudah ? (
                    <Badge variant="sukses">Kompensasi ditambahkan</Badge>
                  ) : k.sisaCuti > 0 ? (
                    adaBaris ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          ubahItem(k.userId, 'tambahan', [
                            ...itemDari(k.userId).tambahan,
                            {
                              nama: `Kompensasi sisa cuti (${k.sisaCuti} hari)`,
                              nominal: k.usulanKompensasi,
                              kompensasi_cuti_hari: k.sisaCuti,
                            },
                          ])
                        }
                      >
                        Tambahkan kompensasi
                      </Button>
                    ) : (
                      <Link
                        className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}
                        to={`/kelola/payroll/struktur?id=${encodeURIComponent(k.userId)}`}
                      >
                        Isi struktur gajinya dulu
                      </Link>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* THR lives with the other extra payments: HR sets it before the draft. */}
      {!financeSaja && (
        <section aria-label="THR" className={`${cardVariants()} flex flex-col gap-3`}>
          <CardTitle className="text-xl">THR</CardTitle>
          <Label className="max-w-xs">
            Hari Raya
            <Input type="date" value={hariRaya} onChange={(e) => setHariRaya(e.target.value)} disabled={terkunci} />
          </Label>
          <p className="max-w-prose text-sm text-slate">
            THR proporsional ikut bila bulan gaji dalam H-{thrHMinus} Hari Raya. Kosongkan kalau bulan ini tanpa THR
            otomatis, atau isi nominal THR per kru di tahap 1.
          </p>
        </section>
      )}

      {/* 3. Form Bonus dan Potongan */}
      <section aria-label="Bonus dan potongan" className={`${cardVariants()} flex flex-col gap-4`}>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-yellow-dark">TAHAP 2</span>
              <CardTitle className="text-xl">Bonus dan Potongan Bulan Ini</CardTitle>
            </div>
            <p className="mt-1 text-sm text-steel">
              Hanya untuk bulan ini. Service charge diisi di sini per bulan. Masuk ke slip setelah draf disusun.
            </p>
          </div>
          <Button onClick={onLanjut} variant="outline" size="sm" className="self-start sm:self-auto shrink-0">
            Lanjut ke Susun Draf
            <ArrowRight size={16} weight="bold" aria-hidden />
          </Button>
        </div>

        {!terkunci && !financeSaja && baris.length > 0 && (
          <div className="rounded-xl border border-hairline bg-surface p-4">
            <h3 className="text-sm font-semibold text-ink">Tambah Penyesuaian Baru</h3>
            <CardContent className="mt-2 grid grid-cols-1 gap-3 p-0 md:grid-cols-[1fr_130px_1fr_140px_auto] md:items-end">
              <Label>
                Kru
                <NativeSelect
                  value={itemKru}
                  onChange={(e) => setItemKru(e.target.value)}
                  aria-label="Kru bonus atau potongan"
                >
                  <option value="">Pilih kru</option>
                  {baris.map((b) => (
                    <option key={b.kru} value={b.kru}>{b.nama}</option>
                  ))}
                </NativeSelect>
              </Label>

              <Label>
                Jenis
                <NativeSelect
                  value={itemJenis}
                  onChange={(e) => setItemJenis(e.target.value as keyof ItemKru)}
                  aria-label="Jenis penyesuaian"
                >
                  <option value="tambahan">+ Bonus</option>
                  <option value="potongan">− Potongan</option>
                </NativeSelect>
              </Label>

              <Label>
                Keterangan
                <Input
                  value={itemNama}
                  maxLength={64}
                  onChange={(e) => setItemNama(e.target.value)}
                  placeholder="Contoh: Bonus Event Wedding"
                />
              </Label>

              <Label>
                Nominal (Rp)
                <InputUang
                  value={itemNominal}
                  onValueChange={(n) => setItemNominal(n === null ? '' : String(n))}
                  placeholder="0"
                />
              </Label>

              <Button onClick={tambahItem} size="sm" className="h-10">
                <Plus size={16} aria-hidden />
                Tambah
              </Button>
            </CardContent>
          </div>
        )}

        {/* Daftar Item Penyesuaian yang Ada */}
        {adaItemKru ? (
          <div className="w-full overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full min-w-[560px] border-collapse text-left text-[13px] tabular-nums">
              <thead>
                <tr className="border-b border-hairline bg-surface text-steel">
                  <th scope="col" className="px-4 py-3 font-semibold">Kru</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Jenis</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Keterangan</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Nominal</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {hal.tampil.map(({ b, jenis, it, i }) => (
                      <tr key={`${b.kru}-${jenis}-${i}`} className="hover:bg-surface">
                        <td className="px-4 py-3 font-medium text-ink">
                          <span className="sr-only">{b.nama} · {it.nama}</span>
                          <span>{b.nama}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${
                              jenis === 'tambahan'
                                ? 'bg-teal-light text-moss-dark'
                                : 'bg-coral-light text-coral-dark'
                            }`}
                          >
                            {jenis === 'tambahan' ? '+ Bonus' : '− Potongan'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate">
                          {it.nama}
                          {it.kompensasi_cuti_hari !== undefined && (
                            <span className="text-xs text-steel ml-1">
                              ({it.kompensasi_cuti_hari} hr cuti)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium whitespace-nowrap text-ink">
                          {jenis === 'potongan' ? '−' : '+'}{rp(it.nominal)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {!terkunci && !financeSaja ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                ubahItem(
                                  b.kru,
                                  jenis,
                                  itemDari(b.kru)[jenis].filter((_, idx) => idx !== i),
                                )
                              }
                              aria-label={`Hapus ${it.nama} untuk ${b.nama}`}
                              className="h-7 px-2 text-xs text-coral-dark hover:bg-coral-light"
                            >
                              <Trash size={14} aria-hidden />
                              Hapus
                            </Button>
                          ) : (
                            <span className="text-xs text-steel">—</span>
                          )}
                        </td>
                      </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-4 text-center text-sm text-steel">
            Belum ada bonus atau potongan tambahan yang dicatat untuk bulan ini.
          </p>
        )}
        {adaItemKru && <Paginasi {...hal} satuan="penyesuaian" />}
      </section>
    </div>
  );
}
