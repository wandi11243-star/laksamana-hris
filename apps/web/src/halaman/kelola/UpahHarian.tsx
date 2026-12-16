import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  Check,
  Download,
  WarningCircle,
} from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/komponen/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/komponen/ui/table';
import { DialogFoto } from '../../komponen/DialogFoto';
import { pratinjauTerlindungi } from '../../lib/unduh';
import { useQueryAman } from '../../lib/query-aman';
import {
  bacaUpahHarian,
  BULAN,
  geserMinggu,
  labelMinggu,
  parseYMD,
  seninDari,
  setujuiUpahHarian,
  tandaiUpahHarian,
  unduhUpahHarian,
  type KetukanShift,
  type ShiftRincian,
  type TujuanTransfer,
  type UpahHarianData,
} from '../../lib/upah-harian-api';

/** Per-shift wage approval: the DW sees an amount only after HR approves it. */
interface AksiSetuju {
  boleh: boolean;
  sibuk: boolean;
  /** True for the button whose shifts are being saved. */
  memproses: (ids: string[]) => boolean;
  ubah: (ajuanIds: string[], nyala: boolean) => void;
}

/** Paid shifts whose amount the DW cannot see yet. */
const belumDisetujui = (rincian: ShiftRincian[]) =>
  rincian.filter((s) => s.dibayar && s.upah_terlihat === false);

/** Wage approval of a whole destination, readable without opening its shifts. */
function StatusSetuju({ tujuan }: { tujuan: TujuanTransfer }) {
  const shift = tujuan.orang.flatMap((o) => o.rincian).filter((s) => s.dibayar && s.upah_terlihat !== undefined);
  if (shift.length === 0) return null;
  const sudah = shift.filter((s) => s.upah_terlihat);
  if (sudah.length < shift.length) {
    return <Badge variant="tunggu">{sudah.length === 0 ? 'Belum disetujui' : `Disetujui ${sudah.length} dari ${shift.length} shift`}</Badge>;
  }
  const oleh = [...new Set(sudah.flatMap((s) => (s.upah_setuju?.oleh ? [s.upah_setuju.oleh] : [])))];
  return <Badge variant="sukses">{oleh.length > 0 ? `Disetujui ${oleh.join(', ')}` : 'Disetujui'}</Badge>;
}

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function formatTglShift(tgl: string): string {
  const [y, m, d] = parseYMD(tgl);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const hari = HARI[dt.getUTCDay()] ?? '';
  const bulan = BULAN[m - 1] ?? '';
  return `${hari}, ${d} ${bulan}`;
}

function labelTujuanTeks(t: TujuanTransfer): string {
  if (!t.nomor || t.nomor.trim() === '') {
    return `${t.atas_nama} (nomor belum diisi)`;
  }
  let prefix = t.jenis;
  if (t.jenis.toUpperCase() === 'BANK') {
    prefix = t.bank || 'Bank';
  } else if (t.jenis.toUpperCase() === 'GOPAY') {
    prefix = 'GoPay';
  } else if (t.jenis.toUpperCase() === 'DANA') {
    prefix = 'DANA';
  }
  return `${prefix} ${t.nomor} a.n. ${t.atas_nama}`;
}

function labelKehadiran(hadir: string): { teks: string; variant: 'sukses' | 'tunggu' | 'tolak' | 'netral' } {
  switch (hadir) {
    case 'HADIR':
      return { teks: 'Hadir', variant: 'sukses' };
    case 'TELAT':
      return { teks: 'Telat', variant: 'tunggu' };
    case 'ALFA':
      return { teks: 'Tidak hadir', variant: 'tolak' };
    default:
      return { teks: 'Belum dikonfirmasi', variant: 'netral' };
  }
}

function formatTanggalLunas(ms: number): string {
  const dt = new Date(ms);
  return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function UpahHarian() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const mingguIni = seninDari(new Date().toISOString());
  const seninParam = searchParams.get('senin');
  const seninAktif =
    seninParam && /^\d{4}-\d{2}-\d{2}$/.test(seninParam) && seninDari(seninParam) === seninParam
      ? seninParam
      : mingguIni;

  const [filterJenis, setFilterJenis] = useState<'semua' | 'bank' | 'gopay' | 'dana'>('semua');
  const [dibuka, setDibuka] = useState<Record<string, boolean>>({});
  const [konfirmasiBatal, setKonfirmasiBatal] = useState<TujuanTransfer | null>(null);
  const [eksporSibuk, setEksporSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [sibukSetuju, setSibukSetuju] = useState<string | null>(null);
  const [memproses, setMemproses] = useState<ReadonlySet<string>>(new Set());

  const q = useQueryAman(['upah-harian', seninAktif], () => bacaUpahHarian(seninAktif));
  const data = q.data ?? null;

  const setSenin = (senin: string) => {
    setSearchParams({ senin });
  };

  const toggleBuka = (kunci: string) => {
    setDibuka((prev) => ({ ...prev, [kunci]: !prev[kunci] }));
  };

  // Money marks are not optimistic: the row changes only after the server saved.
  const ubahTandai = async (kunci: string, nyala: boolean) => {
    if (memproses.has(kunci)) return;
    const target = data?.tujuan.find((t) => t.kunci === kunci);
    if (!target) return;

    setGalat('');
    setMemproses((m) => new Set(m).add(kunci));
    try {
      const hasil = await tandaiUpahHarian(seninAktif, kunci, nyala);
      const delta = target.total;
      queryClient.setQueryData<UpahHarianData>(['upah-harian', seninAktif], (curr) => {
        if (!curr) return curr;
        return {
          ...curr,
          ringkasan: {
            ...curr.ringkasan,
            sudah_transfer: nyala ? curr.ringkasan.sudah_transfer + 1 : Math.max(0, curr.ringkasan.sudah_transfer - 1),
            sisa: nyala ? Math.max(0, curr.ringkasan.sisa - delta) : curr.ringkasan.sisa + delta,
          },
          tujuan: curr.tujuan.map((t) => (t.kunci === kunci ? { ...t, lunas: hasil.lunas } : t)),
        };
      });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal memperbarui status transfer.');
    } finally {
      setMemproses((m) => {
        const sisa = new Set(m);
        sisa.delete(kunci);
        return sisa;
      });
    }
  };

  const ubahSetuju = async (ajuanIds: string[], nyala: boolean) => {
    if (sibukSetuju !== null || ajuanIds.length === 0) return;
    setSibukSetuju(ajuanIds.join());
    setGalat('');
    try {
      await setujuiUpahHarian(seninAktif, ajuanIds, nyala);
      await queryClient.invalidateQueries({ queryKey: ['upah-harian', seninAktif] });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan persetujuan upah.');
    } finally {
      setSibukSetuju(null);
    }
  };

  const jalankanUnduh = async () => {
    if (eksporSibuk) return;
    setEksporSibuk(true);
    setGalat('');
    try {
      await unduhUpahHarian(seninAktif);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal mengunduh CSV upah harian.');
    } finally {
      setEksporSibuk(false);
    }
  };

  const semuaTujuan = data?.tujuan ?? [];
  const hitung = {
    semua: semuaTujuan.length,
    bank: semuaTujuan.filter((t) => t.jenis.toUpperCase() === 'BANK').length,
    gopay: semuaTujuan.filter((t) => t.jenis.toUpperCase() === 'GOPAY').length,
    dana: semuaTujuan.filter((t) => t.jenis.toUpperCase() === 'DANA').length,
  };

  const tujuanDifilter = semuaTujuan.filter((t) => {
    if (filterJenis === 'bank') return t.jenis.toUpperCase() === 'BANK';
    if (filterJenis === 'gopay') return t.jenis.toUpperCase() === 'GOPAY';
    if (filterJenis === 'dana') return t.jenis.toUpperCase() === 'DANA';
    return true;
  });

  const tujuanBayar = tujuanDifilter.filter((t) => t.total > 0);
  const tujuanNol = tujuanDifilter.filter((t) => t.total === 0);
  const daftarTujuan = [...tujuanBayar, ...tujuanNol];

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <section aria-label="Header upah harian">
        <h1 className="judul-halaman text-ink">Upah Parttime</h1>
        <p className="mt-1 text-base text-steel">
          Upah Pekerja Harian per minggu, Senin sampai Minggu. Tanda transfer sama dengan halaman Pembayaran di Panel DW.
        </p>
      </section>

      {/* Week navigator & unduh */}
      <section aria-label="Navigasi minggu" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSenin(geserMinggu(seninAktif, -1))}
            aria-label="Minggu sebelumnya"
          >
            <CaretLeft size={16} aria-hidden />
          </Button>
          <Button
            variant={seninAktif === mingguIni ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSenin(mingguIni)}
          >
            Minggu ini
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSenin(geserMinggu(seninAktif, 1))}
            aria-label="Minggu berikutnya"
          >
            <CaretRight size={16} aria-hidden />
          </Button>
          <span className="ml-2 text-base font-semibold text-ink">{labelMinggu(seninAktif)}</span>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void jalankanUnduh()}
          disabled={eksporSibuk || !data || data.tujuan.length === 0}
        >
          <Download size={18} aria-hidden />
          {eksporSibuk ? 'Mengunduh…' : 'Unduh CSV'}
        </Button>
      </section>

      {galat !== '' && (
        <p role="alert" ref={(el) => el?.scrollIntoView?.({ block: 'center' })} className="text-sm font-medium text-coral-dark">
          {galat}
        </p>
      )}

      {/* Loading state */}
      {q.isPending && (
        <div role="status" className="flex flex-col gap-3">
          <div className="h-24 animate-pulse rounded-2xl bg-surface" />
          <div className="h-48 animate-pulse rounded-2xl bg-surface" />
          <p className="text-sm text-steel">Memuat upah harian…</p>
        </div>
      )}

      {/* Error state */}
      {q.isError && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <WarningCircle size={32} className="text-coral-dark" aria-hidden />
            <p className="text-sm text-steel">Gagal memuat data upah harian.</p>
            <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
              Coba lagi
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Content when ready */}
      {data && (
        <>
          {/* Summary row */}
          <section
            aria-label="Ringkasan upah"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            <div className={cardVariants({ variant: 'default' })}>
              <span className="text-xs font-medium text-steel">Total upah</span>
              <p className="mt-1 text-xl font-semibold tracking-tight text-ink">{rp(data.ringkasan.total)}</p>
            </div>
            <div className={cardVariants({ variant: 'default' })}>
              <span className="text-xs font-medium text-steel">Sisa belum ditransfer</span>
              <p className="mt-1 text-xl font-semibold tracking-tight text-ink">{rp(data.ringkasan.sisa)}</p>
            </div>
            <div className={cardVariants({ variant: 'default' })}>
              <span className="text-xs font-medium text-steel">Transfer (sudah/total)</span>
              <p className="mt-1 text-xl font-semibold tracking-tight text-ink">
                {data.ringkasan.sudah_transfer} / {data.ringkasan.transfer}
              </p>
            </div>
            <div className={cardVariants({ variant: 'default' })}>
              <span className="text-xs font-medium text-steel">Shift dibayar</span>
              <p className="mt-1 text-xl font-semibold tracking-tight text-ink">{data.ringkasan.shift}</p>
            </div>
          </section>

          {/* Notices above the list */}
          <div className="flex flex-col gap-2">
            {data.ringkasan.alfa > 0 && (
              <div
                role="note"
                className="flex items-center gap-2 rounded-xl bg-coral-light/60 px-4 py-2.5 text-sm text-coral-dark"
              >
                <WarningCircle size={18} className="shrink-0" aria-hidden />
                <span>{data.ringkasan.alfa} shift tidak dibayar karena ditandai tidak hadir.</span>
              </div>
            )}
            {data.ringkasan.belum_dikonfirmasi > 0 && (
              <div
                role="note"
                className="flex items-center gap-2 rounded-xl bg-surface-yellow px-4 py-2.5 text-sm text-yellow-dark"
              >
                <WarningCircle size={18} className="shrink-0" aria-hidden />
                <span>
                  {data.ringkasan.belum_dikonfirmasi} shift belum dikonfirmasi kehadirannya dan tetap dihitung. Periksa di Panel DW &gt; Konfirmasi Kehadiran.
                </span>
              </div>
            )}
            {data.tarif_kosong.length > 0 && (
              <div
                role="note"
                className="flex items-center gap-2 rounded-xl bg-surface-yellow px-4 py-2.5 text-sm text-yellow-dark"
              >
                <WarningCircle size={18} className="shrink-0" aria-hidden />
                <span>
                  Tarif belum disetel untuk: {data.tarif_kosong.join(', ')}. Upahnya terhitung Rp0. Atur di Panel DW &gt; Pengaturan.
                </span>
              </div>
            )}
          </div>

          {/* Filter chips */}
          <section aria-label="Filter tujuan transfer" className="flex flex-wrap items-center gap-2">
            <Button
              variant={filterJenis === 'semua' ? 'default' : 'outline'}
              size="sm"
              aria-pressed={filterJenis === 'semua'}
              onClick={() => setFilterJenis('semua')}
            >
              Semua ({hitung.semua})
            </Button>
            <Button
              variant={filterJenis === 'bank' ? 'default' : 'outline'}
              size="sm"
              aria-pressed={filterJenis === 'bank'}
              onClick={() => setFilterJenis('bank')}
            >
              Transfer Bank ({hitung.bank})
            </Button>
            <Button
              variant={filterJenis === 'gopay' ? 'default' : 'outline'}
              size="sm"
              aria-pressed={filterJenis === 'gopay'}
              onClick={() => setFilterJenis('gopay')}
            >
              GoPay ({hitung.gopay})
            </Button>
            <Button
              variant={filterJenis === 'dana' ? 'default' : 'outline'}
              size="sm"
              aria-pressed={filterJenis === 'dana'}
              onClick={() => setFilterJenis('dana')}
            >
              DANA ({hitung.dana})
            </Button>
          </section>

          {/* Empty state */}
          {daftarTujuan.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-steel">
                Tidak ada shift Pekerja Harian yang disetujui pada minggu ini.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Desktop Table: visible on md and up */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">No</TableHead>
                      <TableHead>Tujuan</TableHead>
                      <TableHead>Untuk</TableHead>
                      <TableHead className="text-right">Shift</TableHead>
                      <TableHead className="text-right">Jumlah</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {daftarTujuan.map((t, idx) => {
                      const isExpanded = dibuka[t.kunci] === true;
                      const isNol = t.total === 0;

                      return (
                        <BarisDesktop
                          key={t.kunci}
                          no={idx + 1}
                          tujuan={t}
                          isExpanded={isExpanded}
                          isNol={isNol}
                          bolehTandai={data.boleh_tandai}
                          memproses={memproses.has(t.kunci)}
                          aksiSetuju={{ boleh: data.boleh_tandai, sibuk: sibukSetuju !== null, memproses: (ids) => sibukSetuju === ids.join(), ubah: (ids, nyala) => void ubahSetuju(ids, nyala) }}
                          onToggleExpand={() => toggleBuka(t.kunci)}
                          onTandai={(nyala) => {
                            if (!nyala) {
                              setKonfirmasiBatal(t);
                            } else {
                              void ubahTandai(t.kunci, true);
                            }
                          }}
                        />
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards: visible below md */}
              <div className="flex flex-col gap-3 md:hidden">
                {daftarTujuan.map((t, idx) => {
                  const isExpanded = dibuka[t.kunci] === true;
                  const isNol = t.total === 0;

                  return (
                    <KartuMobile
                      key={t.kunci}
                      no={idx + 1}
                      tujuan={t}
                      isExpanded={isExpanded}
                      isNol={isNol}
                      bolehTandai={data.boleh_tandai}
                      memproses={memproses.has(t.kunci)}
                      aksiSetuju={{ boleh: data.boleh_tandai, sibuk: sibukSetuju !== null, memproses: (ids) => sibukSetuju === ids.join(), ubah: (ids, nyala) => void ubahSetuju(ids, nyala) }}
                      onToggleExpand={() => toggleBuka(t.kunci)}
                      onTandai={(nyala) => {
                        if (!nyala) {
                          setKonfirmasiBatal(t);
                        } else {
                          void ubahTandai(t.kunci, true);
                        }
                      }}
                    />
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Confirm dialog for un-ticking transfer */}
      <Dialog
        isOpen={konfirmasiBatal !== null}
        onOpenChange={(buka) => {
          if (!buka) setKonfirmasiBatal(null);
        }}
        aria-label="Konfirmasi pembatalan transfer"
      >
        <DialogHeader>
          <DialogTitle>Batalkan tanda transfer?</DialogTitle>
          <DialogDescription>
            {konfirmasiBatal && (
              <>
                Tanda transfer {rp(konfirmasiBatal.total)} ke {labelTujuanTeks(konfirmasiBatal)} akan dibatalkan. Tanda ini juga hilang dari halaman Pembayaran di Panel DW.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setKonfirmasiBatal(null)}>
            Batal
          </Button>
          <Button
            variant="bahaya"
            onClick={() => {
              const target = konfirmasiBatal;
              setKonfirmasiBatal(null);
              if (target) void ubahTandai(target.kunci, false);
            }}
          >
            Ya, batalkan
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

function labelAksiNol(tujuan: TujuanTransfer): string {
  const semuaRincian = tujuan.orang.flatMap((o) => o.rincian);
  const semuaAlfa = semuaRincian.length > 0 && semuaRincian.every((s) => s.hadir === 'ALFA');
  return semuaAlfa ? 'Tidak hadir' : 'Tarif belum disetel';
}

function TombolTransfer({
  tujuan,
  bolehTandai,
  memproses,
  onTandai,
  className,
}: {
  tujuan: TujuanTransfer;
  bolehTandai: boolean;
  memproses: boolean;
  onTandai: (nyala: boolean) => void;
  className?: string;
}) {
  if (!bolehTandai) {
    return (
      <Badge
        variant={tujuan.lunas ? 'sukses' : 'netral'}
        title="Hanya HRD Panel DW yang bisa menandai transfer."
        className={cn('cursor-not-allowed opacity-80', className?.includes('w-full') && 'w-full justify-center', className)}
      >
        {tujuan.lunas ? 'Sudah ditransfer' : 'Belum'}
      </Badge>
    );
  }

  if (tujuan.lunas) {
    const tgl = formatTanggalLunas(tujuan.lunas.at);
    const oleh = tujuan.lunas.oleh;
    const ariaLabel = oleh
      ? `Sudah ditransfer oleh ${oleh} pada ${tgl}. Tekan untuk membatalkan tanda.`
      : `Sudah ditransfer pada ${tgl}. Tekan untuk membatalkan tanda.`;
    return (
      <div className={cn('flex flex-col items-end', className?.includes('w-full') && 'items-center', className)}>
        <Badge variant="sukses" className="gap-1">
          <Check size={14} weight="bold" aria-hidden />
          Sudah ditransfer
        </Badge>
        <span className={cn('mt-1 text-xs text-steel', className?.includes('w-full') && 'text-center')}>
          {oleh ? `${oleh} · ${tgl}` : tgl}
        </span>
        <Button
          size="sm"
          variant="link"
          aria-label={ariaLabel}
          onClick={() => onTandai(false)}
          memproses={memproses}
          className="mt-0.5 h-auto min-h-0 px-0 text-xs text-coral-dark"
        >
          Batalkan tanda
        </Button>
      </div>
    );
  }

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() => onTandai(true)}
      memproses={memproses}
      className={className}
    >
      Tandai sudah ditransfer
    </Button>
  );
}

function LabelTujuan({ tujuan }: { tujuan: TujuanTransfer }) {
  if (!tujuan.lengkap || tujuan.nomor === '') {
    return (
      <div className="flex flex-col min-w-0">
        <span className="font-medium text-coral-dark">Nomor belum diisi</span>
        <span className="text-xs text-steel break-words">{tujuan.atas_nama}</span>
      </div>
    );
  }

  const prefix = tujuan.jenis.toUpperCase() === 'BANK' ? tujuan.bank : tujuan.jenis;
  return (
    <div className="flex flex-col min-w-0">
      <span className="font-medium text-ink break-words">
        {prefix} {tujuan.nomor}
      </span>
      <span className="text-xs text-steel break-words">a.n. {tujuan.atas_nama}</span>
    </div>
  );
}

// One punch (in or out) of a shift: the time, plus its audit photo on tap.
function KetukanSel({ arah, k, tgl }: { arah: 'masuk' | 'pulang'; k: KetukanShift | null | undefined; tgl: string }) {
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  const [jalan, setJalan] = useState(false);
  const [salah, setSalah] = useState('');
  useEffect(
    () => () => {
      if (foto) URL.revokeObjectURL(foto.url);
    },
    [foto],
  );
  if (!k) return <span className="text-slate">Belum {arah === 'masuk' ? 'masuk' : 'pulang'}</span>;
  const buka = async () => {
    if (!k.foto_url) return;
    setJalan(true);
    setSalah('');
    try {
      setFoto({ url: await pratinjauTerlindungi(k.foto_url), nama: `absen ${arah} ${tgl}` });
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dimuat.');
    } finally {
      setJalan(false);
    }
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <span className="font-medium tabular-nums">{k.jam} WIB</span>
      {k.foto_url ? (
        <Button variant="outline" size="sm" onClick={() => void buka()} disabled={jalan} aria-label={`Lihat foto ${arah} ${tgl}`}>
          {jalan ? 'Memuat…' : 'Lihat foto'}
        </Button>
      ) : (
        <span className="text-[12.5px] text-slate">Tanpa foto</span>
      )}
      {salah !== '' && <span role="alert" className="text-[12.5px] text-coral-dark">{salah}</span>}
      <DialogFoto foto={foto} alt="Foto" tutup={() => setFoto(null)} />
    </div>
  );
}

function durasiTeks(menit: number): string {
  const j = Math.floor(menit / 60);
  const m = menit % 60;
  return j > 0 ? `${j} j ${m} mnt` : `${m} mnt`;
}

/** One click approves every paid shift of a DW that is still hidden from them. */
function SetujuiSemua({ nama, rincian, aksi }: { nama: string; rincian: ShiftRincian[]; aksi: AksiSetuju }) {
  const sisa = belumDisetujui(rincian);
  if (!aksi.boleh || sisa.length < 2) return null;
  return (
    <Button
      size="sm"
      variant="outline"
      className="self-start"
      disabled={aksi.sibuk}
      memproses={aksi.memproses(sisa.map((s) => s.id))}
      onClick={() => aksi.ubah(sisa.map((s) => s.id), true)}
    >
      <Check size={14} aria-hidden />
      Setujui semua upah {nama} ({sisa.length} shift)
    </Button>
  );
}

/** Whether the DW sees this shift's amount, and the HR button to change it. */
function SelSetuju({ s, aksi }: { s: ShiftRincian; aksi: AksiSetuju }) {
  // Older servers send no flag: amounts were always visible there.
  if (s.upah_terlihat === undefined) return <span className="text-steel">–</span>;
  if (!s.dibayar) return <span className="text-steel">Tidak dibayar</span>;
  if (s.upah_setuju) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="sukses" className="text-[12.5px] px-2 py-0.5">Disetujui</Badge>
        {aksi.boleh && (
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={aksi.sibuk} memproses={aksi.memproses([s.id])} onClick={() => aksi.ubah([s.id], false)}>
            Batalkan
          </Button>
        )}
      </div>
    );
  }
  if (s.upah_terlihat) return <Badge variant="netral" className="text-[12.5px] px-2 py-0.5">Terlihat</Badge>;
  return aksi.boleh ? (
    <Button size="sm" className="h-7 px-2.5 text-xs" disabled={aksi.sibuk} memproses={aksi.memproses([s.id])} onClick={() => aksi.ubah([s.id], true)}>
      Setujui
    </Button>
  ) : (
    <Badge variant="tunggu" className="text-[12.5px] px-2 py-0.5">Belum disetujui</Badge>
  );
}

function RincianShiftList({ rincian, aksi }: { rincian: ShiftRincian[]; aksi: AksiSetuju }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-xl border border-hairline-soft bg-surface/40 p-2">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-hairline-soft text-steel">
            <th className="py-1 px-2 font-medium">Tanggal</th>
            <th className="py-1 px-2 font-medium">Jam</th>
            <th className="py-1 px-2 font-medium">Posisi</th>
            <th className="py-1 px-2 font-medium">Masuk</th>
            <th className="py-1 px-2 font-medium">Pulang</th>
            <th className="py-1 px-2 font-medium">Jam kerja</th>
            <th className="py-1 px-2 font-medium">Terlambat</th>
            <th className="py-1 px-2 font-medium">Diminta oleh</th>
            <th className="py-1 px-2 font-medium">Kehadiran</th>
            <th className="py-1 px-2 text-right font-medium">Upah</th>
            <th className="py-1 px-2 font-medium">Upah ke DW</th>
          </tr>
        </thead>
        <tbody>
          {rincian.map((s) => {
            const status = labelKehadiran(s.hadir);
            return (
              <tr key={s.id} className="border-b border-hairline-soft/60 last:border-0 text-ink">
                <td className="py-1.5 px-2">{formatTglShift(s.tgl)}</td>
                <td className="py-1.5 px-2">{s.m}–{s.s}</td>
                <td className="py-1.5 px-2">{s.posisi}</td>
                <td className="py-1.5 px-2"><KetukanSel arah="masuk" k={s.masuk} tgl={s.tgl} /></td>
                <td className="py-1.5 px-2"><KetukanSel arah="pulang" k={s.pulang} tgl={s.tgl} /></td>
                <td className="py-1.5 px-2 tabular-nums">{s.kerja_menit != null ? durasiTeks(s.kerja_menit) : '–'}</td>
                <td className="py-1.5 px-2">
                  {(s.telat_menit ?? 0) > 0 ? <Badge variant="tunggu" className="text-[12.5px] px-2 py-0.5">Telat {durasiTeks(s.telat_menit ?? 0)}</Badge> : s.masuk ? 'Tepat waktu' : '–'}
                </td>
                <td className="py-1.5 px-2">{s.diminta_oleh && s.diminta_oleh !== '' ? s.diminta_oleh : '–'}</td>
                <td className="py-1.5 px-2">
                  <Badge variant={status.variant} className="text-[12.5px] px-2 py-0.5">
                    {status.teks}
                  </Badge>
                </td>
                <td className="py-1.5 px-2 text-right">
                  <div className="flex flex-col items-end">
                    <span className="font-medium">{rp(s.upah)}</span>
                    {s.tambahan > 0 && (
                      <span className="text-[12.5px] text-teal-dark font-medium">
                        + {rp(s.tambahan)} shift panjang
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-1.5 px-2"><SelSetuju s={s} aksi={aksi} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BarisDesktop({
  no,
  tujuan,
  isExpanded,
  isNol,
  bolehTandai,
  memproses,
  aksiSetuju,
  onToggleExpand,
  onTandai,
}: {
  no: number;
  tujuan: TujuanTransfer;
  isExpanded: boolean;
  isNol: boolean;
  bolehTandai: boolean;
  memproses: boolean;
  aksiSetuju: AksiSetuju;
  onToggleExpand: () => void;
  onTandai: (nyala: boolean) => void;
}) {
  const pekerjaNames = tujuan.orang.map((o) => o.nama).join(', ');

  return (
    <>
      <TableRow className={isNol ? 'opacity-60 bg-surface/30' : undefined}>
        <TableCell className="w-12 text-steel">{no}</TableCell>
        <TableCell>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              aria-label={`Rincian shift ${tujuan.atas_nama}`}
            >
              {isExpanded ? <CaretUp size={16} aria-hidden /> : <CaretDown size={16} aria-hidden />}
            </Button>
            <LabelTujuan tujuan={tujuan} />
          </div>
        </TableCell>
        <TableCell className="text-ink">
          <div className="flex flex-col items-start gap-1">{pekerjaNames}<StatusSetuju tujuan={tujuan} /></div>
        </TableCell>
        <TableCell className="text-right text-ink">{tujuan.shift}</TableCell>
        <TableCell className="text-right font-medium text-ink">{rp(tujuan.total)}</TableCell>
        <TableCell className="text-right">
          {!isNol ? (
            <TombolTransfer
              tujuan={tujuan}
              bolehTandai={bolehTandai}
              memproses={memproses}
              onTandai={onTandai}
            />
          ) : (
            <span className="text-xs text-steel italic">{labelAksiNol(tujuan)}</span>
          )}
        </TableCell>
      </TableRow>

      {isExpanded && (
        <TableRow className="bg-surface/20">
          <TableCell colSpan={6} className="p-4">
            <div className="flex flex-col gap-3">
              {tujuan.orang.map((o) => (
                <div key={o.dw_id} className="flex flex-col gap-1">
                  {tujuan.orang.length > 1 && (
                    <span className="text-xs font-semibold text-steel">
                      {o.nama} ({o.shift} shift · {rp(o.total)})
                    </span>
                  )}
                  <SetujuiSemua nama={o.nama} rincian={o.rincian} aksi={aksiSetuju} />
                  <RincianShiftList rincian={o.rincian} aksi={aksiSetuju} />
                </div>
              ))}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

function KartuMobile({
  no,
  tujuan,
  isExpanded,
  isNol,
  bolehTandai,
  memproses,
  aksiSetuju,
  onToggleExpand,
  onTandai,
}: {
  no: number;
  tujuan: TujuanTransfer;
  isExpanded: boolean;
  isNol: boolean;
  bolehTandai: boolean;
  memproses: boolean;
  aksiSetuju: AksiSetuju;
  onToggleExpand: () => void;
  onTandai: (nyala: boolean) => void;
}) {
  const pekerjaNames = tujuan.orang.map((o) => o.nama).join(', ');

  return (
    <Card className={cn('min-w-0', isNol ? 'opacity-60 bg-surface/30' : undefined)}>
      <CardContent className="mt-0 flex flex-col gap-3 p-0 min-w-0">
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="flex items-start gap-2 min-w-0">
            <span className="text-xs font-semibold text-steel mt-0.5 shrink-0">#{no}</span>
            <LabelTujuan tujuan={tujuan} />
          </div>
          <span className="text-base font-semibold text-ink shrink-0">{rp(tujuan.total)}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-steel min-w-0">
          <span className="min-w-0 break-words">
            Untuk: <strong className="font-medium text-ink break-words">{pekerjaNames}</strong>
          </span>
          <StatusSetuju tujuan={tujuan} />
          <span className="shrink-0">{tujuan.shift} shift</span>
        </div>

        <div className="flex flex-col gap-2 border-t border-hairline-soft pt-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            className="w-full justify-between text-xs text-steel"
          >
            {isExpanded ? 'Tutup rincian' : 'Lihat rincian shift'}
            {isExpanded ? <CaretUp size={14} className="ml-1" /> : <CaretDown size={14} className="ml-1" />}
          </Button>

          {!isNol ? (
            <TombolTransfer
              tujuan={tujuan}
              bolehTandai={bolehTandai}
              memproses={memproses}
              onTandai={onTandai}
              className="w-full"
            />
          ) : (
            <span className="text-xs text-steel italic">{labelAksiNol(tujuan)}</span>
          )}
        </div>

        {isExpanded && (
          <div className="mt-2 flex flex-col gap-3 border-t border-hairline-soft pt-3 min-w-0">
            {tujuan.orang.map((o) => (
              <div key={o.dw_id} className="flex flex-col gap-1 min-w-0">
                {tujuan.orang.length > 1 && (
                  <span className="text-xs font-semibold text-steel break-words">
                    {o.nama} ({o.shift} shift · {rp(o.total)})
                  </span>
                )}
                <SetujuiSemua nama={o.nama} rincian={o.rincian} aksi={aksiSetuju} />
                <RincianShiftList rincian={o.rincian} aksi={aksiSetuju} />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
