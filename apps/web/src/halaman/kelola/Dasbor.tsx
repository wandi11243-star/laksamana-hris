import { Link } from 'react-router';
import { type Pengajuan, type PengajuanProfilAktif, type QueueItem, type TodayResponse } from '@laksamana/api';
import { ArrowRight } from '@phosphor-icons/react';
import { Card } from '@/komponen/ui/card';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { HUB_KELOLA, type Hub } from '../../komponen/hubKelola';
import { StatusAsync } from '../../komponen/StatusAsync';

// Kelola landing: pending counts plus one hub card per job group. Each card
// title links to the hub's main entry and lists every sub-page, so one tap
// from here reaches any of the 22 Kelola screens without the sidebar.
function KartuHub({ hub, bolehPeran }: { hub: Hub; bolehPeran: boolean }) {
  const item = hub.item.filter((i) => !i.perluPeran || bolehPeran);
  if (item.length === 0) return null;
  const utama = item[0]!;
  const Ikon = hub.Ikon;
  return (
    <Card>
      <Link to={utama.ke} aria-label={`Buka ${hub.judul}`} className="flex items-center gap-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-steel">
          <Ikon size={20} weight="duotone" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{hub.judul}</span>
          <span className="block truncate text-xs text-steel">{hub.deskripsi}</span>
        </span>
        <ArrowRight size={18} weight="bold" className="shrink-0 text-steel" aria-hidden />
      </Link>
      <ul className="mt-2 divide-y divide-hairline-soft border-t border-hairline-soft">
        {item.map((m) => (
          <li key={m.ke}>
            <Link
              to={m.ke}
              className="baris-tekan flex min-h-11 items-center justify-between gap-2 py-2 text-sm font-medium text-ink"
            >
              <span className="flex min-w-0 items-center gap-2">
                <m.Ikon size={18} weight="duotone" aria-hidden className="shrink-0 text-steel" />
                <span className="truncate">{m.label}</span>
              </span>
              <ArrowRight size={16} weight="bold" className="shrink-0 text-steel" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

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
  // Same fail-closed scope rule as the sidebar: master-data links stay
  // hidden while the scope is unknown or crew-only. Reuses the cached key.
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehPeran = today.data?.lingkup !== undefined && today.data.lingkup !== 'sendiri';
  const perubahan = useQueryAman(['kelola-perubahan-jumlah'], () =>
    klien.get<PengajuanProfilAktif[]>('/hris/kelola/perubahan-profil?status=MENUNGGU'),
  );

  const nAntrean = antrean.data?.length;
  const nPengajuan = pengajuan.data?.length;
  const nPerubahan = perubahan.data?.length;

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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
          {perubahan.isError ? null : (
            <KartuPrioritas
              ke="/kelola/perubahan-profil"
              judul="Perubahan profil"
              deskripsi="Kontak kru yang menunggu persetujuan"
              jumlah={nPerubahan ?? 0}
              memuat={perubahan.isPending}
              warna="kuning"
            />
          )}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        {HUB_KELOLA.map((hub) => (
          <KartuHub key={hub.id} hub={hub} bolehPeran={bolehPeran} />
        ))}
      </div>
    </div>
  );
}
