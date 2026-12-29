import { useState } from 'react';
import {
  CalendarDots,
  ArrowClockwise,
  CameraPlus,
  GearSix,
  Megaphone,
  PencilSimple,
  CheckSquare,
  ClipboardText,
  ClockCountdown,
  Fingerprint,
  Receipt,
  SignIn,
  SignOut,
  Table,
  Users,
  Wallet,
} from '@phosphor-icons/react';
import { pesanError, type PengumumanDetail, type PengumumanRingkas } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import { blokKerja, pasanganBlok, pulangTerlewat, tautanTutup } from '../lib/absen';
import { PeringatanBelumPulang } from '../komponen/PeringatanBelumPulang';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { LembarBawah } from '../komponen/LembarBawah';
import { TautanLayar } from '../komponen/TautanLayar';
import { tertutup } from '../lib/halaman-akses';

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
  const [semuaMemo, setSemuaMemo] = useState(false);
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
    { ke: '/jadwal', label: 'Jadwal saya', Ikon: CalendarDots },
    { ke: '/riwayat', label: 'Daftar kehadiran', Ikon: ClipboardText },
    { ke: '/roster', label: 'Roster tim', Ikon: Table },
    { ke: '/direktori', label: 'Direktori', Ikon: Users },
    { ke: '/lembur', label: 'Lembur', Ikon: ClockCountdown },
    { ke: '/klaim', label: 'Klaim', Ikon: Receipt },
    { ke: '/slip', label: 'Slip gaji', Ikon: Wallet },
    // Absen and Akun live in the bottom bar, so they are not tiled here.
    ...(t.wajahTerdaftar ? [] : [{ ke: '/daftar-wajah', label: 'Daftar Wajah', Ikon: Fingerprint }]),
    // A wakil (F12) only gets the approval queue: lingkup stays 'sendiri', so the
    // team tiles below keep depending on lingkup alone.
    ...(t.lingkup === 'divisi' || (t.mewakili ?? []).length > 0 ? [{ ke: '/persetujuan', label: 'Persetujuan', Ikon: CheckSquare }] : []),
    ...(t.lingkup === 'divisi' || t.bolehSetujuRekrutmen ? [{ ke: '/permintaan-tenaga', label: t.bolehSetujuRekrutmen ? 'Persetujuan rekrutmen' : 'Permintaan tenaga', Ikon: Users }] : []),
  ].filter((m) => !tertutup(m.ke, t.halamanDitutup));
  const memo = pengumuman.data ?? [];
  const belumMasuk = t.perhatian.find((p) => p.kode === 'belum_masuk');
  const kemarinTanpaAbsen = t.perhatian.find((p) => p.kode === 'kemarin_tanpa_absen');
  const perhatianLain = t.perhatian.filter((p) => p.kode !== 'belum_masuk' && p.kode !== 'kemarin_tanpa_absen');
  const bolehPulang = t.bolehPulang != null && (punyaBlok
    ? kerja.blok === (t.blokAktif ?? 1) && pasanganBlok(ketukan, kerja.blok).masuk != null && pasanganBlok(ketukan, kerja.blok).pulang == null
    : t.masuk != null && t.pulang == null);

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Jadwal shift hari ini" className="rounded-panel border border-hairline-soft bg-canvas shadow-panel text-ink">
        <h2 className="rounded-t-2xl bg-gold-soft px-4 py-3 text-center text-sm font-semibold">
          Jadwal {new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(`${t.tgl}T12:00:00+07:00`))}
        </h2>
        <div className="px-4 py-4">
        <div className="mb-4 text-center">
          <p className="text-lg font-semibold leading-snug tracking-tight">
            {t.shift === false ? 'Jadwal tidak terbaca' : t.shift === null ? 'Belum ada jadwal' : t.shift.libur ? 'Hari libur' : t.shift.kode}
          </p>
          {!punyaBlok && t.shift !== false && t.shift !== null && !t.shift.libur && (
            <p className="mt-1 text-base tabular-nums">{t.shift.mulai}–{t.shift.selesai}{t.shift.selesai < t.shift.mulai ? ' (+1 hari)' : ''}</p>
          )}
        </div>
        {!punyaBlok && t.shift !== false && t.shift !== null && t.shift.kode.toUpperCase().includes('SPLIT') && (
          <p className="mb-3 text-xs text-charcoal">Jam blok split belum diatur HR. Absen tetap tercatat.</p>
        )}
        {punyaBlok && (
            <ul aria-label="Ringkasan blok hari ini" className="flex flex-col gap-2 text-left text-sm">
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
            </ul>
        )}
        <div className="mt-4 grid grid-cols-2 rounded-field bg-primary" role="group" aria-label="Pilih absen masuk atau absen pulang">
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
        {belumMasuk && <p className="mt-2 text-center text-sm font-medium text-coral-dark">{belumMasuk.judul}</p>}
        {punyaBlok && <p className="mt-2 text-center text-xs text-charcoal">{kerja.selesai ? 'Semua blok sudah selesai.' : `Absen untuk Blok ${kerja.blok}`}</p>}
        {!punyaBlok && t.masuk && (
          <p className="mt-3 text-center text-sm">
            Masuk <span className="font-semibold">{t.masuk.jam}</span>
            {t.masuk.status !== 'VALID' && <> <LencanaStatus status={t.masuk.status} /></>}
            {t.pulang && <> · Pulang <span className="font-semibold">{t.pulang.jam}</span></>}
            {t.pulang && t.pulang.status !== 'VALID' && <> <LencanaStatus status={t.pulang.status} /></>}
          </p>
        )}
        {bolehPulang && <p className="mt-1 text-center text-sm">Boleh pulang <span className="font-semibold">{t.bolehPulang}</span></p>}
        </div>
      </section>

      {t.sisaKemarin && (
        <PeringatanBelumPulang
          sisa={t.sisaKemarin}
          aksi={
            <Button asChild className="mt-3 w-full">
              <TautanLayar ke={tautanTutup(t.sisaKemarin)}>
                {t.sisaKemarin.perlu_koreksi ? <PencilSimple size={18} aria-hidden /> : <SignOut size={18} aria-hidden />}
                {t.sisaKemarin.perlu_koreksi ? 'Isi jam pulang' : 'Absen pulang sekarang'}
              </TautanLayar>
            </Button>
          }
        />
      )}

      {kemarinTanpaAbsen && (
        <section aria-label={kemarinTanpaAbsen.judul} className={cardVariants({ variant: 'kuning' })}>
          <p className="font-medium text-ink">{kemarinTanpaAbsen.judul}</p>
          <p className="mt-1 text-sm text-charcoal">{kemarinTanpaAbsen.pesan}</p>
          {!tertutup('/pengajuan/koreksi', t.halamanDitutup) && (
            <Button asChild variant="outline" className="mt-3 w-full">
              <TautanLayar ke={kemarinTanpaAbsen.layar}>Ajukan koreksi</TautanLayar>
            </Button>
          )}
        </section>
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
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Memo dari HRD</CardTitle>
            {memo.length > 1 && (
              <Button variant="link" onClick={() => setSemuaMemo((v) => !v)} aria-expanded={semuaMemo} className="min-h-11 text-sm">
                {semuaMemo ? 'Ringkas' : `Lihat semua (${memo.length})`}
              </Button>
            )}
          </div>
          {pengumuman.isPending && <p role="status" className="mt-2 text-sm text-steel">Memuat memo…</p>}
          {pengumuman.isError && <div className="mt-2 flex items-center justify-between gap-3"><p role="alert" className="text-sm text-coral-dark">Memo tidak dapat dimuat.</p><Button variant="outline" size="sm" onClick={() => void pengumuman.refetch()}><ArrowClockwise size={18} aria-hidden />Coba lagi</Button></div>}
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {(semuaMemo ? memo : memo.slice(0, 1)).map((p) => (
              <li key={p.id} className="py-3 first:pt-1 last:pb-0">
                <button type="button" onClick={() => setPilihPengumuman(p.id)} className="min-h-11 w-full rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep">
                  <span className="block whitespace-normal break-words text-sm font-medium text-ink [overflow-wrap:anywhere]">{p.judul}</span>
                  <span className="mt-0.5 block text-xs text-steel">{p.published_at ? new Date(p.published_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span>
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

      {perhatianLain.length > 0 && (
        <section aria-label="Perlu perhatian" className={cardVariants()}>
          <CardTitle>Perlu perhatian</CardTitle>
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {perhatianLain.map((p, i) => {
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
