import { Link } from 'react-router';
import {
  ArrowRight,
  CheckCircle,
  Tray,
  Clock,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import type { DasborRekrutmen, JenisTindakRekrutmen } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { labelLevel, LencanaMendesak } from './level-rekrutmen';

const TAHAP = [
  { kode: 'BARU', label: 'Baru', warna: 'bg-stone' },
  { kode: 'DISARING', label: 'Disaring', warna: 'bg-steel' },
  { kode: 'INTERVIEW', label: 'Wawancara', warna: 'bg-gold-bright' },
  { kode: 'DITAWARI', label: 'Ditawari', warna: 'bg-brand-rose' },
  { kode: 'DITERIMA', label: 'Diterima', warna: 'bg-moss-dark' },
] as const;

/** Where a "perlu ditindak" item leads. */
function tujuan(jenis: JenisTindakRekrutmen, ref: string): string {
  switch (jenis) {
    case 'DRAF_BELUM_TERBIT':
      return '/kelola/rekrutmen/lowongan';
    case 'LAMARAN_LEWAT_BATAS':
      return `/kelola/rekrutmen/lamaran/${ref}`;
    default:
      return '/kelola/rekrutmen/kebutuhan';
  }
}

const AKSI: Record<JenisTindakRekrutmen, string> = {
  PERMINTAAN_BARU: 'Periksa',
  PROSES_LEWAT_TARGET: 'Lihat',
  DRAF_BELUM_TERBIT: 'Lengkapi',
  LAMARAN_LEWAT_BATAS: 'Buka',
};

function Kartu({
  angka,
  teks,
  catatan,
  Ikon,
  tint,
}: {
  angka: string;
  teks: string;
  catatan?: string;
  Ikon: typeof Clock;
  tint: string;
}) {
  return (
    <div className={`${cardVariants()} flex items-start gap-3`}>
      <span
        aria-hidden
        className={`grid size-10 shrink-0 place-items-center rounded-full ${tint}`}
      >
        <Ikon size={20} weight="bold" />
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-bold leading-tight text-ink">{angka}</p>
        <p className="text-sm text-steel">{teks}</p>
        {catatan && <p className="mt-0.5 text-xs text-steel">{catatan}</p>}
      </div>
    </div>
  );
}

/** Five stage counts as one bar; empty stages take no width, so the bar is never a row of stubs. */
function JalurTahap({ tahap }: { tahap: DasborRekrutmen['berjalan'][number]['tahap'] }) {
  const total = TAHAP.reduce((n, t) => n + tahap[t.kode], 0);
  return (
    <div className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={TAHAP.map((t) => `${t.label} ${tahap[t.kode]}`).join(', ')}
        className="flex h-2 overflow-hidden rounded-full bg-surface"
      >
        {total > 0 &&
          TAHAP.map(
            (t) =>
              tahap[t.kode] > 0 && (
                <span
                  key={t.kode}
                  className={t.warna}
                  style={{ width: `${(tahap[t.kode] / total) * 100}%` }}
                />
              ),
          )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-steel">
        {TAHAP.map((t) => (
          <li key={t.kode} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-2 rounded-full ${t.warna}`} />
            {t.label}
            <strong className="text-ink">{tahap[t.kode]}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DasborRekrutmenHalaman() {
  const data = useQueryAman(['kelola-rekrutmen-dasbor'], () =>
    klien.get<DasborRekrutmen>('/hris/rekrutmen/dasbor'),
  );

  if (data.isPending)
    return (
      <p role="status" className="text-sm text-steel">
        Memuat dashboard…
      </p>
    );
  if (data.isError || !data.data)
    return (
      <p role="alert" className="text-sm text-coral-dark">
        Dashboard belum bisa dimuat. Muat ulang halaman ini.
      </p>
    );

  const { kartu, berjalan, perlu_ditindak: tindak } = data.data;
  return (
    <div className="flex flex-col gap-5">
      <section
        aria-label="Ringkasan rekrutmen"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
      >
        <Kartu
          angka={String(kartu.orang_dibutuhkan)}
          teks="Orang dibutuhkan"
          catatan="Kursi yang belum terisi"
          Ikon={UsersThree}
          tint="bg-lilac-light"
        />
        <Kartu
          angka={String(kartu.kandidat_proses)}
          teks="Kandidat dalam proses"
          catatan="Dari Baru sampai Ditawari"
          Ikon={ArrowRight}
          tint="bg-sky-light"
        />
        <Kartu
          angka={String(kartu.buffer_siap)}
          teks="Buffer siap dipanggil"
          catatan="Kandidat yang layak dihubungi lagi"
          Ikon={Tray}
          tint="bg-sand-light"
        />
        <Kartu
          angka={
            kartu.rata_proses_hr == null
              ? '—'
              : `${String(kartu.rata_proses_hr).replace('.', ',')} hari`
          }
          teks="Rata-rata proses HR"
          catatan={
            kartu.rata_contoh > 0
              ? `${kartu.rata_contoh} permintaan selesai dalam ${kartu.rata_bulan} bulan`
              : `Belum ada permintaan selesai dalam ${kartu.rata_bulan} bulan`
          }
          Ikon={Clock}
          tint="bg-yellow-light"
        />
        <Kartu
          angka={String(kartu.perlu_ditindak)}
          teks="Perlu ditindak"
          catatan={kartu.perlu_ditindak === 0 ? 'Tidak ada yang tertunda' : 'Lihat daftar di bawah'}
          Ikon={kartu.perlu_ditindak === 0 ? CheckCircle : WarningCircle}
          tint={kartu.perlu_ditindak === 0 ? 'bg-teal-light' : 'bg-coral-light'}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="judul-berjalan" className="flex flex-col gap-3">
          <h2 id="judul-berjalan" className="text-lg font-bold text-ink">
            Kebutuhan berjalan
          </h2>
          {berjalan.length === 0 ? (
            <div className={cardVariants()}>
              <CardTitle>Tidak ada kebutuhan yang sedang dicari</CardTitle>
              <p className="mt-2 text-sm text-steel">
                Permintaan yang sudah disetujui dan belum terpenuhi muncul di sini.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {berjalan.map((b) => (
                <li key={b.id} className={`${cardVariants()} flex flex-col gap-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-ink">
                        {b.posisi}
                        <LencanaMendesak mendesak={b.mendesak} />
                        {b.ditunda && <Badge variant="tunggu">Ditunda</Badge>}
                      </h3>
                      <p className="text-sm text-steel">
                        {b.divisi_nama ?? 'Tanpa divisi'}
                        {labelLevel(b.level) ? ` · ${labelLevel(b.level)}` : ''}
                        {b.lowongan_status === 'DRAF' ? ' · Draf lowongan' : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-ink">
                        {b.terisi} dari {b.jumlah} orang
                      </p>
                      {b.target != null && (
                        <p
                          className={`text-xs ${b.lewat && !b.ditunda ? 'font-medium text-coral-dark' : 'text-steel'}`}
                        >
                          Hari ke-{b.proses_hr} dari {b.target}
                        </p>
                      )}
                    </div>
                  </div>
                  <JalurTahap tahap={b.tahap} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="judul-tindak" className="flex flex-col gap-3">
          <h2 id="judul-tindak" className="text-lg font-bold text-ink">
            Perlu ditindak
          </h2>
          {tindak.length === 0 ? (
            <div className={cardVariants()}>
              <p className="flex items-center gap-2 text-sm text-ink">
                <CheckCircle aria-hidden size={18} className="text-moss-dark" />
                Tidak ada yang perlu ditindak sekarang.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {tindak.map((t) => (
                <li
                  key={`${t.jenis}-${t.ref}`}
                  className={`${cardVariants()} flex items-center justify-between gap-3 !py-3`}
                >
                  <p className="min-w-0 text-sm text-ink">{t.teks}</p>
                  <Link
                    to={tujuan(t.jenis, t.ref)}
                    className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-gold-deep hover:bg-surface"
                  >
                    {AKSI[t.jenis]}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
