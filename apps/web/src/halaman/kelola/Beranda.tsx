import { Link } from 'react-router';
import { type HrisSettings, type RosterRingkasan, type SaldoMe } from '@laksamana/api';
import { ArrowRight, CalendarCheck, CaretRight, Coins, IdentificationCard, Info, Play, Wallet } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { cardVariants } from '@/komponen/ui/card';
import { StatusAsync } from '../../komponen/StatusAsync';
import { JENIS_KEPUTUSAN, labelJenis, tintJenis, useKotakKeputusan } from '../../lib/keputusan';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { bulanSasaran } from '../../lib/tanggal-wib';
import { dalamJendelaBeranda, urutPersenTerendah } from './roster-kelengkapan';
import { hitungHangusDekat, kedaluwarsaTerdekat } from './saldo-helpers';

// Beranda Kelola (mockup 01): HR opens Kelola to decide, so the page leads
// with what waits for a decision today, per kind and the five oldest items,
// then the routine tasks of the month. The kind tints match the inbox.

const TUGAS = [
  { ke: '/kelola/roster', judul: 'Roster bulan depan', teks: 'Lihat jadwal per divisi dan aktivitas Kepala Divisi', Ikon: CalendarCheck },
  { ke: '/kelola/uang-makan', judul: 'Rekap uang makan', teks: 'Periksa lalu kunci periode bulan lalu', Ikon: Coins },
  { ke: '/kelola/karyawan', judul: 'Karyawan', teks: 'Tambah kru dan ubah data kru', Ikon: IdentificationCard },
  { ke: '/kelola/payroll/run', judul: 'Run payroll', teks: 'Hitung, kunci, dan bayar gaji bulan ini', Ikon: Play },
  { ke: '/kelola/payroll/struktur', judul: 'Struktur gaji', teks: 'Atur pokok, tunjangan, dan pajak per karyawan', Ikon: Wallet },
];

function tanggalHariIni(): string {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date());
}

export function BerandaKelola() {
  const today = useToday();
  const settings = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const hariMulai = Number(settings.data?.rosterHariMulai ?? 20);
  const tanggal = today.data?.tgl ?? '';
  const bulan = tanggal ? bulanSasaran(tanggal, hariMulai) : '';
  const roster = useQueryAman(['roster-ringkasan', bulan], () => klien.get<RosterRingkasan>(`/hris/kelola/roster/ringkasan?bulan=${bulan}`), { enabled: today.data?.lingkup === 'semua' && bulan !== '' && dalamJendelaBeranda(tanggal, hariMulai) });
  const kotak = useKotakKeputusan();
  const teratas = kotak.semua.slice(0, 5);
  const n = kotak.semua.length;
  const menungguKepala = kotak.per.pengajuan.filter((p) => p.asli.status === 'MENUNGGU').length;
  const menungguHr = kotak.per.pengajuan.filter((p) => p.asli.status === 'MENUNGGU_HRD').length;
  const rincianTahap = [
    menungguKepala > 0 ? `${menungguKepala} pengajuan menunggu Kepala Divisi` : '',
    menungguHr > 0 ? `${menungguHr} pengajuan menunggu HR` : '',
  ].filter(Boolean).join(' · ');
  const ringkasanKeputusan = kotak.memuat && n === 0
    ? 'Memuat yang menunggu…'
    : kotak.gagal.length > 0
      ? n === 0 ? 'Data keputusan belum lengkap.' : `Data belum lengkap; ${n} item berhasil dimuat.`
      : n === 0
        ? 'Tidak ada item yang menunggu keputusan.'
        : `${n} item menunggu.${rincianTahap ? ` ${rincianTahap}.` : ''}`;
  // Saldo sendiri sebagai sinyal: PH yang hangus ≤14 hari dihitung dengan
  // logika yang sama dengan layar Saldo (saldo-helpers). Gagal/403 disembunyikan,
  // bukan error: kru tanpa hak saldo tetap memakai Beranda.
  const saldoQ = useQueryAman(['saldo-ringkas'], () => klien.get<SaldoMe>('/hris/balances/me'));
  const barisSaldo =
    saldoQ.data?.PH && saldoQ.data?.CUTI && Array.isArray(saldoQ.data.PH.hangus_dekat)
      ? { user_id: '', nama: '', PH: saldoQ.data.PH, CUTI: saldoQ.data.CUTI }
      : null;
  const hangusDekat = barisSaldo ? hitungHangusDekat(barisSaldo, 14) : [];
  const terdekat = barisSaldo ? kedaluwarsaTerdekat(barisSaldo) : null;
  const totalHangus = hangusDekat.reduce((a, h) => a + h.sisa, 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-steel">{tanggalHariIni()}</p>
          <h1 className="text-[32px] font-medium leading-tight tracking-tight text-ink">Perlu keputusan hari ini</h1>
          <p className="mt-1 text-sm text-slate">
            {ringkasanKeputusan}{' '}
            <Link to="/kelola/riwayat/pengajuan" className="text-brand-blue underline underline-offset-2">Semua pengajuan</Link>
          </p>
        </div>
        <Button asChild>
          <Link to="/kelola/keputusan">
            Buka kotak keputusan
            <ArrowRight size={18} weight="bold" aria-hidden />
          </Link>
        </Button>
      </div>

      {kotak.gagal.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-coral-light p-3 text-sm text-coral-dark">
          <span>Gagal memuat: {kotak.gagal.map(labelJenis).join(', ')}.</span>
          <Button variant="outline" size="sm" onClick={kotak.segarkan}>Coba lagi</Button>
        </div>
      )}

      <ul aria-label="Menunggu per jenis" className="grid grid-cols-2 overflow-hidden rounded-2xl border border-hairline sm:grid-cols-3 lg:grid-cols-5">
        {JENIS_KEPUTUSAN.map((j) => (
          <li key={j.jenis} className={j.tint}>
            <Link
              to={`/kelola/keputusan?jenis=${j.jenis}`}
              className="baris-tekan flex min-h-24 flex-col items-center justify-center gap-1 px-3 py-4 text-center"
            >
              <span className="text-[32px] font-semibold leading-none text-ink">
                {kotak.memuat ? '…' : kotak.gagal.includes(j.jenis) ? '—' : kotak.per[j.jenis].length}
              </span>
              <span className="text-sm text-ink">{j.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="judul-teratas" className={`${cardVariants()} p-0`}>
        <h2 id="judul-teratas" className="px-5 pb-3 pt-5 text-[22px] font-medium tracking-tight text-ink">Yang paling lama menunggu</h2>
        {kotak.memuat && n === 0 ? (
          <div className="px-5 pb-5">
            <StatusAsync status="memuat" kosong={false} salah="" cobaLagi={kotak.segarkan} offline={!navigator.onLine}>{() => null}</StatusAsync>
          </div>
        ) : teratas.length === 0 ? (
          <p role="status" className="px-5 pb-5 text-sm text-steel">
            {kotak.gagal.length > 0
              ? 'Sumber yang berhasil dimuat tidak memiliki item menunggu. Data belum lengkap.'
              : 'Tidak ada item yang menunggu keputusan.'}
          </p>
        ) : (
          <ul className="divide-y divide-hairline-soft border-t border-hairline">
            {teratas.map((i) => (
              <li key={`${i.jenis}-${i.id}`}>
                <Link
                  to={`/kelola/keputusan?jenis=${i.jenis}&id=${encodeURIComponent(i.id)}`}
                  className="baris-tekan flex min-h-16 items-center gap-3 px-5 py-3 hover:bg-surface"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {i.nama}{i.divisi !== '' ? <span className="font-normal text-steel"> · {i.divisi}</span> : null}
                    </span>
                    <span className="block truncate text-xs text-slate">{i.ringkas}</span>
                  </span>
                  <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-medium text-ink sm:inline ${tintJenis(i.jenis)}`}>
                    {labelJenis(i.jenis)}
                  </span>
                  <span className="hidden w-40 shrink-0 text-sm text-slate md:block">{i.tanggal}</span>
                  <CaretRight size={18} aria-hidden className="shrink-0 text-steel" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {n > teratas.length && (
          <Link to="/kelola/keputusan" className="flex min-h-11 items-center gap-1 border-t border-hairline px-5 text-sm font-medium text-ink">
            Lihat semua {n}
            <ArrowRight size={16} aria-hidden />
          </Link>
        )}
      </section>

      {hangusDekat.length > 0 && terdekat !== null && (
        <section aria-label="Saldo perlu perhatian" className={`${cardVariants()} flex flex-col gap-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink">Saldo perlu perhatian</h2>
            <Badge variant="tunggu">{`${totalHangus} hari PH hangus ${terdekat}`}</Badge>
          </div>
          <p className="text-sm text-steel">
            {totalHangus} hari PH hangus {terdekat}. Putuskan pengajuan PH sebelum hangus.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm"><Link to="/kelola/saldo">Buka saldo</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to="/kelola/riwayat/pengajuan">Riwayat pengajuan</Link></Button>
          </div>
        </section>
      )}

      <section aria-labelledby="judul-tugas" className="flex flex-col gap-3">
        <h2 id="judul-tugas" className="text-[22px] font-medium tracking-tight text-ink">Tugas rutin</h2>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {TUGAS.map((t) => (
            <li key={t.ke}>
              <Link to={t.ke} className={`${cardVariants()} baris-tekan flex min-h-20 items-center gap-3`}>
                <t.Ikon size={26} weight="duotone" aria-hidden className="shrink-0 text-ink" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{t.judul}</span>
                  <span className="block text-xs text-steel">{t.teks}</span>
                </span>
                <CaretRight size={18} aria-hidden className="shrink-0 text-steel" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="flex items-start gap-2 text-sm text-slate">
          <Info size={18} aria-hidden className="mt-0.5 shrink-0" />
          <span>
            Roster diterbitkan langsung oleh Kepala Divisi. HR memantau perubahannya di{' '}
            <Link to="/kelola/roster/aktivitas" className="text-brand-blue underline underline-offset-2">Aktivitas roster</Link>.
          </span>
        </p>
      </section>
      {today.data?.lingkup === 'semua' && tanggal !== '' && dalamJendelaBeranda(tanggal, hariMulai) && roster.data && (
        <section aria-labelledby="judul-roster-ringkas" className={`${cardVariants()} flex flex-col gap-3`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="judul-roster-ringkas" className="text-lg font-semibold text-ink">
                Roster {new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' }).format(new Date(`${bulan}-01T12:00:00Z`))}
              </h2>
              <p className="text-sm text-steel">
                {roster.data.divisi.filter((d) => d.selesai).length}/{roster.data.divisi.length} Divisi selesai · tenggat{' '}
                {new Date(`${roster.data.tenggat}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}
              </p>
            </div>
            <Button asChild variant="outline"><Link to={`/kelola/roster?bulan=${bulan}&tampilan=ringkasan`}>Buka Ringkasan roster</Link></Button>
          </div>
          <ul className="flex flex-col divide-y divide-hairline-soft">
            {urutPersenTerendah(roster.data.divisi).slice(0, 3).map((d) => (
              <li key={d.divisi_id} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                <span className="font-medium text-ink">{d.divisi}</span>
                <span className="text-steel">{d.persen}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
