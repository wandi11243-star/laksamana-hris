import { Link } from 'react-router';
import { type Pengajuan, type QueueItem } from '@laksamana/api';
import { ArrowRight } from '@phosphor-icons/react';
import { Card } from '@/komponen/ui/card';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

// Kelola landing: pending counts plus entries to each section.
const MENU = [
  { ke: '/kelola/antrean', label: 'Antrean absen' },
  { ke: '/kelola/pengajuan', label: 'Persetujuan pengajuan' },
  { ke: '/kelola/tiket', label: 'Tiket' },
  { ke: '/kelola/pengaturan', label: 'Pengaturan' },
  { ke: '/kelola/wajah', label: 'Wajah terdaftar' },
  { ke: '/kelola/lokasi', label: 'Lokasi absen' },
];

// Tugas pertama hari ini: angka besar = berapa keputusan yang nunggu kamu.
function KartuPrioritas({
  ke,
  judul,
  deskripsi,
  jumlah,
  memuat,
  warna,
}: {
  ke: string;
  judul: string;
  deskripsi: string;
  jumlah: number | undefined;
  memuat: boolean;
  warna: 'kuning' | 'coral';
}) {
  return (
    <Card asChild variant={warna}>
      <Link to={ke} className="flex flex-col justify-between gap-4">
        <div>
          <p className="text-sm font-semibold">{judul}</p>
          <p className="mt-0.5 text-xs opacity-70">{deskripsi}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-4xl font-semibold tracking-tight">{memuat ? '…' : jumlah}</span>
          <ArrowRight size={20} weight="bold" aria-hidden />
        </div>
      </Link>
    </Card>
  );
}

export function DasborKelola() {
  const antrean = useQueryAman(['kelola-antrean'], () => klien.get<QueueItem[]>('/hris/queue'));
  const pengajuan = useQueryAman(['kelola-pengajuan'], () =>
    klien.get<Pengajuan[]>('/hris/requests?status=MENUNGGU'),
  );

  const nAntrean = antrean.data?.length;
  const nPengajuan = pengajuan.data?.length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Kelola</h1>
        <p className="mt-1 text-sm text-steel">Pusat kendali operasional tim kamu hari ini.</p>
      </div>

      {antrean.isError || pengajuan.isError ? (
        <StatusAsync
          status="gagal"
          kosong={false}
          salah="Gagal memuat ringkasan. Server tetap menentukan hak akses tiap halaman."
          cobaLagi={() => {
            void antrean.refetch();
            void pengajuan.refetch();
          }}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <KartuPrioritas
            ke="/kelola/antrean"
            judul="Antrean absen"
            deskripsi="Absen manual menunggu keputusan kamu"
            jumlah={nAntrean ?? 0}
            memuat={antrean.isPending}
            warna="kuning"
          />
          <KartuPrioritas
            ke="/kelola/pengajuan"
            judul="Pengajuan"
            deskripsi="Cuti & izin yang menunggu persetujuan"
            jumlah={nPengajuan ?? 0}
            memuat={pengajuan.isPending}
            warna="coral"
          />
        </div>
      )}

      <section aria-labelledby="judul-menu-lain">
        <h2 id="judul-menu-lain" className="mb-2 text-sm font-semibold text-steel">
          Menu lainnya
        </h2>
        <nav aria-label="Menu Kelola" className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {MENU.map((m) => (
            <Link
              key={m.ke}
              to={m.ke}
              className="baris-tekan flex min-h-11 items-center justify-between gap-2 rounded-2xl border border-hairline-soft bg-canvas px-4 py-3 text-sm font-medium text-ink"
            >
              {m.label}
              <ArrowRight size={16} weight="bold" className="text-steel" aria-hidden />
            </Link>
          ))}
        </nav>
      </section>
    </div>
  );
}
