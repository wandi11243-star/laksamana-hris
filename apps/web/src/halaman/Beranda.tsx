import { useState } from 'react';
import {
  CalendarBlank,
  ChartBar,
  Compass,
  Clock,
  FileText,
  Fingerprint,
  ListBullets,
  Ticket,
  User,
} from '@phosphor-icons/react';
import { humanAlasan, pesanError, type TodayResponse } from '@laksamana/api';
import { klien } from '../lib/api';
import { useDataAplikasi } from '../lib/data';
import { useQueryAman } from '../lib/query-aman';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { StripSaldo } from '../komponen/StripSaldo';
import { TautanLayar } from '../komponen/TautanLayar';

function labelShift(shift: TodayResponse['shift']): string {
  if (shift === false) return 'Jadwal tidak terbaca.';
  if (shift === null) return 'Tidak ada jadwal hari ini.';
  return `${shift.kode} ${shift.mulai}–${shift.selesai}`;
}

// Pastel icon chips echo the sticky-note palette; the rotation is fixed so
// each destination keeps one recognizable color.
const TINTA = ['bg-rose-light', 'bg-teal-light', 'bg-coral-light', 'bg-yellow-light'];

// Tile stagger runs once per app load (module flag); later visits to Beranda
// stay still. Dev StrictMode double-renders and skips it, production plays.
let sudahSusul = false;

export function Beranda() {
  const q = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const data = useDataAplikasi();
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
  // Every tile below points at a shipped crew route (R-24); the last tile
  // offers face enrollment only while it is still missing.
  const menu = [
    { ke: '/absen', label: 'Presensi Online', Ikon: Clock },
    { ke: '/riwayat', label: 'Daftar Kehadiran', Ikon: ListBullets },
    { ke: '/pengajuan', label: 'Pengajuan', Ikon: FileText },
    { ke: '/kalender', label: 'Kalender', Ikon: CalendarBlank },
    { ke: '/skor', label: 'Skor', Ikon: ChartBar },
    { ke: '/tiket', label: 'Tiket', Ikon: Ticket },
    { ke: '/onboarding', label: 'Onboarding', Ikon: Compass },
    t.wajahTerdaftar
      ? { ke: '/profil', label: 'Akun Saya', Ikon: User }
      : { ke: '/daftar-wajah', label: 'Daftar Wajah', Ikon: Fingerprint },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Jadwal shift hari ini" className="kartu-kuning">
        <p className="text-center text-sm font-medium">Jadwal shift untuk {t.tgl}</p>
        <p className="mt-2 text-center text-[28px] font-medium leading-tight tracking-tight">{labelShift(t.shift)}</p>
        <div className="mt-4 flex gap-2" role="group" aria-label="Pilih clock in atau clock out">
          <TautanLayar ke="/absen?arah=masuk" className="btn btn-primer flex-1">
            Clock In
          </TautanLayar>
          <TautanLayar ke="/absen?arah=pulang" className="btn btn-sekunder flex-1 border-primary">
            Clock Out
          </TautanLayar>
        </div>
        <div className="mt-4 flex flex-col gap-1 text-sm">
          {t.masuk ? (
            <p>
              Anda telah berhasil clock in pada pukul <span className="font-semibold">{t.masuk.jam}</span>{' '}
              <LencanaStatus status={t.masuk.status} />
              {t.masuk.alasan_antrean.length > 0 && (
                <span className="text-charcoal"> ({humanAlasan(t.masuk.alasan_antrean)})</span>
              )}
            </p>
          ) : (
            <p className="text-charcoal">Belum clock in hari ini.</p>
          )}
          {t.masuk && t.bolehPulang != null && (
            <p>
              Boleh pulang <span className="font-semibold">{t.bolehPulang}</span>
            </p>
          )}
          {t.pulang && (
            <p>
              Clock out <span className="font-semibold">{t.pulang.jam}</span> <LencanaStatus status={t.pulang.status} />
            </p>
          )}
        </div>
      </section>

      {t.wajahTerdaftar && (t.wajahJumlah ?? 0) >= 1 && (t.wajahJumlah ?? 0) < 3 && (
        <section aria-label="Lengkapi wajah" className="kartu">
          <p className="font-medium text-ink">Lengkapi wajah ({t.wajahJumlah} dari 3 foto).</p>
          <p className="mt-1 text-sm text-steel">Tambah 1 foto lagi agar absen tetap cocok saat rambut berubah.</p>
          <TautanLayar ke="/lengkapi-wajah" className="btn btn-primer mt-3 w-full">
            Tambah foto
          </TautanLayar>
        </section>
      )}

      {data.pembaruan && (
        <section aria-label="Pembaruan data" className="kartu">
          <p className="font-medium text-ink">Pembaruan data tersedia.</p>
          <p className="mt-1 text-sm text-steel">Data lama tetap bisa dipakai.</p>
          <TautanLayar ke="/siapkan" className="btn btn-sekunder mt-3 w-full">
            Buka Siapkan aplikasi
          </TautanLayar>
        </section>
      )}

      <nav aria-label="Menu kru" className="grid grid-cols-4 gap-2">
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
        <section aria-label="Pengumuman" className="kartu">
          <h2 className="text-lg font-medium tracking-tight text-ink">Pengumuman</h2>
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {t.perhatian.map((p) => (
              <li key={p.kode} className="py-3 first:pt-1 last:pb-0">
                <p className="text-sm font-medium text-ink">
                  {p.tingkat === 'penting' && <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full bg-brand-coral" />}
                  {p.judul}
                </p>
                <p className="mt-0.5 text-sm text-steel">{p.pesan}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <StripSaldo />

      {t.lingkup !== 'sendiri' && (
        <TautanLayar ke="/kelola" className="btn btn-primer w-full">
          Kelola
        </TautanLayar>
      )}
    </div>
  );
}
