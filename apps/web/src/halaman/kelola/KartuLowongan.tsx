import { PencilSimpleLine } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { labelAsalKarir, type Lowongan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { MenuAksi, type AksiMenu } from './dw/MenuAksi';
import { TautanLowongan } from './karir/TautanLowongan';
import { daftarBelumDiisi } from './kelengkapan-lowongan';
import { IkonStatusRekrutmen, labelStatusRekrutmen, TINT_STATUS_REKRUTMEN } from './rekrutmen-status';

/** Still being processed in the Pipeline. */
export const lamaranAktif = (l: Lowongan) =>
  (l.hitung?.BARU ?? 0) + (l.hitung?.DISARING ?? 0) + (l.hitung?.INTERVIEW ?? 0) + (l.hitung?.DITAWARI ?? 0);

const asalPelamar = (asal: string, n: number) =>
  `${n} orang lewat ${asal === 'langsung' ? 'link biasa' : labelAsalKarir(asal)}`;

function Angka({ nilai, label, ke }: { nilai: string; label: string; ke?: string }) {
  const isi = (
    <>
      <span className="text-xl font-bold tabular-nums text-ink">{nilai}</span>{' '}
      <span className={cn('text-xs', ke ? 'font-semibold text-gold-deep' : 'text-steel')}>{label}</span>
    </>
  );
  const kelas = 'flex min-w-0 flex-col rounded-xl bg-surface p-3';
  return ke ? <Link to={ke} className={cn(kelas, 'hover:bg-gold-soft')}>{isi}</Link> : <div className={kelas}>{isi}</div>;
}

/** The actions of one vacancy, the same on the card and in the table. */
export function menuLowongan(l: Lowongan, { sibuk, ubah, duplikat, tutup, bagikan }: {
  sibuk: boolean;
  ubah: () => void;
  duplikat: () => void;
  tutup: () => void;
  /** Only where the link is not on screen already. */
  bagikan?: () => void;
}): AksiMenu[] {
  const buka = l.status === 'BUKA';
  const url = l.url_publik;
  return [
    ...(buka && url && bagikan ? [{ id: 'bagikan', label: 'Bagikan link', aksi: bagikan }] : []),
    ...(buka && url ? [{ id: 'website', label: 'Lihat di website', aksi: () => void window.open(url, '_blank', 'noopener') }] : []),
    ...(buka ? [{ id: 'ubah', label: 'Ubah lowongan', aksi: ubah }] : []),
    { id: 'duplikat', label: 'Duplikat jadi draf baru', aksi: () => { if (!sibuk) duplikat(); } },
    ...(buka ? [{ id: 'tutup', label: 'Tutup lowongan', bahaya: true, aksi: tutup }] : []),
  ];
}

/** One vacancy: how far it is, the link to share, and the rest behind one menu. */
export function KartuLowongan({ lowongan: l, disorot, sibuk, lengkapi, ubah, duplikat, tutup }: {
  lowongan: Lowongan;
  disorot: boolean;
  sibuk: boolean;
  lengkapi: () => void;
  ubah: () => void;
  duplikat: () => void;
  tutup: () => void;
}) {
  const buka = l.status === 'BUKA';
  const id = encodeURIComponent(l.id);
  const asal = Object.entries(l.asal_hitung ?? {}).filter(([, n]) => n > 0);
  const menu = menuLowongan(l, { sibuk, ubah, duplikat, tutup });
  const belum = daftarBelumDiisi(l);

  return (
    <li id={`lowongan-${l.id}`} className={cn(cardVariants(), 'flex min-w-0 flex-col gap-4', disorot && 'ring-2 ring-gold')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 wrap-anywhere">
          <h2 className="text-lg font-bold text-ink lg:text-xl">
            <Link className="hover:underline" to={`/kelola/rekrutmen/kebutuhan?buka=${encodeURIComponent(l.permintaan_id)}`}>
              {l.posisi}
            </Link>
          </h2>
          <p className="text-sm text-steel">
            {l.divisi_nama || l.divisi || 'Divisi belum diisi'} · {l.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan'}
          </p>
        </div>
        <Badge variant="netral" className={TINT_STATUS_REKRUTMEN[l.status] ?? 'bg-steel-light text-ink'}>
          <IkonStatusRekrutmen status={l.status} />
          {labelStatusRekrutmen(l.status)}
        </Badge>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Angka nilai={String(l.menunggu ?? 0)} label="Calon menunggu" ke={`/kelola/rekrutmen/arsip?lowongan=${id}`} />
        <Angka nilai={String(lamaranAktif(l))} label="Di Pipeline" ke={`/kelola/rekrutmen/lamaran?lowongan=${id}`} />
        <Angka nilai={`${l.diterima ?? 0}/${l.jumlah ?? 0}`} label="Diterima" />
      </div>

      {(asal.length > 0 || buka) && (
        <div className="text-sm text-steel">
          {asal.length > 0 && <p>Yang melamar: {asal.map(([a, n]) => asalPelamar(a, n)).join(', ')}.</p>}
          {buka && <p>{l.tampil === 'LINK' ? 'Tidak tampil di website karir. Hanya bisa dibuka lewat link.' : 'Tampil di website karir.'}</p>}
        </div>
      )}
      {l.kumpulan && <p className="text-sm text-steel">Tempat menyimpan CV, bukan posisi. Isinya dinilai untuk semua lowongan yang dicari.</p>}
      {belum.length > 0 && <p className="text-sm text-yellow-dark">Belum diisi: {belum.join(', ')}.</p>}
      {l.status === 'TUTUP' && <p className="text-sm text-steel">Lowongan ini tidak menerima pelamar baru.</p>}

      <div className="mt-auto flex flex-col gap-3">
        {buka && <TautanLowongan lowongan={l} />}
        <div className="flex flex-wrap items-center gap-2">
          {l.status === 'DRAF' && (
            <Button onClick={lengkapi}>
              <PencilSimpleLine aria-hidden size={17} />
              Lengkapi draf
            </Button>
          )}
          <MenuAksi label={`Lainnya untuk ${l.posisi}`} teks="Lainnya" item={menu} />
        </div>
      </div>
    </li>
  );
}
