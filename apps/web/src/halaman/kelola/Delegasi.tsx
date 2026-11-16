import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  pesanError,
  type Delegasi as DelegasiItem,
  type DelegasiBody,
  type DelegasiDivisi,
  type DelegasiKepala,
  type StatusDelegasi,
} from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { PilihPengguna } from '../../komponen/PilihPengguna';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { ApiError, klien } from '../../lib/api';
import { LABEL_STATUS_DELEGASI, teksSisaDelegasi } from '../../lib/delegasi';
import { useQueryAman } from '../../lib/query-aman';
import { hariIniWib, labelTanggalPanjang, selisihHariWib } from '../../lib/tanggal-wib';

// F12 approval delegation (HR only; the route sits behind PenjagaPayroll).
// HR names a wakil for one Kepala Divisi over a date window; the wakil then
// decides the Kepala step of that Divisi's queue and nothing else.

type FilterStatus = 'aktif' | 'mendatang' | 'selesai';

const FILTER: { kunci: FilterStatus; label: string }[] = [
  { kunci: 'aktif', label: 'Aktif' },
  { kunci: 'mendatang', label: 'Mendatang' },
  { kunci: 'selesai', label: 'Selesai' },
];

const NADA_STATUS: Record<StatusDelegasi, 'sukses' | 'info' | 'netral' | 'tolak'> = {
  AKTIF: 'sukses',
  AKAN_DATANG: 'info',
  SELESAI: 'netral',
  DIBATALKAN: 'tolak',
};

const MAKS_HARI = 60;

export const KUNCI_DELEGASI = 'kelola-delegasi';

// The shared copy for karyawan_nonaktif talks about profiles; here it is the wakil.
function pesanGagal(e: unknown, cadangan: string): string {
  if (!(e instanceof ApiError)) return cadangan;
  if (e.code === 'karyawan_nonaktif') return 'Wakil harus karyawan yang masih aktif.';
  if (e.code === 'validation_failed' && e.message) return e.message;
  return pesanError(e.code, e.message);
}

function teksCuti(k: DelegasiKepala, hariIni: string): string {
  if (k.cuti_hari_ini) return 'sedang cuti';
  const depan = k.cuti_mendatang.find((c) => c.sampai >= hariIni);
  return depan ? `cuti mulai ${labelTanggalPanjang(depan.dari)}` : '';
}

export function Delegasi() {
  const queryClient = useQueryClient();
  const daring = useDaring();
  const [status, setStatus] = useState<FilterStatus>('aktif');
  const [buat, setBuat] = useState(false);
  const [batal, setBatal] = useState<DelegasiItem | null>(null);
  const [info, setInfo] = useState('');
  const hariIni = hariIniWib();

  const daftar = useQueryAman([KUNCI_DELEGASI, status], () =>
    klien.get<DelegasiItem[]>(`/hris/kelola/delegasi?status=${status}`),
  );
  const data = daftar.data ?? [];

  const segarkan = () => void queryClient.invalidateQueries({ queryKey: [KUNCI_DELEGASI] });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Delegasi persetujuan</h1>
        <Button onClick={() => { setInfo(''); setBuat(true); }}>Buat delegasi</Button>
      </div>

      <Card asChild>
        <p className="text-sm text-slate">
          Selama periode delegasi, wakil memutus tahap Kepala Divisi untuk divisi itu saja, dari antrean Persetujuan di
          aplikasi kru. Wakil tidak melihat data tim (roster, ketukan, skor, rekap). Bila Kepala cuti dan tidak ada
          wakil, tahap Kepala masuk ke HR.
        </p>
      </Card>

      {info !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{info}</p>}

      <ToggleGroup
        aria-label="Status delegasi"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[status]}
        onSelectionChange={(keys) => {
          const nilai = [...keys][0];
          if (nilai === 'aktif' || nilai === 'mendatang' || nilai === 'selesai') setStatus(nilai);
        }}
      >
        {FILTER.map((f) => (
          <ToggleGroupItem key={f.kunci} id={f.kunci}>{f.label}</ToggleGroupItem>
        ))}
      </ToggleGroup>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat delegasi.') : ''}
          cobaLagi={() => void daftar.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      ) : data.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {status === 'aktif' && 'Tidak ada delegasi yang berlaku hari ini. Pakai Buat delegasi saat Kepala Divisi akan cuti.'}
            {status === 'mendatang' && 'Belum ada delegasi yang dijadwalkan.'}
            {status === 'selesai' && 'Belum ada delegasi yang selesai atau dibatalkan.'}
          </p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.map((d) => {
            const sisa = teksSisaDelegasi(d, hariIni);
            const bisaBatal = d.status === 'AKTIF' || d.status === 'AKAN_DATANG';
            return (
              <li key={d.id} className={cardVariants()}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{d.divisi_nama}</p>
                    <p className="mt-0.5 text-base font-medium text-ink">{d.kepala_nama} → {d.wakil_nama}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {sisa !== '' && <span className="text-xs font-medium text-slate">{sisa}</span>}
                    <Badge variant={NADA_STATUS[d.status]}>{LABEL_STATUS_DELEGASI[d.status]}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-xs text-steel">
                  {labelTanggalPanjang(d.mulai)} sampai {labelTanggalPanjang(d.sampai)}
                </p>
                <p className="mt-1 text-sm text-slate">{d.alasan}</p>
                {d.status === 'DIBATALKAN' && d.alasan_batal && (
                  <p className="mt-1 text-xs text-steel">Dibatalkan: {d.alasan_batal}</p>
                )}
                {bisaBatal && (
                  <Button variant="bahaya" onClick={() => { setInfo(''); setBatal(d); }} className="mt-3" aria-label={`Batalkan delegasi ${d.divisi_nama}, ${d.kepala_nama} ke ${d.wakil_nama}`}>
                    Batalkan
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {buat && (
        <FormBuat
          tutup={() => setBuat(false)}
          selesai={(hasil) => {
            setBuat(false);
            setInfo(`Delegasi dibuat: ${hasil.wakil_nama} mewakili ${hasil.kepala_nama} (${hasil.divisi_nama}).`);
            if (hasil.status === 'AKTIF') setStatus('aktif');
            else if (hasil.status === 'AKAN_DATANG') setStatus('mendatang');
            segarkan();
          }}
        />
      )}
      {batal && (
        <FormBatal
          delegasi={batal}
          tutup={() => setBatal(null)}
          selesai={() => {
            setInfo(`Delegasi ${batal.divisi_nama} dibatalkan.`);
            setBatal(null);
            segarkan();
          }}
        />
      )}
    </div>
  );
}

function FormBuat({ tutup, selesai }: { tutup: () => void; selesai: (hasil: DelegasiItem) => void }) {
  const hariIni = hariIniWib();
  const kepalaQ = useQueryAman(['kelola-delegasi-kepala'], () =>
    klien.get<DelegasiDivisi[]>('/hris/kelola/delegasi/kepala'),
  );
  const [divisi, setDivisi] = useState('');
  const [kepalaId, setKepalaId] = useState('');
  const [wakil, setWakil] = useState('');
  const [mulai, setMulai] = useState('');
  const [sampai, setSampai] = useState('');
  const [alasan, setAlasan] = useState('');
  const [tglManual, setTglManual] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');

  const kotor = divisi !== '' || kepalaId !== '' || wakil !== '' || mulai !== '' || sampai !== '' || alasan.trim() !== '';
  const penjaga = useTanyaBuang(true, kotor, sibuk, tutup);

  const baris = useMemo(() => kepalaQ.data ?? [], [kepalaQ.data]);
  const divisiDipilih = baris.find((b) => b.divisi === divisi) ?? null;
  const kepalaDipilih = divisiDipilih?.kepala.find((k) => k.user_id === kepalaId) ?? null;

  // Leave of the chosen Kepala fills the period until HR edits a date.
  const isiDariCuti = (k: DelegasiKepala | null) => {
    if (!k || tglManual) return;
    const cuti = k.cuti_mendatang.find((c) => c.sampai >= hariIni);
    if (!cuti) return;
    setMulai(cuti.dari > hariIni ? cuti.dari : hariIni);
    setSampai(cuti.sampai);
  };

  const pilihDivisi = (kode: string) => {
    setDivisi(kode);
    setSalah('');
    const b = baris.find((x) => x.divisi === kode);
    const tunggal = b && b.kepala.length === 1 ? b.kepala[0]! : null;
    setKepalaId(tunggal?.user_id ?? '');
    isiDariCuti(tunggal);
  };
  const pilihKepala = (id: string) => {
    setKepalaId(id);
    setSalah('');
    isiDariCuti(divisiDipilih?.kepala.find((k) => k.user_id === id) ?? null);
  };

  const simpan = async () => {
    const teks = alasan.trim();
    if (divisi === '' || kepalaId === '') return setSalah('Pilih divisi dan Kepala yang diwakili.');
    if (wakil === '') return setSalah('Pilih wakil.');
    if (wakil === kepalaId) return setSalah('Wakil tidak boleh sama dengan Kepala yang diwakili.');
    if (mulai === '' || sampai === '') return setSalah('Isi tanggal mulai dan sampai.');
    if (sampai < mulai) return setSalah('Tanggal sampai tidak boleh sebelum tanggal mulai.');
    if (sampai < hariIni) return setSalah('Tanggal sampai sudah lewat.');
    if (selisihHariWib(mulai, sampai) + 1 > MAKS_HARI) return setSalah(`Delegasi paling lama ${MAKS_HARI} hari.`);
    if (teks === '') return setSalah('Isi alasan delegasi.');
    const body: DelegasiBody = { divisi, kepala_user_id: kepalaId, wakil_user_id: wakil, mulai, sampai, alasan: teks };
    setSibuk(true);
    setSalah('');
    try {
      selesai(await klien.post<DelegasiItem>('/hris/kelola/delegasi', body));
    } catch (e) {
      setSalah(pesanGagal(e, 'Delegasi gagal disimpan. Coba lagi.'));
    } finally {
      setSibuk(false);
    }
  };

  const infoCuti = kepalaDipilih ? teksCuti(kepalaDipilih, hariIni) : '';

  return (
    <LembarBawah
      pusat ukuran="lebar" terbuka tutup={penjaga.mintaTutup} sibuk={sibuk} judul="Buat delegasi"
      kaki={penjaga.tanya ? undefined : <>
        <Button variant="outline" onClick={penjaga.mintaTutup} disabled={sibuk}>Batal</Button>
        <Button onClick={() => void simpan()} disabled={sibuk || kepalaQ.isPending}>{sibuk ? 'Menyimpan…' : 'Simpan delegasi'}</Button>
      </>}
    >
      <div className="flex flex-col gap-4">
        {kepalaQ.isError && (
          <p role="alert" className="text-sm font-medium text-coral-dark">
            {pesanError((kepalaQ.error as { code?: string }).code ?? '', 'Daftar Kepala Divisi gagal dimuat.')}
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Label>
            Divisi
            <NativeSelect value={divisi} onChange={(e) => pilihDivisi(e.target.value)} disabled={kepalaQ.isPending}>
              <option value="">{kepalaQ.isPending ? 'Memuat…' : 'Pilih divisi'}</option>
              {baris.map((b) => <option key={b.divisi} value={b.divisi}>{b.nama}</option>)}
            </NativeSelect>
          </Label>
          <Label>
            Kepala yang diwakili
            <NativeSelect value={kepalaId} onChange={(e) => pilihKepala(e.target.value)} disabled={divisiDipilih === null}>
              <option value="">Pilih Kepala</option>
              {(divisiDipilih?.kepala ?? []).map((k) => {
                const cuti = teksCuti(k, hariIni);
                return <option key={k.user_id} value={k.user_id}>{cuti === '' ? k.nama : `${k.nama} (${cuti})`}</option>;
              })}
            </NativeSelect>
          </Label>
        </div>
        {infoCuti !== '' && (
          <p className="rounded-xl bg-yellow-light p-3 text-sm text-ink">
            {kepalaDipilih?.nama} {infoCuti}. Tanggal di bawah diisi dari cutinya; ubah bila perlu.
          </p>
        )}
        {(divisiDipilih?.delegasi_aktif ?? []).map((d) => (
          <p key={d.id} className="text-sm text-steel">
            Sudah ada delegasi aktif: {d.kepala_nama} → {d.wakil_nama} sampai {labelTanggalPanjang(d.sampai)}.
          </p>
        ))}
        <PilihPengguna nilai={wakil} ubah={setWakil} label="Wakil" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Label>
            Mulai
            <Input type="date" value={mulai} onChange={(e) => { setTglManual(true); setMulai(e.target.value); }} />
          </Label>
          <Label>
            Sampai (termasuk hari itu)
            <Input type="date" value={sampai} min={mulai || undefined} onChange={(e) => { setTglManual(true); setSampai(e.target.value); }} />
          </Label>
        </div>
        <Label>
          Alasan
          <Input value={alasan} maxLength={200} onChange={(e) => setAlasan(e.target.value)} />
        </Label>
        <p className="text-xs text-steel">Paling lama {MAKS_HARI} hari. Wakil hanya memutus antrean persetujuan divisi ini.</p>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        {penjaga.tanya && <KonfirmasiBuang lanjut={penjaga.lanjut} buang={penjaga.buang} />}
      </div>
    </LembarBawah>
  );
}

function FormBatal({ delegasi, tutup, selesai }: { delegasi: DelegasiItem; tutup: () => void; selesai: () => void }) {
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const penjaga = useTanyaBuang(true, alasan.trim() !== '', sibuk, tutup);

  const batalkan = async () => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/kelola/delegasi/${delegasi.id}/batal`, alasan.trim() === '' ? {} : { alasan: alasan.trim() });
      selesai();
    } catch (e) {
      setSalah(pesanGagal(e, 'Delegasi gagal dibatalkan. Coba lagi.'));
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      pusat terbuka tutup={penjaga.mintaTutup} sibuk={sibuk} judul="Batalkan delegasi"
      kaki={penjaga.tanya ? undefined : <>
        <Button variant="outline" onClick={penjaga.mintaTutup} disabled={sibuk}>Kembali</Button>
        <Button variant="bahaya" onClick={() => void batalkan()} disabled={sibuk}>{sibuk ? 'Membatalkan…' : 'Ya, batalkan delegasi'}</Button>
      </>}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink">
          {delegasi.wakil_nama} tidak lagi bisa memutus tahap Kepala {delegasi.divisi_nama} atas nama {delegasi.kepala_nama}.
          Baris ini tetap tampil di Selesai dengan status Dibatalkan.
        </p>
        <Label>
          Alasan (opsional)
          <Textarea value={alasan} maxLength={200} onChange={(e) => setAlasan(e.target.value)} />
        </Label>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        {penjaga.tanya && <KonfirmasiBuang lanjut={penjaga.lanjut} buang={penjaga.buang} />}
      </div>
    </LembarBawah>
  );
}
