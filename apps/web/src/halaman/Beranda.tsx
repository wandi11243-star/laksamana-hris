import { useState } from 'react';
import {
  CalendarDots,
  ArrowClockwise,
  CameraPlus,
  GearSix,
  Megaphone,
  PencilSimple,
  CaretRight,
  ClipboardText,
  Clock,
  ClockCountdown,
  Fingerprint,
  Receipt,
  SignIn,
  SignOut,
  Table,
  Users,
  Wallet,
} from '@phosphor-icons/react';
import { humanAlasan, pesanError, type JadwalSayaItem, type PengumumanDetail, type PengumumanRingkas, type TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import { blokKerja, keteranganPulang, pasanganBlok, pulangTerlewat, tautanTutup } from '../lib/absen';
import { PeringatanBelumPulang } from '../komponen/PeringatanBelumPulang';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { LembarBawah } from '../komponen/LembarBawah';
import { TautanLayar } from '../komponen/TautanLayar';
import { geserHari, ringkasShift, tanggalKini } from './jadwal';
import { tertutup } from '../lib/halaman-akses';

function labelShift(shift: TodayResponse['shift']): string {
  if (shift === false) return 'Jadwal tidak terbaca.';
  if (shift === null) return 'Tidak ada jadwal hari ini.';
  return `${shift.kode} ${shift.mulai}–${shift.selesai}`;
}

// Where the shift came from (P0-1): roster cell vs fallback, so HR and crew
// can tell why this time applies. Unknown sources fall back to the raw code.
function labelSumber(shift: TodayResponse['shift']): string | null {
  if (shift === false) return 'Jadwal tak terbaca — absen dicatat, antrean menunggu.';
  if (shift === null) return 'Tanpa jadwal — absen akan masuk antrean HR.';
  if (shift.libur) return 'Hari libur.';
  if (shift.sumber === 'JADWAL') return 'Sumber: Jadwal Roster';
  if (shift.sumber === 'BAWAAN') return 'Sumber: Shift bawaan';
  return shift.sumber !== '' ? `Sumber: ${shift.sumber}` : null;
}

function jadwalBerbedaDariSnapshot(t: TodayResponse): boolean {
  if (t.masuk == null) return false;
  const kini = t.shift;
  if (kini === false || kini === null) return t.masuk.shift_sumber !== '';
  const nomorBlok = Math.max(1, t.masuk.blok ?? 1);
  const jamSnapshot = kini.blok?.[nomorBlok - 1] ?? kini;
  return kini.kode !== t.masuk.shift_kode || jamSnapshot.mulai !== t.masuk.shift_mulai ||
    jamSnapshot.selesai !== t.masuk.shift_selesai || kini.sumber !== t.masuk.shift_sumber ||
    (t.masuk.jumlah_blok != null && kini.blok != null && kini.blok.length !== t.masuk.jumlah_blok);
}

// Pastel icon chips echo the sticky-note palette; the rotation is fixed so
// each destination keeps one recognizable color.
// HR Perhatian items about contracts and documents; each links to the filtered employee list.
const KODE_KARYAWAN = new Set([
  'kontrak_segera_habis', 'kontrak_lewat', 'kontrak_data_kurang', 'pkwt_batas', 'dokumen_segera_habis',
]);

// F12 delegation items: the wakil lands on the queue, HR on the delegation page.
const KODE_DELEGASI = new Set(['mewakili_kepala', 'kepala_cuti_tanpa_wakil']);

const TINTA = ['bg-rose-light', 'bg-teal-light', 'bg-coral-light', 'bg-yellow-light'];

// Tile stagger runs once per app load (module flag); later visits to Beranda
// stay still. Dev StrictMode double-renders and skips it, production plays.
let sudahSusul = false;

export function Beranda() {
  const q = useToday();
  const pengumuman = useQueryAman(['pengumuman'], () => klien.get<PengumumanRingkas[]>('/hris/pengumuman'));
  const [pilihPengumuman, setPilihPengumuman] = useState<string | null>(null);
  const detailPengumuman = useQueryAman(['pengumuman-detail', pilihPengumuman ?? ''], () =>
    klien.get<PengumumanDetail>(`/hris/pengumuman/${pilihPengumuman}`), { enabled: pilihPengumuman !== null },
  );
  // Tomorrow's cell comes from the same "Jadwal Saya" contract; a failure
  // here only hides one line, it never blocks the punch card.
  const kini = tanggalKini();
  const besok = geserHari(kini, 1);
  const jadwal = useQueryAman(['jadwal-ringkas', kini, besok], () =>
    klien.get<JadwalSayaItem[]>(`/hris/me/jadwal?dari=${kini}&sampai=${besok}`),
  );
  const itemBesok = jadwal.data?.find((j) => j.tanggal === besok);
  const teksBesok = !jadwal.isSuccess
    ? ''
    : itemBesok == null
      ? 'Besok belum dijadwalkan.'
      : itemBesok.libur
        ? 'Besok libur.'
        : `Besok ${ringkasShift(itemBesok)}`;
  const [susul] = useState(() => {
    if (sudahSusul) return false;
    sudahSusul = true;
    return true;
  });

  if (q.isPending || q.isError) {
    return (
      <StatusAsync
        status={q.isPending ? 'memuat' : 'gagal'}
        kosong={false}
        salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat data hari ini.') : ''}
        cobaLagi={() => q.refetch()}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
  }

  const t = q.data;
  // Block shifts (J4): every block has its own MASUK/PULANG pair. Plain
  // shifts keep the exact single-pair rendering below.
  const blokList = t.shift !== false && t.shift !== null ? (t.shift.blok ?? []) : [];
  const punyaBlok = blokList.length >= 2;
  const ketukan = t.ketukanHariIni ?? [];
  const kerja = blokKerja(t.shift, t.blokAktif ?? 1, ketukan);
  // Every tile below points at a shipped crew route (R-24); the last tile
  // offers face enrollment only while it is still missing.
  // Only mature crew features are tiled for now (absensi first); the
  // hidden routes still resolve directly for testing.
  const menu = [
    { ke: '/absen', label: 'Absen', Ikon: Clock },
    { ke: '/jadwal', label: 'Jadwal saya', Ikon: CalendarDots },
    { ke: '/roster', label: 'Roster tim', Ikon: Table },
    { ke: '/direktori', label: 'Direktori', Ikon: Users },
    { ke: '/lembur', label: 'Lembur', Ikon: ClockCountdown },
    { ke: '/klaim', label: 'Klaim', Ikon: Receipt },
    { ke: '/slip', label: 'Slip gaji', Ikon: Wallet },
    // Riwayat and Akun live in the bottom bar, so they are not tiled here.
    ...(t.wajahTerdaftar ? [] : [{ ke: '/daftar-wajah', label: 'Daftar Wajah', Ikon: Fingerprint }]),
    // A wakil (F12) only gets the approval queue: lingkup stays 'sendiri', so the
    // team tiles below keep depending on lingkup alone.
    ...(t.lingkup === 'divisi' || (t.mewakili ?? []).length > 0 ? [{ ke: '/persetujuan', label: 'Persetujuan', Ikon: ClipboardText }] : []),
    ...(t.lingkup === 'divisi' || t.bolehSetujuRekrutmen ? [{ ke: '/permintaan-tenaga', label: t.bolehSetujuRekrutmen ? 'Persetujuan rekrutmen' : 'Permintaan tenaga', Ikon: Users }] : []),
  ].filter((m) => !tertutup(m.ke, t.halamanDitutup));
  // Attendance history moved out of the bottom bar into the schedule panel.
  const riwayatBuka = !tertutup('/riwayat', t.halamanDitutup);

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Jadwal shift hari ini" className="rounded-panel border border-hairline-soft bg-canvas shadow-panel text-ink">
        <header className="flex items-center justify-center gap-3 rounded-t-2xl bg-gold-soft px-4 py-3">
          <CalendarDots size={24} aria-hidden className="shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(`${t.tgl}T12:00:00+07:00`))}</h2>
            <p className="text-xs text-charcoal">Jadwal hari ini</p>
          </div>
        </header>
        <div className="px-4 py-4">
        <div className="mb-4 text-center">
          <p className="text-lg font-semibold leading-snug tracking-tight">
            {t.shift === false ? 'Jadwal tidak terbaca' : t.shift === null ? 'Belum ada jadwal' : t.shift.libur ? 'Hari libur' : `Shift ${t.shift.kode}`}
          </p>
          {!punyaBlok && t.shift !== false && t.shift !== null && !t.shift.libur && (
            <p className="mt-1 text-base tabular-nums">{t.shift.mulai}–{t.shift.selesai}{t.shift.selesai < t.shift.mulai ? ' (+1 hari)' : ''}</p>
          )}
          {t.shift !== false && t.shift !== null && !t.shift.libur && labelSumber(t.shift) && <p className="mt-1 text-xs text-charcoal">{labelSumber(t.shift)}</p>}
          {t.shift === null && <p className="mt-1 text-sm text-charcoal">Absen tetap bisa dengan catatan untuk HR.</p>}
          {t.shift === false && <p className="mt-1 text-sm text-charcoal">Absen tetap dicatat untuk diperiksa HR.</p>}
        </div>
        {!punyaBlok && t.shift !== false && t.shift !== null && t.shift.kode.toUpperCase().includes('SPLIT') && (
          <p className="mb-3 text-xs text-charcoal">Jam blok split belum diatur HR. Absen tetap tercatat.</p>
        )}
        <div className="flex flex-col gap-1 text-center text-sm">
          {punyaBlok ? (
            <ul aria-label="Ringkasan blok hari ini" className="flex flex-col gap-2 text-left">
              {blokList.map((b, i) => {
                const nomor = i + 1;
                const p = pasanganBlok(ketukan, nomor);
                const telat = p.masuk?.status === 'VALID' && (p.masuk.telat_menit ?? 0) > 0;
                return (
                  <li key={nomor}>
                    <div className={`grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 rounded-xl border px-3 py-2.5 ${kerja.blok === nomor && !kerja.selesai ? 'border-gold bg-yellow-light' : 'border-hairline-soft'}`}>
                    <div className="border-r border-hairline-soft pr-3">
                      <p className="font-semibold">Blok {nomor}</p>
                      <p className="mt-0.5 text-xs text-charcoal">{p.masuk && p.pulang ? 'Selesai' : kerja.blok === nomor && !kerja.selesai ? 'Aktif' : nomor < kerja.blok ? 'Terlewat' : 'Berikutnya'}</p>
                    </div>
                    <div className="min-w-0">
                    <p className="font-medium tabular-nums">{b.mulai}–{b.selesai}{b.selesai < b.mulai ? ' (+1 hari)' : ''}</p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-charcoal">
                    <span>
                      {p.masuk ? (
                        <>
                          Masuk <span className="font-semibold text-ink">{p.masuk.jam}</span>{' '}
                          {p.masuk.status !== 'VALID' && <LencanaStatus status={p.masuk.status} />}
                        </>
                      ) : (
                        'Belum masuk'
                      )}
                    </span>
                    <span>
                      {p.pulang ? (
                        <>
                          Pulang <span className="font-semibold text-ink">{p.pulang.jam}</span>{' '}
                          {p.pulang.status !== 'VALID' && <LencanaStatus status={p.pulang.status} />}
                        </>
                      ) : (
                        'Belum pulang'
                      )}
                    </span>
                    </div>
                    {telat && <p className="text-coral-dark">Telat {Math.round(p.masuk?.telat_menit ?? 0)} mnt</p>}
                    {pulangTerlewat(ketukan, nomor) && <p className="text-coral-dark">Pulang terlewat</p>}
                    </div>
                    </div>
                  </li>
                );
              })}
              {t.bolehPulang != null && kerja.blok === (t.blokAktif ?? 1) && pasanganBlok(ketukan, kerja.blok).masuk != null && (
                <li>
                  Boleh pulang <span className="font-semibold">{t.bolehPulang}</span> (akhir blok {kerja.blok})
                  {keteranganPulang(t) !== '' && <span className="text-charcoal"> ({keteranganPulang(t)})</span>}
                </li>
              )}
            </ul>
          ) : (
            <>
              {t.masuk ? (
                <p>
                  Anda sudah absen masuk pukul <span className="font-semibold">{t.masuk.jam}</span>{' '}
                  <LencanaStatus status={t.masuk.status} />
                  {t.masuk.alasan_antrean.length > 0 && (
                    <span className="text-charcoal"> ({humanAlasan(t.masuk.alasan_antrean)})</span>
                  )}
                </p>
              ) : (
                <p className="text-charcoal">Belum absen masuk hari ini.</p>
              )}
              {t.masuk && t.bolehPulang != null && (
                <p>
                  Boleh pulang <span className="font-semibold">{t.bolehPulang}</span>
                  {keteranganPulang(t) !== '' && <span className="text-charcoal"> ({keteranganPulang(t)})</span>}
                </p>
              )}
              {t.pulang && (
                <p>
                  Absen pulang <span className="font-semibold">{t.pulang.jam}</span> <LencanaStatus status={t.pulang.status} />
                </p>
              )}
            </>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 rounded-full bg-primary" role="group" aria-label="Pilih absen masuk atau absen pulang">
          {t.sisaKemarin ? (
            // Locked until the open date is closed: a real disabled button, not a dead link.
            <Button size="sm" disabled className="min-h-12 min-w-0 gap-1.5 rounded-r-none px-2 text-xs sm:text-sm">
              <SignIn size={20} aria-hidden /> Absen Masuk
            </Button>
          ) : (
            <Button asChild size="sm" className="min-h-12 min-w-0 gap-1.5 rounded-r-none px-2 text-xs sm:text-sm">
              <TautanLayar ke="/absen?arah=masuk"><SignIn size={20} aria-hidden /> Absen Masuk</TautanLayar>
            </Button>
          )}
          <Button asChild size="sm" className="min-h-12 min-w-0 gap-1.5 rounded-l-none border-l border-white/25 px-2 text-xs sm:text-sm">
            <TautanLayar ke={t.sisaKemarin ? tautanTutup(t.sisaKemarin) : '/absen?arah=pulang'}><SignOut size={20} aria-hidden /> Absen Pulang</TautanLayar>
          </Button>
        </div>
        {punyaBlok && <p className="mt-2 text-center text-xs text-charcoal">{kerja.selesai ? 'Semua blok sudah selesai.' : `Absen untuk Blok ${kerja.blok}`}</p>}
        {t.masuk && jadwalBerbedaDariSnapshot(t) && (
          <p className="mt-2 text-xs text-steel">Jadwal yang terbaca sekarang ({labelShift(t.shift)}) berbeda dari sumber jam yang tersimpan saat masuk ({t.masuk.shift_sumber || 'tanpa jadwal'}{t.masuk.shift_kode ? ` · ${t.masuk.shift_kode} ${t.masuk.shift_mulai}–${t.masuk.shift_selesai}` : ''}). Target tetap memakai sumber ketukan masuk.</p>
        )}
        </div>
        <footer className="border-t border-hairline-soft">
          <div className={riwayatBuka ? 'grid grid-cols-2 divide-x divide-hairline-soft' : ''}>
            <TautanLayar ke="/jadwal" className={`flex min-h-12 items-center justify-center gap-2 px-3 py-3 text-sm font-medium text-ink hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${riwayatBuka ? 'rounded-bl-2xl' : 'rounded-b-2xl'}`}>
              Lihat semua jadwal <CaretRight size={18} aria-hidden />
            </TautanLayar>
            {riwayatBuka && (
              <TautanLayar ke="/riwayat" className="flex min-h-12 items-center justify-center gap-2 rounded-br-2xl px-3 py-3 text-sm font-medium text-ink hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                Daftar kehadiran <CaretRight size={18} aria-hidden />
              </TautanLayar>
            )}
          </div>
          {teksBesok !== '' && <p className="px-4 pb-3 text-center text-xs text-charcoal">{teksBesok}</p>}
        </footer>
      </section>

      {t.sisaKemarin && (
        <PeringatanBelumPulang
          sisa={t.sisaKemarin}
          aksi={
            <Button asChild className="mt-3 w-full">
              <TautanLayar ke={tautanTutup(t.sisaKemarin)}>
                {t.sisaKemarin.perlu_koreksi ? <PencilSimple size={18} aria-hidden /> : <SignOut size={18} aria-hidden />}
                {t.sisaKemarin.perlu_koreksi ? 'Isi jam pulang' : 'Clock out sekarang'}
              </TautanLayar>
            </Button>
          }
        />
      )}

      {t.wajahTerdaftar && (t.wajahJumlah ?? 0) >= 1 && (t.wajahJumlah ?? 0) < 3 && (
        <section aria-label="Lengkapi wajah" className={cardVariants()}>
          <p className="font-medium text-ink">Lengkapi wajah ({t.wajahJumlah} dari 3 foto).</p>
          <p className="mt-1 text-sm text-steel">Tambah 1 foto lagi agar absen tetap cocok saat rambut berubah.</p>
          <Button asChild className="mt-3 w-full">
            <TautanLayar ke="/lengkapi-wajah"><CameraPlus size={18} aria-hidden />Tambah foto</TautanLayar>
          </Button>
        </section>
      )}

      {(pengumuman.isPending || pengumuman.isError || (pengumuman.data?.length ?? 0) > 0) && (
        <section aria-label="Memo dari HRD" className={cardVariants()}>
          <CardTitle>Memo dari HRD</CardTitle>
          {pengumuman.isPending && <p role="status" className="mt-2 text-sm text-steel">Memuat memo…</p>}
          {pengumuman.isError && <div className="mt-2 flex items-center justify-between gap-3"><p role="alert" className="text-sm text-coral-dark">Memo tidak dapat dimuat.</p><Button variant="outline" size="sm" onClick={() => void pengumuman.refetch()}><ArrowClockwise size={18} aria-hidden />Coba lagi</Button></div>}
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {pengumuman.data?.map((p) => (
              <li key={p.id} className="py-3 first:pt-1 last:pb-0">
                <button type="button" onClick={() => setPilihPengumuman(p.id)} className="min-h-11 w-full rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep">
                  <span className="block whitespace-normal break-words text-sm font-medium text-ink [overflow-wrap:anywhere]">{p.judul}</span>
                  <span className="mt-0.5 block line-clamp-2 whitespace-normal break-words text-sm text-steel [overflow-wrap:anywhere]">{p.cuplikan}</span>
                  <span className="mt-1 block text-xs text-steel">{p.author_name} · {p.published_at ? new Date(p.published_at).toLocaleDateString('id-ID') : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label="Menu kru" className="grid grid-cols-4 gap-x-1 gap-y-2 rounded-panel border border-hairline-soft bg-canvas shadow-panel px-2 py-3 sm:gap-x-2 sm:px-3">
        {menu.map((m, i) => (
          <TautanLayar
            key={m.ke + m.label}
            ke={m.ke}
            gaya={susul ? { animationDelay: `${Math.min(i * 25, 175)}ms` } : undefined}
            className={`tile-tekan flex min-h-22 min-w-0 flex-col items-center justify-start gap-2 rounded-xl px-0.5 py-2 text-center hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring${susul ? ' tile-masuk' : ''}`}
          >
            <span className={`grid size-10 shrink-0 place-items-center rounded-full text-ink ${TINTA[i % TINTA.length]}`}>
              <m.Ikon size={24} weight="duotone" aria-hidden />
            </span>
            <span className="w-full text-[12.5px] font-medium leading-4 text-ink sm:text-xs">{m.label}</span>
          </TautanLayar>
        ))}
      </nav>

      {t.perhatian.length > 0 && (
        <section aria-label="Perlu perhatian" className={cardVariants()}>
          <CardTitle>Perlu perhatian</CardTitle>
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {t.perhatian.map((p, i) => {
              const isi = (
                <>
                  <span className="block text-sm font-medium text-ink">
                    {p.tingkat === 'penting' && <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full bg-brand-coral" />}
                    {p.judul}
                  </span>
                  <span className="mt-0.5 block text-sm text-steel">{p.pesan}</span>
                </>
              );
              // A head can lead several Divisi, so one kode may repeat.
              return (
                <li key={`${p.kode}-${i}`} className="py-3 first:pt-1 last:pb-0">
                  {p.kode === 'roster_bulan_depan' || p.kode === 'draf_gaji_menunggu' || p.kode === 'draf_gaji_dikembalikan' || KODE_KARYAWAN.has(p.kode) || KODE_DELEGASI.has(p.kode) ? (
                    <TautanLayar
                      ke={p.layar || (KODE_KARYAWAN.has(p.kode) ? '/kelola/karyawan' : p.kode === 'mewakili_kepala' ? '/persetujuan' : p.kode === 'kepala_cuti_tanpa_wakil' ? '/kelola/delegasi' : '/kelola/roster')}
                      className="block min-h-11 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep"
                    >
                      {isi}
                    </TautanLayar>
                  ) : (
                    isi
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {t.bolehKelola === true && (
        <Button asChild className="w-full">
          <TautanLayar ke="/kelola"><GearSix size={18} aria-hidden />Kelola</TautanLayar>
        </Button>
      )}
      {t.bolehUbahAbsen === true && t.bolehKelola !== true && (
        <Button asChild variant="outline" className="w-full">
          <TautanLayar ke="/kelola/dw"><GearSix size={18} aria-hidden />Ubah absen</TautanLayar>
        </Button>
      )}
      {t.lingkup === 'divisi' && t.bolehKelola !== true && (
        <Button asChild className="w-full">
          <TautanLayar ke="/kelola/roster"><CalendarDots size={18} aria-hidden />Roster Divisi</TautanLayar>
        </Button>
      )}
      {t.lingkup === 'semua' && t.bolehKelola !== true && t.bolehFinance !== true && (
        <Button asChild className="w-full">
          <TautanLayar ke="/kelola/rekrutmen"><Users size={18} aria-hidden />Rekrutmen</TautanLayar>
        </Button>
      )}
      {t.bolehPengumuman === true && (
        <Button asChild variant="outline" className="w-full">
          <TautanLayar ke="/pengumuman"><Megaphone size={18} aria-hidden />Kelola pengumuman</TautanLayar>
        </Button>
      )}
      <LembarBawah sisi="kanan" terbuka={pilihPengumuman !== null} tutup={() => setPilihPengumuman(null)} judul={detailPengumuman.data?.judul ?? 'Pengumuman'} tutupLuar>
        {detailPengumuman.isPending ? <p role="status" className="text-sm text-steel">Memuat pengumuman…</p> : detailPengumuman.isError ? <div className="flex items-center justify-between gap-3"><p role="alert" className="text-sm text-coral-dark">Pengumuman tidak dapat dimuat.</p><Button variant="outline" size="sm" onClick={() => void detailPengumuman.refetch()}><ArrowClockwise size={18} aria-hidden />Coba lagi</Button></div> : detailPengumuman.data ? (
          <article className="max-h-[70dvh] overflow-y-auto pb-5">
            <p className="break-words text-xs text-steel [overflow-wrap:anywhere]">{detailPengumuman.data.author_name} · {detailPengumuman.data.published_at ? new Date(detailPengumuman.data.published_at).toLocaleString('id-ID') : ''}</p>
            {detailPengumuman.data.updated_at && detailPengumuman.data.published_at && Date.parse(detailPengumuman.data.updated_at) > Date.parse(detailPengumuman.data.published_at) && <p className="mt-1 text-xs text-steel">Diperbarui {new Date(detailPengumuman.data.updated_at).toLocaleString('id-ID')}</p>}
            <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-ink [overflow-wrap:anywhere]">{detailPengumuman.data.isi}</p>
          </article>
        ) : null}
      </LembarBawah>
    </div>
  );
}
