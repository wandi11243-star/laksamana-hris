import { useState } from 'react';
import { pesanError, type Pengajuan, type UbahShiftDetail, type KoreksiAbsenDetail } from '@laksamana/api';
import {
  ArrowsLeftRight,
  CaretRight,
  ChatText,
  Clock,
  FileText,
  TreePalm,
  Users,
} from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien } from '../../lib/api';
import { teksMewakili } from '../../lib/delegasi';
import { useQueryAman } from '../../lib/query-aman';
import { LencanaStatus } from '../../komponen/LencanaStatus';
import { StatusAsync } from '../../komponen/StatusAsync';
import { KonfirmasiBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { kodeSnapshot, segarkanRiwayat, waktuKeTanggal } from './bersama';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';

type BarisRiwayat =
  | { macam: 'izin'; p: Pengajuan }
  | { macam: 'ubah'; p: UbahShiftDetail }
  | { macam: 'koreksi'; p: KoreksiAbsenDetail };

const menunggu = (status: string) => ['MENUNGGU', 'MENUNGGU_HRD', 'APPLYING'].includes(status);
const selesai = (status: string) => ['DISETUJUI', 'DITOLAK', 'DIBATALKAN'].includes(status);

function IkonJenis({ baris }: { baris: BarisRiwayat }) {
  const Ikon = baris.macam === 'izin'
    ? baris.p.jenis === 'CUTI' ? TreePalm : baris.p.jenis === 'PH' ? Users : FileText
    : baris.macam === 'ubah' ? ArrowsLeftRight : Clock;
  const warna = baris.macam === 'izin'
    ? baris.p.jenis === 'CUTI' ? 'bg-mint-light text-success-accent' : baris.p.jenis === 'PH' ? 'bg-lilac-light text-blue-pressed' : 'bg-sky-light text-blue-pressed'
    : baris.macam === 'ubah' ? 'bg-coral-light text-coral-dark' : 'bg-teal-light text-moss-dark';
  return <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${warna}`}><Ikon size={28} weight="duotone" aria-hidden /></span>;
}

function judul(baris: BarisRiwayat) {
  if (baris.macam === 'izin') return baris.p.jenis === 'IZIN' ? 'Izin' : baris.p.jenis === 'CUTI' ? 'Cuti' : 'PH';
  return baris.macam === 'ubah' ? 'Ubah shift' : 'Koreksi absen';
}

function tanggal(baris: BarisRiwayat) {
  const format = (tanggalISO: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
    .format(new Date(`${tanggalISO}T00:00:00`));
  if (baris.macam === 'izin') return baris.p.tgl_mulai === baris.p.tgl_selesai
    ? format(baris.p.tgl_mulai) : `${format(baris.p.tgl_mulai)} – ${format(baris.p.tgl_selesai)}`;
  return format(baris.p.tanggal_kerja);
}

function tanggalUrut(baris: BarisRiwayat) {
  return baris.macam === 'izin' ? baris.p.tgl_mulai : baris.p.tanggal_kerja;
}

function durasi(baris: BarisRiwayat) {
  return baris.macam === 'izin' ? baris.p.hari_saldo ?? baris.p.hari : 1;
}

function pemutus(baris: BarisRiwayat) {
  if (baris.macam === 'izin') {
    const nama = baris.p.hrd_oleh || baris.p.head_oleh;
    const wakil = teksMewakili(baris.p);
    if (wakil) return { nama: nama === baris.p.head_oleh ? '' : nama, waktu: '', wakil };
    return nama ? { nama, waktu: '', wakil: null } : null;
  }
  return baris.p.diputus_oleh
    ? { nama: baris.p.diputus_oleh, waktu: waktuKeTanggal(baris.p.diputus_at), wakil: null }
    : null;
}

function catatan(baris: BarisRiwayat) {
  if (baris.macam === 'izin') return baris.p.head_nota || baris.p.hrd_nota;
  return baris.p.catatan;
}

export function DaftarPengajuan({ awalSemua = false }: { awalSemua?: boolean }) {
  const daftar = useQueryAman(['pengajuan'], () => klien.get<Pengajuan[]>('/hris/requests'));
  const ubah = useQueryAman(['ubah-shift'], () => klien.get<UbahShiftDetail[]>('/hris/tim/ubah-shift?per_page=20'));
  const koreksi = useQueryAman(['koreksi-absen'], () => klien.get<KoreksiAbsenDetail[]>('/hris/tim/koreksi-absen?per_page=20'));
  const [statusFilter, setStatusFilter] = useState('');
  const [jenisFilter, setJenisFilter] = useState('');
  const [salahBatal, setSalahBatal] = useState('');
  const [tanyaBatal, setTanyaBatal] = useState<BarisRiwayat | null>(null);
  const [sibukBatal, setSibukBatal] = useState(false);
  const [tampilkanSemua, setTampilkanSemua] = useState(awalSemua);

  const baris: BarisRiwayat[] = [
    ...(daftar.data ?? []).map((p): BarisRiwayat => ({ macam: 'izin', p })),
    ...(ubah.data ?? []).map((p): BarisRiwayat => ({ macam: 'ubah', p })),
    ...(koreksi.data ?? []).map((p): BarisRiwayat => ({ macam: 'koreksi', p })),
  ].sort((a, b) => tanggalUrut(b).localeCompare(tanggalUrut(a)));
  const saring = baris.filter((b) => {
    const jenis = b.macam === 'izin' ? b.p.jenis : b.macam === 'ubah' ? 'UBAH_SHIFT' : 'KOREKSI_ABSEN';
    const statusCocok = statusFilter === '' || (statusFilter === 'MENUNGGU'
      ? menunggu(b.p.status) : selesai(b.p.status));
    return statusCocok && (jenisFilter === '' || jenis === jenisFilter);
  });
  const ditampilkan = tampilkanSemua ? saring : saring.slice(0, 3);

  const jalankanBatal = async () => {
    const target = tanyaBatal;
    if (!target || sibukBatal) return;
    setSibukBatal(true);
    setSalahBatal('');
    try {
      // Forward-compatible version token (plan 003): the backend ignores unknown
      // query keys today, so cancel behaves as before until the server
      // compares it (backend follow-up B1).
      if (target.macam === 'izin') await klien.del(`/hris/requests/${target.p.id}?berubah=${target.p.berubah}`);
      else if (target.macam === 'ubah') await klien.post(`/hris/tim/ubah-shift/${target.p.id}/batal`, { berubah: target.p.berubah });
      else await klien.post(`/hris/tim/koreksi-absen/${target.p.id}/batal`, { berubah: target.p.berubah });
      setTanyaBatal(null);
      segarkanRiwayat();
    } catch (e) {
      setTanyaBatal(null);
      setSalahBatal(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    } finally {
      setSibukBatal(false);
    }
  };

  const memuat = daftar.isPending || daftar.isError || ubah.isPending || ubah.isError
    || koreksi.isPending || koreksi.isError;
  return (
    <section aria-label="Riwayat pengajuan" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-ink text-lg font-bold lg:text-xl">{tampilkanSemua ? 'Pengajuan saya' : 'Pengajuan terakhir'}</h2>
        <Button variant="link" onClick={() => setTampilkanSemua((v) => !v)}>
          {tampilkanSemua ? 'Tampilkan terbaru' : 'Lihat semua'}
        </Button>
      </div>
      {tampilkanSemua && <>
      <div className={kelasRel} role="group" aria-label="Filter status">
        {[
          { label: 'Semua', value: '' },
          { label: 'Menunggu', value: 'MENUNGGU' },
          { label: 'Selesai', value: 'SELESAI' },
        ].map((opsi) => <button key={opsi.value || 'semua'} type="button" className={kelasSegmen(statusFilter === opsi.value)}
          aria-pressed={statusFilter === opsi.value} onClick={() => setStatusFilter(opsi.value)}>{opsi.label}</button>)}
      </div>
      <Label>Jenis<NativeSelect value={jenisFilter} onChange={(e) => setJenisFilter(e.target.value)}>
        <option value="">Semua jenis</option><option value="CUTI">Cuti</option><option value="PH">Libur pengganti</option>
        <option value="IZIN">Izin</option><option value="UBAH_SHIFT">Ubah shift</option><option value="KOREKSI_ABSEN">Koreksi absen</option>
      </NativeSelect></Label>
      </>}
      {memuat ? <StatusAsync status={daftar.isPending || ubah.isPending || koreksi.isPending ? 'memuat' : 'gagal'} kosong={false}
        salah="Gagal memuat riwayat." cobaLagi={() => { void daftar.refetch(); void ubah.refetch(); void koreksi.refetch(); }}
        offline={!navigator.onLine}>{() => null}</StatusAsync> : saring.length === 0 ? <Card asChild>
        <p role="status" className="text-sm text-steel">Belum ada pengajuan.</p>
      </Card> : <>
        {salahBatal && <p role="alert" className="text-sm font-medium text-coral-dark">{salahBatal}</p>}
        <ul className="flex flex-col gap-2">
          {ditampilkan.map((b) => {
            const putusan = pemutus(b);
            const nota = catatan(b);
            const bisaBatal = b.p.status === 'MENUNGGU'
              || (b.macam === 'izin' && b.p.status === 'MENUNGGU_HRD');
            return <li key={`${b.macam}-${b.p.id}`}>
              <article className="rounded-panel border border-hairline-soft bg-canvas shadow-panel p-4">
                <div className="flex items-start gap-3">
                  <IkonJenis baris={b} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-ink">{judul(b)}</h3>
                        <p className="mt-1 text-sm text-slate">{tanggal(b)}</p>
                        <p className="mt-1 text-sm text-slate">{durasi(b)} hari · {b.p.alasan}</p>
                        {b.macam === 'ubah' && <p className="mt-1 text-sm text-slate">{kodeSnapshot(b.p.shift_lama)} → {kodeSnapshot(b.p.shift_baru)}</p>}
                        {b.macam === 'koreksi' && <p className="mt-1 text-sm text-slate">
                          {b.p.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {b.p.jam}
                          {b.p.blok != null && b.p.blok > 1 ? ` · Blok ${b.p.blok}` : ''}
                        </p>}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <LencanaStatus status={b.p.status} />
                        {bisaBatal && <Button variant="outline" size="sm" onClick={() => setTanyaBatal(b)}>Batalkan</Button>}
                        {putusan?.wakil && <p className="text-right text-xs text-steel">{putusan.wakil}</p>}
                        {putusan && putusan.nama !== '' && <p className="text-right text-xs text-steel">Diputus {putusan.nama}{putusan.waktu && <><br />{putusan.waktu}</>}</p>}
                      </div>
                      <CaretRight size={20} className="mt-1 shrink-0 text-steel" aria-hidden />
                    </div>
                  </div>
                </div>
                {b.p.status === 'DITOLAK' && nota && <div className="mt-3 flex gap-3 border-t border-hairline-soft pt-3 text-sm">
                  <ChatText size={20} className="shrink-0 text-steel" aria-hidden />
                  <div><p className="text-xs text-steel">Catatan</p><p className="mt-1 text-ink">{nota}</p></div>
                </div>}
              </article>
            </li>;
          })}
        </ul>
        <LembarBawah
          pusat
          ukuran="ringkas"
          terbuka={tanyaBatal !== null}
          tutup={() => { if (!sibukBatal) setTanyaBatal(null); }}
          judul="Batalkan pengajuan?"
          sibuk={sibukBatal}
        >
          <KonfirmasiBuang
            judul="Batalkan pengajuan ini?"
            deskripsi="Pengajuan yang dibatalkan tidak bisa dikembalikan. Lanjut memeriksa mempertahankan pengajuan."
            teksLanjut="Kembali"
            teksBuang={sibukBatal ? 'Membatalkan…' : 'Batalkan'}
            lanjut={() => setTanyaBatal(null)}
            buang={() => void jalankanBatal()}
          />
        </LembarBawah>
      </>}
    </section>
  );
}
