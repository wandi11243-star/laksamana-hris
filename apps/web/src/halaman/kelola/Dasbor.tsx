import { Link } from 'react-router';
import { type Pengajuan, type QueueItem } from '@laksamana/api';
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

export function DasborKelola() {
  const antrean = useQueryAman(['kelola-antrean'], () => klien.get<QueueItem[]>('/hris/queue'));
  const pengajuan = useQueryAman(['kelola-pengajuan'], () =>
    klien.get<Pengajuan[]>('/hris/requests?status=MENUNGGU'),
  );

  const nAntrean = antrean.data?.length;
  const nPengajuan = pengajuan.data?.length;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Kelola</h1>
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
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded border border-garis bg-white p-3">
            <p className="text-xs text-bisik">Antrean menunggu</p>
            <p className="text-xl font-bold">{antrean.isPending ? '…' : nAntrean}</p>
          </div>
          <div className="rounded border border-garis bg-white p-3">
            <p className="text-xs text-bisik">Pengajuan menunggu</p>
            <p className="text-xl font-bold">{pengajuan.isPending ? '…' : nPengajuan}</p>
          </div>
        </div>
      )}
      <nav aria-label="Menu Kelola" className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {MENU.map((m) => (
          <Link key={m.ke} to={m.ke} className="grid min-h-11 place-items-center rounded border border-garis bg-white px-3 text-sm font-medium text-emas md:place-items-stretch md:p-4 md:text-left">
            {m.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
