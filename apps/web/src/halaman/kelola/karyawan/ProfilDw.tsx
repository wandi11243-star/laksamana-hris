import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, PencilSimple } from '@phosphor-icons/react';
import { pesanError, type DwPekerja } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, CardTitle } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { ApiError, klien } from '../../../lib/api';
import { KUNCI_DW, badanDw, daftarCsv, hrdDw, isianDariPekerja, labelDivisiDw, useDw } from '../../../lib/dw';
import { inisial, tintDivisi } from '../organisasi/warna';
import { FormDw } from './FormDw';
import { SeksiWajah } from '../../../komponen/SeksiWajah';
import { useToday } from '../../../lib/today';
import { KartuAkunDw } from './KartuAkunDw';
import { RiwayatAbsenManual } from './RiwayatAbsenManual';

// DW profile: the DW module's own data, nothing from HRIS (no salary,
// contract or leave). Bank/rekening and every write are HRD only; a
// division head sees the person but never the money.

const JENIS_BAYAR: Record<string, string> = { BANK: 'Transfer Bank', GOPAY: 'GoPay', DANA: 'DANA' };

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
      <dt className="text-sm text-steel sm:w-40 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 text-sm text-ink">{children}</dd>
    </div>
  );
}

const kosong = <span className="text-steel">Belum diisi</span>;

function tglPendek(tgl: string): string {
  const t = Date.parse(`${tgl}T00:00:00+07:00`);
  if (!Number.isFinite(t)) return tgl;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(t);
}

export function ProfilDw() {
  const { dwId = '' } = useParams();
  const navigasi = useNavigate();
  const qc = useQueryClient();
  const dw = useDw();
  const bolehWajah = useToday().data?.lingkup === 'semua';
  const [ubah, setUbah] = useState(false);
  const [yakinHapus, setYakinHapus] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');

  const peran = dw.data?.peran;
  const p: DwPekerja | undefined = dw.data?.pekerja.find((x) => x.id === dwId);
  const hrd = hrdDw(peran);

  const segarkan = () => qc.invalidateQueries({ queryKey: KUNCI_DW });
  const galat = (e: unknown, cadangan: string) => setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : cadangan);

  const gantiStatus = async () => {
    if (!p) return;
    setSibuk(true);
    setSalah('');
    try {
      // PUT replaces the whole worker, so the stored row travels with the new status.
      const badan = badanDw({ ...isianDariPekerja(p), status: p.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF' }, p.bank ?? '');
      await klien.put(`/dw/workers/${encodeURIComponent(p.id)}`, badan);
      await segarkan();
    } catch (e) {
      galat(e, 'Gagal mengubah status DW.');
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async () => {
    if (!p) return;
    if (!yakinHapus) {
      setYakinHapus(true);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/dw/workers/${encodeURIComponent(p.id)}`);
      await segarkan();
      navigasi('/kelola/karyawan');
    } catch (e) {
      setYakinHapus(false);
      galat(e, 'Gagal menghapus DW.');
    } finally {
      setSibuk(false);
    }
  };

  const kembali = (
    <Link to="/kelola/karyawan" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-ink hover:underline">
      <ArrowLeft aria-hidden="true" />Kembali ke karyawan
    </Link>
  );

  if (dw.isPending || dw.isError) {
    return (
      <div className="flex flex-col gap-4">
        {kembali}
        <StatusAsync
          status={dw.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={pesanError((dw.error as { code?: string } | null)?.code ?? '', 'Data DW belum dapat dimuat.')}
          cobaLagi={() => void dw.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }
  if (dw.data === null || !p) {
    return (
      <div className="flex flex-col gap-4">
        {kembali}
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {dw.data === null ? 'Akun ini tidak punya akses ke data DW.' : 'DW tidak ditemukan. Mungkin sudah dihapus.'}
          </p>
        </Card>
      </div>
    );
  }

  const divisi = daftarCsv(p.divisi);
  const posisi = daftarCsv(p.posisi);
  const aktif = p.status === 'AKTIF';

  return (
    <div className="flex flex-col gap-4">
      {kembali}
      <header className="flex flex-wrap items-center gap-4">
        <div aria-hidden="true" className={cn('flex size-16 items-center justify-center rounded-full text-xl font-semibold text-ink', tintDivisi(divisi[0] ?? null))}>
          {inisial(p.nama)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="judul-halaman text-ink">{p.nama}</h1>
            <Badge variant="info">DW</Badge>
            <Badge variant={aktif ? 'sukses' : 'netral'}>{aktif ? 'Aktif' : 'Nonaktif'}</Badge>
          </div>
          <p className="text-sm text-steel">Pekerja Harian · {posisi.join(', ') || 'Posisi belum diisi'}</p>
        </div>
        {hrd && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setUbah(true)} disabled={sibuk}>
              <PencilSimple aria-hidden="true" />Ubah data
            </Button>
            <Button variant="outline" onClick={() => void gantiStatus()} disabled={sibuk}>
              {aktif ? 'Nonaktifkan' : 'Aktifkan kembali'}
            </Button>
          </div>
        )}
      </header>

      {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      <Card>
        <CardTitle>Data DW</CardTitle>
        <dl className="mt-4 flex flex-col gap-3">
          <Baris label="Divisi">
            {divisi.length === 0 ? kosong : (
              <span className="flex flex-wrap gap-2">
                {divisi.map((d, i) => (
                  <span key={d} className={cn('rounded-md px-2.5 py-1 text-xs font-medium text-ink', tintDivisi(d))}>
                    {labelDivisiDw(d)}{i === 0 && divisi.length > 1 ? ' · utama' : ''}
                  </span>
                ))}
              </span>
            )}
          </Baris>
          <Baris label="Posisi">{posisi.join(', ') || kosong}</Baris>
          {peran?.lihat === 1 && <Baris label="No. HP">{p.hp || kosong}</Baris>}
          <Baris label="Gender">{p.gender || kosong}</Baris>
          <Baris label="Area tinggal">{p.area || kosong}</Baris>
          <Baris label="Skill">{p.skill || kosong}</Baris>
          <Baris label="Kerja bulan ini">{p.kerjaBulanIni} shift</Baris>
          <Baris label="Terakhir kerja">{p.terakhirKerja ? tglPendek(p.terakhirKerja) : <span className="text-steel">Belum pernah</span>}</Baris>
          {peran?.lihat === 1 && <Baris label="Catatan HR">{p.catatan || kosong}</Baris>}
        </dl>
      </Card>

      {hrd && <KartuAkunDw p={p} />}
      {hrd && <RiwayatAbsenManual dwId={p.id} />}
      {hrd && bolehWajah && <SeksiWajah userId={`dw:${p.id}`} nama={p.nama} />}

      {hrd && (
        <Card>
          <CardTitle>Pembayaran</CardTitle>
          <dl className="mt-4 flex flex-col gap-3">
            <Baris label="Bayar lewat">{JENIS_BAYAR[p.bayarJenis ?? 'BANK'] ?? p.bayarJenis}</Baris>
            {(p.bayarJenis ?? 'BANK') === 'BANK' && <Baris label="Nama bank">{p.bayarBank || kosong}</Baris>}
            <Baris label="Nomor">{p.bayarNomor || kosong}</Baris>
            {p.bayarNama && <Baris label="Atas nama">{p.bayarNama}</Baris>}
            {p.bank && !p.bayarNomor && <Baris label="Catatan rekening lama">{p.bank}</Baris>}
          </dl>
        </Card>
      )}

      {hrd && (
        <div className="flex flex-col items-start gap-2">
          <Button variant="bahaya" disabled={sibuk} onClick={() => void hapus()}>
            {yakinHapus ? 'Yakin hapus?' : 'Hapus DW'}
          </Button>
          <p className="text-sm text-steel">
            {yakinHapus
              ? 'DW dihapus permanen. Shift yang sudah dijadwalkan tetap ada tanpa nama. Untuk berhenti memakainya, pilih Nonaktifkan.'
              : 'Untuk berhenti memakai DW tanpa menghilangkan riwayatnya, pilih Nonaktifkan.'}
          </p>
        </div>
      )}

      <FormDw
        terbuka={ubah}
        tutup={() => setUbah(false)}
        awal={p}
        setting={dw.data.setting}
        selesai={() => {
          setUbah(false);
          void segarkan();
        }}
      />
    </div>
  );
}
