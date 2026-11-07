import { useState } from 'react';
import {
  CalendarDots,
  ClipboardText,
  Clock,
  ClockCountdown,
  Fingerprint,
  ListBullets,
  Receipt,
  Table,
  User,
  Users,
  Wallet,
} from '@phosphor-icons/react';
import { humanAlasan, pesanError, type JadwalSayaItem, type PengumumanDetail, type PengumumanRingkas, type TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import { blokKerja, keteranganPulang, pasanganBlok, pulangTerlewat } from '../lib/absen';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { StripSaldo } from '../komponen/StripSaldo';
import { LembarBawah } from '../komponen/LembarBawah';
import { TautanLayar } from '../komponen/TautanLayar';
import { geserHari, ringkasShift, tanggalKini } from './jadwal';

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
    { ke: '/jadwal', label: 'Jadwal', Ikon: CalendarDots },
    { ke: '/roster', label: 'Roster tim', Ikon: Table },
    { ke: '/direktori', label: 'Direktori', Ikon: Users },
    { ke: '/riwayat', label: 'Riwayat', Ikon: ListBullets },
    { ke: '/lembur', label: 'Lembur', Ikon: ClockCountdown },
    { ke: '/klaim', label: 'Klaim', Ikon: Receipt },
    { ke: '/slip', label: 'Slip gaji', Ikon: Wallet },
    t.wajahTerdaftar
      ? { ke: '/profil', label: 'Akun Saya', Ikon: User }
      : { ke: '/daftar-wajah', label: 'Daftar Wajah', Ikon: Fingerprint },
    ...(t.lingkup === 'divisi' ? [{ ke: '/persetujuan', label: 'Persetujuan', Ikon: ClipboardText }] : []),
    ...(t.lingkup === 'divisi' || t.bolehSetujuRekrutmen ? [{ ke: '/permintaan-tenaga', label: t.bolehSetujuRekrutmen ? 'Persetujuan rekrutmen' : 'Permintaan tenaga', Ikon: Users }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Jadwal shift hari ini" className={cardVariants({ variant: 'kuning' })}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium">Jadwal shift untuk {t.tgl}</p>
          {punyaBlok && t.shift !== false && t.shift !== null && (
            <span className="rounded-full bg-canvas/70 px-3 py-1 text-sm font-semibold">
              {t.shift.kode} · {blokList.length} blok
            </span>
          )}
        </div>
        {!punyaBlok && <p className="mt-2 text-center text-[28px] font-medium leading-tight tracking-tight">{labelShift(t.shift)}</p>}
        {!punyaBlok && t.shift !== false && t.shift !== null && t.shift.kode.toUpperCase().includes('SPLIT') && (
          <p className="mt-1 text-center text-xs text-charcoal">Jam blok split belum diatur HR. Absen tetap tercatat.</p>
        )}
        {labelSumber(t.shift) != null && (
          <p className="mt-1 text-center text-sm text-charcoal">{labelSumber(t.shift)}</p>
        )}
        {teksBesok !== '' && <p className="mt-1 text-center text-sm">{teksBesok}</p>}
        <div className="mt-4 flex gap-2" role="group" aria-label="Pilih absen masuk atau absen pulang">
          <Button asChild className="flex-1">
            <TautanLayar ke={`/absen?arah=${punyaBlok && pasanganBlok(ketukan, kerja.blok).masuk ? 'pulang' : 'masuk'}`}>
              {punyaBlok ? `${pasanganBlok(ketukan, kerja.blok).masuk ? 'Absen Pulang' : 'Absen Masuk'} Blok ${kerja.blok}` : 'Absen Masuk'}
            </TautanLayar>
          </Button>
        </div>
        {t.shift === null && (
          <p className="mt-2 text-center text-sm text-charcoal">Tanpa jadwal: tulis catatan saat absen.</p>
        )}
        <div className="mt-4 flex flex-col gap-1 text-sm">
          {punyaBlok ? (
            <ul aria-label="Ringkasan blok hari ini" className="flex flex-col gap-2">
              {blokList.map((b, i) => {
                const nomor = i + 1;
                const p = pasanganBlok(ketukan, nomor);
                const telat = p.masuk?.status === 'VALID' && (p.masuk.telat_menit ?? 0) > 0;
                return (
                  <li key={nomor}>
                    <div className={`rounded-xl border p-3 ${kerja.blok === nomor ? 'border-moss-dark bg-teal-light/40' : 'border-hairline-soft bg-canvas'}`}>
                    <p className="font-medium">Blok {nomor} <span className="font-normal text-charcoal">· {b.mulai}–{b.selesai}</span></p>
                    <p className="text-charcoal">
                      {p.masuk ? (
                        <>
                          Masuk <span className="font-semibold text-ink">{p.masuk.jam}</span>{' '}
                          <LencanaStatus status={p.masuk.status} />
                        </>
                      ) : (
                        'Belum mulai'
                      )}
                      {' · '}
                      {p.pulang ? (
                        <>
                          Pulang <span className="font-semibold text-ink">{p.pulang.jam}</span>{' '}
                          <LencanaStatus status={p.pulang.status} />
                        </>
                      ) : (
                        p.masuk ? 'Pulang —' : 'Belum mulai'
                      )}
                    </p>
                    {telat && <p className="text-coral-dark">Telat {Math.round(p.masuk?.telat_menit ?? 0)} mnt</p>}
                    {pulangTerlewat(ketukan, nomor) && <p className="text-coral-dark">Pulang terlewat</p>}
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
        {t.masuk && jadwalBerbedaDariSnapshot(t) && (
          <p className="mt-2 text-xs text-steel">Jadwal yang terbaca sekarang ({labelShift(t.shift)}) berbeda dari sumber jam yang tersimpan saat masuk ({t.masuk.shift_sumber || 'tanpa jadwal'}{t.masuk.shift_kode ? ` · ${t.masuk.shift_kode} ${t.masuk.shift_mulai}–${t.masuk.shift_selesai}` : ''}). Target tetap memakai sumber ketukan masuk.</p>
        )}
      </section>

      {t.sisaKemarin && (
        <section aria-label="Kemarin belum clock-out" className={cardVariants({ variant: 'kuning' })}>
          <p className="font-medium text-ink">
            Kemarin ({t.sisaKemarin.tanggal_kerja}) belum clock-out.
          </p>
          <p className="mt-1 text-sm text-steel">
            Absen masuk tercatat pukul {t.sisaKemarin.masuk_jam} tanpa pulang. Clock-out
            sekarang akan menutup hari kemarin, bukan hari ini. Bila jamnya sudah lewat,
            ajukan koreksi dengan jam yang benar.
          </p>
          <Button asChild className="mt-3 w-full">
            <TautanLayar ke="/pengajuan/koreksi">Ajukan koreksi absen</TautanLayar>
          </Button>
        </section>
      )}

      {t.wajahTerdaftar && (t.wajahJumlah ?? 0) >= 1 && (t.wajahJumlah ?? 0) < 3 && (
        <section aria-label="Lengkapi wajah" className={cardVariants()}>
          <p className="font-medium text-ink">Lengkapi wajah ({t.wajahJumlah} dari 3 foto).</p>
          <p className="mt-1 text-sm text-steel">Tambah 1 foto lagi agar absen tetap cocok saat rambut berubah.</p>
          <Button asChild className="mt-3 w-full">
            <TautanLayar ke="/lengkapi-wajah">Tambah foto</TautanLayar>
          </Button>
        </section>
      )}

      <nav aria-label="Menu kru" className="grid grid-cols-2 gap-2">
        {menu.map((m, i) => (
          <TautanLayar
            key={m.ke + m.label}
            ke={m.ke}
            gaya={susul ? { animationDelay: `${Math.min(i * 25, 175)}ms` } : undefined}
            className={`tile-tekan flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-hairline-soft bg-canvas px-1 py-2 text-center${susul ? ' tile-masuk' : ''}`}
          >
            <span className={`grid h-11 w-11 place-items-center rounded-full text-ink ${TINTA[i % TINTA.length]}`}>
              <m.Ikon size={22} weight="duotone" aria-hidden />
            </span>
            <span className="text-xs font-medium leading-tight text-ink">{m.label}</span>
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
                  {p.kode === 'roster_bulan_depan' || p.kode === 'draf_gaji_menunggu' || p.kode === 'draf_gaji_dikembalikan' ? (
                    <TautanLayar
                      ke={p.layar || '/kelola/roster'}
                      className="block min-h-11 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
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

      {(pengumuman.isPending || pengumuman.isError || (pengumuman.data?.length ?? 0) > 0) && (
        <section aria-label="Pengumuman terbaru" className={cardVariants()}>
          <CardTitle>Pengumuman</CardTitle>
          {pengumuman.isPending && <p role="status" className="mt-2 text-sm text-steel">Memuat pengumuman…</p>}
          {pengumuman.isError && <div className="mt-2 flex items-center justify-between gap-3"><p role="alert" className="text-sm text-coral-dark">Pengumuman tidak dapat dimuat.</p><Button variant="outline" size="sm" onClick={() => void pengumuman.refetch()}>Coba lagi</Button></div>}
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {pengumuman.data?.map((p) => (
              <li key={p.id} className="py-3 first:pt-1 last:pb-0">
                <button type="button" onClick={() => setPilihPengumuman(p.id)} className="min-h-11 w-full rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue">
                  <span className="block whitespace-normal break-words text-sm font-medium text-ink [overflow-wrap:anywhere]">{p.judul}</span>
                  <span className="mt-0.5 block line-clamp-2 whitespace-normal break-words text-sm text-steel [overflow-wrap:anywhere]">{p.cuplikan}</span>
                  <span className="mt-1 block text-xs text-steel">{p.author_name} · {p.published_at ? new Date(p.published_at).toLocaleDateString('id-ID') : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <StripSaldo />

      {t.bolehKelola === true && (
        <Button asChild className="w-full">
          <TautanLayar ke="/kelola">Kelola</TautanLayar>
        </Button>
      )}
      {t.lingkup === 'semua' && t.bolehKelola !== true && t.bolehFinance !== true && (
        <Button asChild className="w-full">
          <TautanLayar ke="/kelola/rekrutmen">Rekrutmen</TautanLayar>
        </Button>
      )}
      {t.bolehPengumuman === true && (
        <Button asChild variant="outline" className="w-full">
          <TautanLayar ke="/pengumuman">Kelola pengumuman</TautanLayar>
        </Button>
      )}
      <LembarBawah sisi="kanan" terbuka={pilihPengumuman !== null} tutup={() => setPilihPengumuman(null)} judul={detailPengumuman.data?.judul ?? 'Pengumuman'} tutupLuar>
        {detailPengumuman.isPending ? <p role="status" className="text-sm text-steel">Memuat pengumuman…</p> : detailPengumuman.isError ? <div className="flex items-center justify-between gap-3"><p role="alert" className="text-sm text-coral-dark">Pengumuman tidak dapat dimuat.</p><Button variant="outline" size="sm" onClick={() => void detailPengumuman.refetch()}>Coba lagi</Button></div> : detailPengumuman.data ? (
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
