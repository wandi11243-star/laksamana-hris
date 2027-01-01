import { Link } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { MenuAksi } from './dw/MenuAksi';
import { TautanLowongan } from './karir/TautanLowongan';
import { LencanaMendesak } from './level-rekrutmen';
import {
  aksiUtama, asalPelamar, JamProses, keteranganPengajuan, lamaranAktif, menuPengajuan, perluDilakukan, posisiPengajuan, StatusPengajuan, terisiPengajuan,
  type AksiPengajuan, type Pengajuan,
} from './pengajuan';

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

/** One position: where it stands, what is left to do, and its applicants once there is a vacancy. */
export function KartuPengajuan({ p, disorot, aksi }: { p: Pengajuan; disorot: boolean; aksi: AksiPengajuan }) {
  const { m, l } = p;
  const buka = l?.status === 'BUKA';
  const id = l && encodeURIComponent(l.id);
  const posisi = posisiPengajuan(p);
  const asal = Object.entries(l?.asal_hitung ?? {}).filter(([, n]) => n > 0);
  const perlu = perluDilakukan(p);
  const utama = aksiUtama(p, aksi);

  return (
    <li id={l && `lowongan-${l.id}`} className={cn(cardVariants(), 'flex min-w-0 flex-col gap-4', disorot && 'ring-2 ring-gold')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 wrap-anywhere">
          <h2 className="text-lg font-bold text-ink lg:text-xl">
            {m
              ? <button type="button" className="cursor-pointer text-left hover:underline" onClick={() => aksi.detail(m)}>{posisi}</button>
              : posisi}
          </h2>
          <p className="text-sm text-steel">{keteranganPengajuan(p)}</p>
          <JamProses p={p} />
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusPengajuan p={p} />
          <LencanaMendesak mendesak={m?.mendesak} />
        </div>
      </div>

      {l ? (
        <div className="grid grid-cols-3 gap-2">
          <Angka nilai={String(l.menunggu ?? 0)} label="Calon menunggu" ke={`/kelola/rekrutmen/arsip?lowongan=${id}`} />
          <Angka nilai={String(lamaranAktif(l))} label="Di Pipeline" ke={`/kelola/rekrutmen/lamaran?lowongan=${id}`} />
          <Angka nilai={l.kumpulan ? '–' : terisiPengajuan(p)} label="Diterima" />
        </div>
      ) : (
        <p className="text-sm text-ink">Butuh {m?.jumlah_final ?? m?.jumlah} orang</p>
      )}

      {(asal.length > 0 || buka) && (
        <div className="text-sm text-steel">
          {asal.length > 0 && <p>Yang melamar: {asal.map(([a, n]) => asalPelamar(a, n)).join(', ')}.</p>}
          {buka && <p>{l.tampil === 'LINK' ? 'Tidak tampil di website karir. Hanya bisa dibuka lewat link.' : 'Tampil di website karir.'}</p>}
        </div>
      )}
      {l?.kumpulan && <p className="text-sm text-steel">Tempat menyimpan CV, bukan posisi. Isinya dinilai untuk semua lowongan yang dicari.</p>}
      {perlu.teks !== 'Tidak ada' && <p className={cn('text-sm wrap-anywhere', perlu.penting ? 'text-yellow-dark' : 'text-steel')}>{perlu.teks}</p>}

      <div className="mt-auto flex flex-col gap-3">
        {buka && <TautanLowongan lowongan={l} />}
        <div className="flex flex-wrap items-center gap-2">
          {utama && <Button variant={utama.utama ? 'default' : 'outline'} aria-label={`${utama.label} ${posisi}`} onClick={utama.jalan}>{utama.label}</Button>}
          <MenuAksi label={`Lainnya untuk ${posisi}`} teks="Lainnya" item={menuPengajuan(p, aksi, true)} />
        </div>
      </div>
    </li>
  );
}
