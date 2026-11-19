import { Link } from 'react-router';
import { type HrisSettings, type RosterRingkasan, type SaldoMe } from '@laksamana/api';
import {
  ArrowRight,
  CaretRight,
  CheckCircle,
  Clock,
  Play,
  WarningCircle,
} from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { cardVariants } from '@/komponen/ui/card';
import { StatusAsync } from '../../komponen/StatusAsync';
import { JENIS_KEPUTUSAN, labelJenis, useJumlahDwDadakan, useJumlahDwKoreksi, useKotakKeputusan } from '../../lib/keputusan';
import { klien } from '../../lib/api';
import { bacaRun, type RunBaca } from '../../lib/payroll-api';
import { jumlahSetuju } from '../../lib/payroll/persetujuan';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { bulanSasaran } from '../../lib/tanggal-wib';
import { dalamJendelaBeranda, urutPersenTerendah } from './roster-kelengkapan';
import { hitungHangusDekat, kedaluwarsaTerdekat } from './saldo-helpers';
import { labelTanggalPanjang } from '@/lib/tanggal-wib';
import { BagianTim } from './beranda/BagianTim';

function tanggalHariIni(): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
}

function bulanPayrollLalu(): string {
  const k = new Date();
  k.setDate(1);
  k.setMonth(k.getMonth() - 1);
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

const TAHAP_GAJI = [
  { no: 1, label: 'Kehadiran' },
  { no: 2, label: 'Bonus, potongan' },
  { no: 3, label: 'Susun Draf' },
  { no: 4, label: 'Persetujuan' },
  { no: 5, label: 'Bayar & Slip' },
] as const;

function statusGajiBulanIni(run: RunBaca | null | undefined): {
  tahapAktif: number;
  keterangan: string;
  lencana: { teks: string; varian: 'sukses' | 'info' | 'tunggu' | 'netral' | 'tolak' };
} {
  if (!run || run.status === 'BELUM') {
    return {
      tahapAktif: 1,
      keterangan: 'Belum disusun · Periksa kehadiran kru untuk memulai',
      lencana: { teks: 'Belum disusun', varian: 'netral' },
    };
  }
  if (run.status === 'TERKUNCI') {
    return {
      tahapAktif: 5,
      keterangan: run.kunci_oleh ? `Gaji terkunci oleh ${run.kunci_oleh}` : 'Gaji bulan ini sudah terkunci',
      lencana: { teks: 'Terkunci', varian: 'sukses' },
    };
  }
  if (run.draf_berubah) {
    return {
      tahapAktif: 3,
      keterangan: 'Data berubah sejak draf disimpan · Perlu disusun ulang',
      lencana: { teks: 'Perlu susun ulang', varian: 'tolak' },
    };
  }
  const setuju = jumlahSetuju(run.persetujuan);
  if (run.status === 'REVIEW' || setuju > 0) {
    return {
      tahapAktif: 4,
      keterangan: `${setuju} dari 3 sudah menyetujui · Menunggu persetujuan yang tersisa`,
      lencana: { teks: `Disetujui ${setuju} dari 3`, varian: 'info' },
    };
  }
  return {
    tahapAktif: 4,
    keterangan: 'Draf siap · Menunggu HR, Finance, dan Owner menyetujui',
    lencana: { teks: 'Menunggu persetujuan', varian: 'tunggu' },
  };
}

export function BerandaKelola() {
  const today = useToday();
  const settings = useQueryAman(['pengaturan'], () => klien.get<HrisSettings>('/hris/settings'));
  const hariMulai = Number(settings.data?.rosterHariMulai ?? 20);
  const tanggal = today.data?.tgl ?? '';
  const bulan = tanggal ? bulanSasaran(tanggal, hariMulai) : '';
  const roster = useQueryAman(
    ['roster-ringkasan', bulan],
    () => klien.get<RosterRingkasan>(`/hris/kelola/roster/ringkasan?bulan=${bulan}`),
    { enabled: today.data?.lingkup === 'semua' && bulan !== '' && dalamJendelaBeranda(tanggal, hariMulai) },
  );

  const kotak = useKotakKeputusan();
  // Dadakan and DW koreksi are decided on the DW page; the tile still counts them.
  const menungguDwLain = useJumlahDwDadakan() + useJumlahDwKoreksi();
  const teratas = kotak.semua.slice(0, 5);
  const n = kotak.semua.length;
  const menungguKepala = kotak.per.pengajuan.filter((p) => p.jenis === 'pengajuan' && p.asli.status === 'MENUNGGU').length;
  const menungguHr = kotak.per.pengajuan.filter((p) => p.jenis === 'pengajuan' && p.asli.status === 'MENUNGGU_HRD').length;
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

  // Payroll query for the processed month (previous month)
  const bolehPayroll = today.data?.lingkup === 'semua' || today.data?.bolehFinance === true;
  const bulanPayroll = bulanPayrollLalu();
  const payrollQ = useQueryAman(
    ['payroll-run', bulanPayroll],
    () => bacaRun(bulanPayroll),
    { enabled: bolehPayroll },
  );

  // Leave balance expiry warning
  const saldoQ = useQueryAman(['saldo-ringkas'], () => klien.get<SaldoMe>('/hris/balances/me'));
  const barisSaldo =
    saldoQ.data?.PH && saldoQ.data?.CUTI && Array.isArray(saldoQ.data.PH.hangus_dekat)
      ? { user_id: '', nama: '', PH: saldoQ.data.PH, CUTI: saldoQ.data.CUTI }
      : null;
  const hangusDekat = barisSaldo ? hitungHangusDekat(barisSaldo, 14) : [];
  const terdekat = barisSaldo ? kedaluwarsaTerdekat(barisSaldo) : null;
  const totalHangus = hangusDekat.reduce((a, h) => a + h.sisa, 0);

  const infoGaji = statusGajiBulanIni(payrollQ.data);
  const namaBulanPayroll = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(`${bulanPayroll}-01T12:00:00Z`));

  const perhatianList = today.data?.perhatian ?? [];

  return (
    <div className="flex flex-col gap-5">
      {/* Header Salam */}
      <div className="flex flex-col gap-1">
        <p className="text-[13px] font-medium text-steel">{tanggalHariIni()}</p>
        <h1 className="text-[28px] font-medium leading-tight tracking-tight text-ink">Beranda Kelola</h1>
      </div>

      {/* 1. Gaji bulan ini sampai tahap mana? (Khusus HR & Finance) */}
      {bolehPayroll && !payrollQ.isError && (
        <section
          aria-label="Status gaji bulan ini"
          className={`${cardVariants({ variant: 'kuning' })} flex flex-col gap-3.5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-yellow-dark">
                <Play size={14} weight="fill" aria-hidden /> Gaji Bulanan
              </span>
              <h2 className="text-base font-semibold text-ink">
                Periode {namaBulanPayroll}
              </h2>
            </div>
            <Badge variant={infoGaji.lencana.varian}>{infoGaji.lencana.teks}</Badge>
          </div>

          {/* Stepper 5 Tahap */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {TAHAP_GAJI.map((t) => {
              const sudah = t.no < infoGaji.tahapAktif;
              const aktif = t.no === infoGaji.tahapAktif;
              return (
                <div
                  key={t.no}
                  className={`flex flex-col gap-1 rounded-xl p-2.5 transition-all ${
                    aktif
                      ? 'border-2 border-brand-yellow bg-canvas shadow-xs'
                      : sudah
                        ? 'border border-hairline bg-surface'
                        : 'border border-dashed border-hairline bg-canvas/40 opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[11px] font-semibold">
                    {sudah ? (
                      <CheckCircle size={14} weight="fill" className="text-moss-dark shrink-0" aria-hidden />
                    ) : aktif ? (
                      <Clock size={14} weight="bold" className="text-yellow-dark shrink-0" aria-hidden />
                    ) : (
                      <span className="inline-block size-3.5 rounded-full border border-stone/50 text-center leading-none text-[9px] text-stone shrink-0">
                        {t.no}
                      </span>
                    )}
                    <span className={aktif ? 'text-yellow-dark font-bold' : sudah ? 'text-moss-dark' : 'text-stone'}>
                      Tahap {t.no}
                    </span>
                  </div>
                  <span className={`text-[13px] font-medium leading-tight ${aktif ? 'text-ink font-semibold' : sudah ? 'text-ink' : 'text-stone'}`}>
                    {t.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline/60 pt-3">
            <p className="text-[13px] text-steel">
              {infoGaji.keterangan}
            </p>
            <Button asChild size="sm">
              <Link to={`/kelola/payroll/run?bulan=${bulanPayroll}`}>
                Buka Gaji Bulanan
                <ArrowRight size={16} weight="bold" aria-hidden />
              </Link>
            </Button>
          </div>
        </section>
      )}

      {/* 2. Apa yang perlu saya kerjakan? */}
      <section aria-labelledby="judul-kerja" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="judul-kerja" className="text-[22px] font-medium leading-tight tracking-tight text-ink">
              Apa yang perlu saya kerjakan?
            </h2>
            <p className="text-[13px] text-slate">
              {ringkasanKeputusan}{' '}
              <Link to="/kelola/riwayat/pengajuan" className="text-brand-blue underline underline-offset-2">
                Semua pengajuan
              </Link>
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/kelola/keputusan">
              Buka kotak keputusan
              <ArrowRight size={16} weight="bold" aria-hidden />
            </Link>
          </Button>
        </div>

        {kotak.gagal.length > 0 && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-coral-light p-3 text-sm text-coral-dark">
            <span>Gagal memuat: {kotak.gagal.map(labelJenis).join(', ')}.</span>
            <Button variant="outline" size="sm" onClick={kotak.segarkan}>Coba lagi</Button>
          </div>
        )}

        {/* Tampilan Tenang Keputusan: Angka 0 redup, warna hanya untuk yang butuh tindakan */}
        <ul
          aria-label="Antrean keputusan per jenis"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8"
        >
          {JENIS_KEPUTUSAN.filter((j) => j.jenis !== 'dw' || kotak.dwAda).map((j) => {
            const jumlah = (kotak.per[j.jenis]?.length ?? 0) + (j.jenis === 'dw' ? menungguDwLain : 0);
            const adaTindakan = !kotak.memuat && !kotak.gagal.includes(j.jenis) && jumlah > 0;
            return (
              <li key={j.jenis}>
                <Link
                  to={`/kelola/keputusan?jenis=${j.jenis}`}
                  className={`baris-tekan flex min-h-[88px] flex-col justify-between rounded-xl border p-3 transition-colors ${
                    adaTindakan
                      ? 'border-hairline bg-surface shadow-2xs hover:border-steel'
                      : 'border-hairline-soft bg-canvas opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12px] font-medium leading-tight text-slate truncate">
                      {j.label}
                    </span>
                    {adaTindakan && (
                      <span className={`inline-block size-2 rounded-full ${j.tint}`} aria-hidden />
                    )}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span
                      className={`text-[28px] font-semibold leading-none tracking-tight ${
                        adaTindakan ? 'text-ink' : 'text-stone'
                      }`}
                    >
                      {kotak.memuat ? '…' : kotak.gagal.includes(j.jenis) ? '—' : jumlah}
                    </span>
                    <span className={`text-xs ${adaTindakan ? 'text-steel' : 'text-stone'}`}>
                      menunggu
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Item Perlu Perhatian dari API (termasuk cuti_data_kurang) */}
        {perhatianList.length > 0 && (
          <div aria-label="Peringatan data karyawan" className={`${cardVariants()} flex flex-col gap-2.5 p-4`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-coral-dark">
              <WarningCircle size={18} weight="bold" aria-hidden />
              <span>Perlu perhatian ({perhatianList.length})</span>
            </div>
            <ul className="flex flex-col divide-y divide-hairline-soft">
              {perhatianList.map((p, i) => (
                <li key={`${p.kode}-${i}`} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-ink">{p.judul}</p>
                    <p className="text-xs text-steel">{p.pesan}</p>
                  </div>
                  {p.layar && (
                    <Button asChild size="sm" variant="outline" className="self-start sm:self-auto shrink-0">
                      <Link to={p.layar}>Buka layar</Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Saldo perlu perhatian (PH mendekati hangus) */}
        {hangusDekat.length > 0 && terdekat !== null && (
          <section aria-label="Saldo perlu perhatian" className={`${cardVariants()} flex flex-col gap-2 p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Saldo PH perlu perhatian</h3>
              <Badge variant="tunggu">{`${totalHangus} hari PH hangus ${terdekat}`}</Badge>
            </div>
            <p className="text-xs text-steel">
              {totalHangus} hari PH hangus {terdekat}. Putuskan pengajuan PH kru sebelum hangus.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button asChild size="sm">
                <Link to="/kelola/saldo">Buka saldo</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/kelola/riwayat/pengajuan">Riwayat pengajuan</Link>
              </Button>
            </div>
          </section>
        )}
      </section>

      {/* Yang paling lama menunggu */}
      <section aria-labelledby="judul-teratas" className={`${cardVariants()} p-0`}>
        <div className="px-5 pb-3 pt-4">
          <h2 id="judul-teratas" className="text-lg font-semibold tracking-tight text-ink">
            Yang paling lama menunggu
          </h2>
        </div>
        {kotak.memuat && n === 0 ? (
          <div className="px-5 pb-5">
            <StatusAsync status="memuat" kosong={false} salah="" cobaLagi={kotak.segarkan} offline={!navigator.onLine}>
              {() => null}
            </StatusAsync>
          </div>
        ) : teratas.length === 0 ? (
          <p role="status" className="px-5 pb-5 text-sm text-steel">
            {kotak.gagal.length > 0
              ? 'Data belum lengkap; tidak ada item di antrean yang berhasil dimuat.'
              : 'Tidak ada item yang menunggu keputusan.'}
          </p>
        ) : (
          <ul className="divide-y divide-hairline-soft border-t border-hairline">
            {teratas.map((i) => (
              <li key={`${i.jenis}-${i.id}`}>
                <Link
                  to={`/kelola/keputusan?jenis=${i.jenis}&id=${encodeURIComponent(i.id)}`}
                  className="baris-tekan flex min-h-14 items-center gap-3 px-5 py-2.5 hover:bg-surface"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {i.nama}
                      {i.divisi !== '' ? <span className="font-normal text-steel"> · {i.divisi}</span> : null}
                    </span>
                    <span className="block truncate text-xs text-slate">{i.ringkas}</span>
                  </span>
                  <span className="hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-medium text-ink sm:inline bg-surface border border-hairline">
                    {labelJenis(i.jenis)}
                  </span>
                  <span className="hidden w-36 shrink-0 text-xs text-slate md:block">{labelTanggalPanjang(i.tanggal)}</span>
                  <CaretRight size={16} aria-hidden className="shrink-0 text-steel" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {n > teratas.length && (
          <Link
            to="/kelola/keputusan"
            className="flex min-h-11 items-center gap-1 border-t border-hairline px-5 text-sm font-medium text-ink hover:bg-surface"
          >
            Lihat semua {n}
            <ArrowRight size={16} aria-hidden />
          </Link>
        )}
      </section>

      {/* Ringkasan Roster */}
      {today.data?.lingkup === 'semua' && tanggal !== '' && dalamJendelaBeranda(tanggal, hariMulai) && roster.data && (
        <section aria-labelledby="judul-roster-ringkas" className={`${cardVariants()} flex flex-col gap-3 p-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="judul-roster-ringkas" className="text-base font-semibold text-ink">
                Roster {new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' }).format(new Date(`${bulan}-01T12:00:00Z`))}
              </h2>
              <p className="text-xs text-steel">
                {roster.data.divisi.filter((d) => d.selesai && d.sel_wajib > 0).length}/
                {roster.data.divisi.filter((d) => d.sel_wajib > 0).length || roster.data.divisi.length} Divisi selesai · tenggat{' '}
                {new Date(`${roster.data.tenggat}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to={`/kelola/roster?bulan=${bulan}&tampilan=ringkasan`}>Buka Ringkasan roster</Link>
            </Button>
          </div>
          <ul className="flex flex-col divide-y divide-hairline-soft border-t border-hairline-soft pt-1">
            {urutPersenTerendah(roster.data.divisi).slice(0, 3).map((d) => (
              <li key={d.divisi_id} className="flex min-h-10 items-center justify-between gap-3 text-sm">
                <span className="font-medium text-ink">{d.divisi}</span>
                <span className={d.sel_wajib === 0 ? 'text-xs text-steel' : 'text-steel font-mono'}>
                  {d.sel_wajib === 0 ? 'Belum ada posisi' : `${d.persen}%`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <BagianTim />
    </div>
  );
}
