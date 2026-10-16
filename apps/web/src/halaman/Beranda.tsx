import { Link } from 'react-router';
import { humanAlasan, pesanError, type TodayResponse } from '@laksamana/api';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { StripSaldo } from '../komponen/StripSaldo';

function labelShift(shift: TodayResponse['shift']): string {
  if (shift === false) return 'Jadwal tidak terbaca.';
  if (shift === null) return 'Tidak ada jadwal hari ini.';
  return `${shift.kode} ${shift.mulai}–${shift.selesai}`;
}

export function Beranda() {
  const q = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));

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
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded border border-garis bg-white p-4">
        <p className="text-sm text-bisik">{t.tgl} · {t.jam} WIB</p>
        <p className="mt-1 font-semibold">{labelShift(t.shift)}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded bg-latar p-3">
            <p className="text-xs text-bisik">Masuk</p>
            {t.masuk ? (
              <div className="mt-1 flex flex-col gap-1">
                <span className="font-bold">{t.masuk.jam}</span>
                <LencanaStatus status={t.masuk.status} />
                {t.masuk.alasan_antrean.length > 0 && (
                  <span className="text-xs text-bisik">{humanAlasan(t.masuk.alasan_antrean)}</span>
                )}
              </div>
            ) : (
              <p className="mt-1 text-sm text-bisik">Belum absen.</p>
            )}
          </div>
          <div className="rounded bg-latar p-3">
            <p className="text-xs text-bisik">Pulang</p>
            {t.pulang ? (
              <div className="mt-1 flex flex-col gap-1">
                <span className="font-bold">{t.pulang.jam}</span>
                <LencanaStatus status={t.pulang.status} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-bisik">Belum absen.</p>
            )}
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Link to="/absen" className="grid min-h-11 flex-1 place-items-center rounded bg-emas px-3 text-sm font-semibold text-white">
            Absen sekarang
          </Link>
          {!t.wajahTerdaftar && (
            <Link to="/daftar-wajah" className="grid min-h-11 flex-1 place-items-center rounded border border-garis px-3 text-sm font-medium text-emas">
              Daftarkan wajah
            </Link>
          )}
        </div>
      </div>

      {t.perhatian.length > 0 && (
        <section aria-label="Perlu perhatian" className="rounded border border-garis bg-white p-4">
          <h2 className="font-bold">Perlu perhatian</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {t.perhatian.map((p) => (
              <li key={p.kode} className="rounded bg-latar p-3">
                <p className="text-sm font-semibold">
                  {p.tingkat === 'penting' && <span aria-hidden className="mr-1 inline-block h-2 w-2 rounded-full bg-ditolak" />}
                  {p.judul}
                </p>
                <p className="mt-0.5 text-sm text-bisik">{p.pesan}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <StripSaldo />

      <nav aria-label="Lainnya" className="grid grid-cols-2 gap-2">
        {[
          { ke: '/riwayat', label: 'Riwayat' },
          { ke: '/kalender', label: 'Kalender' },
          { ke: '/pengajuan', label: 'Pengajuan' },
          { ke: '/skor', label: 'Skor' },
          { ke: '/tiket', label: 'Tiket' },
          { ke: '/onboarding', label: 'Onboarding' },
        ].map((m) => (
          <Link key={m.ke} to={m.ke} className="grid min-h-11 place-items-center rounded border border-garis bg-white px-3 text-sm font-medium text-emas">
            {m.label}
          </Link>
        ))}
        {t.lingkup !== 'sendiri' && (
          <Link to="/kelola" className="grid min-h-11 place-items-center rounded bg-emas px-3 text-sm font-semibold text-white">
            Kelola
          </Link>
        )}
      </nav>
    </div>
  );
}
