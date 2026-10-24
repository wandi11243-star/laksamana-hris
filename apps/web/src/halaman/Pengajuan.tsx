import { useMemo, useState } from 'react';
import { ArrowsLeftRight, CalendarBlank, ClockCounterClockwise, FirstAid, Suitcase } from '@phosphor-icons/react';
import {
  pesanError,
  type ArahKoreksi,
  type JenisPengajuan,
  type KoreksiAbsenBody,
  type KoreksiAbsenDetail,
  type Pengajuan,
  type PengajuanBody,
  type RosterTimResponse,
  type Shift,
  type TodayResponse,
  type UbahShiftBody,
  type UbahShiftDetail,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { queryClient } from '../lib/query';
import { jepret, Kamera } from '../lib/wajah/Kamera';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { StripSaldo, useSaldo } from '../komponen/StripSaldo';
import { useRef } from 'react';

type JenisForm = JenisPengajuan | 'UBAH_SHIFT' | 'KOREKSI_ABSEN';

const JENIS: { kunci: JenisForm; label: string; Ikon: typeof Suitcase }[] = [
  { kunci: 'IZIN', label: 'Izin tidak masuk', Ikon: FirstAid },
  { kunci: 'CUTI', label: 'Cuti', Ikon: Suitcase },
  { kunci: 'PH', label: 'Libur pengganti', Ikon: CalendarBlank },
  { kunci: 'UBAH_SHIFT', label: 'Ubah shift', Ikon: ArrowsLeftRight },
  { kunci: 'KOREKSI_ABSEN', label: 'Koreksi absen', Ikon: ClockCounterClockwise },
];

// IZIN proof is photographed with the live camera (no file picker anywhere
// in the app): a sick note or letter is captured, JPEG 720px q0.7.
export function Pengajuan() {
  const [jenis, setJenis] = useState<JenisForm>('IZIN');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengajuan</h1>

      <section aria-label="Pilih jenis pengajuan">
        <div role="group" aria-label="Jenis pengajuan" className="grid grid-cols-2 gap-2">
          {JENIS.map(({ kunci, label, Ikon }) => (
            <button
              key={kunci}
              type="button"
              onClick={() => setJenis(kunci)}
              aria-pressed={jenis === kunci}
              className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2 text-center ${
                jenis === kunci ? 'border-primary bg-primary text-on-primary' : 'border-hairline-soft bg-canvas text-ink'
              }`}
            >
              <Ikon size={22} weight="duotone" aria-hidden />
              <span className="text-xs font-medium leading-tight">{label}</span>
            </button>
          ))}
        </div>
      </section>

      {jenis === 'UBAH_SHIFT' ? <FormUbahShift /> : jenis === 'KOREKSI_ABSEN' ? <FormKoreksi /> : <FormIzinCuti key={jenis} jenis={jenis} />}
      <Riwayat />
    </div>
  );
}

function FormIzinCuti({ jenis }: { jenis: JenisPengajuan }) {
  const saldo = useSaldo();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [alasan, setAlasan] = useState('');
  const [lampiran, setLampiran] = useState<{ base64: string; nama: string } | null>(null);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [motoTerbuka, setMotoTerbuka] = useState(false);

  const kirim = async () => {
    if (dari === '' || alasan.trim() === '') {
      setSalah('Isi tanggal mulai dan alasan.');
      return;
    }
    if (jenis === 'IZIN' && !lampiran) {
      setSalah('IZIN wajib melampirkan bukti foto.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const body: PengajuanBody = { jenis, dari, alasan: alasan.trim() };
      if (sampai !== '') body.sampai = sampai;
      if (lampiran) {
        body.lampiran = lampiran.base64;
        body.lampiran_nama = lampiran.nama;
      }
      await klien.post('/hris/requests', body);
      setDari('');
      setSampai('');
      setAlasan('');
      setLampiran(null);
      segarkanRiwayat();
      void saldo.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim pengajuan.');
    } finally {
      setSibuk(false);
    }
  };

  const moto = async () => {
    const video = videoRef.current;
    if (!video) {
      setSalah('Kamera belum siap.');
      return;
    }
    try {
      const { blob } = await jepret(video);
      const base64: string = await new Promise((selesai, gagal) => {
        const baca = new FileReader();
        baca.onload = () => selesai(String(baca.result ?? '').split(',').pop() ?? '');
        baca.onerror = () => gagal(new Error('Foto gagal dibaca.'));
        baca.readAsDataURL(blob);
      });
      setLampiran({ base64, nama: `bukti-${dari || 'tanpa-tanggal'}.jpg` });
      setMotoTerbuka(false);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dibuat.');
    }
  };

  return (
    <section aria-label="Buat pengajuan tidak masuk" className={cardVariants()}>
      <CardTitle>{jenis === 'CUTI' ? 'Cuti' : jenis === 'PH' ? 'Libur pengganti (PH)' : 'Izin tidak masuk'}</CardTitle>
      {jenis !== 'IZIN' && <StripSaldo />}
      <CardContent className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Label>
            Dari
            <Input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
          </Label>
          <Label>
            Sampai
            <Input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
          </Label>
        </div>
        <Label>
          Alasan
          <Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} />
        </Label>
        {jenis === 'IZIN' && (
          <div className="flex flex-col gap-2">
            {lampiran ? (
              <p className="text-sm text-steel">
                Bukti terpasang: {lampiran.nama}{' '}
                <Button variant="link" onClick={() => setLampiran(null)}>
                  Ganti
                </Button>
              </p>
            ) : motoTerbuka ? (
              <div className="flex flex-col gap-2">
                <Kamera videoRef={videoRef} />
                <Button variant="outline" onClick={() => void moto()}>
                  Jepret bukti
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setMotoTerbuka(true)}>
                Foto bukti
              </Button>
            )}
          </div>
        )}
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <Button onClick={() => void kirim()} disabled={sibuk}>
          {sibuk ? 'Mengirim…' : 'Kirim pengajuan'}
        </Button>
      </CardContent>
    </section>
  );
}

function kunciBaru(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function jamPratinjau(mulai: string, selesai: string, lintasHari = mulai !== '' && selesai !== '' && selesai < mulai): string {
  if (mulai === '' && selesai === '') return 'Jam tidak tersedia';
  return `${mulai}–${selesai}${lintasHari ? ' +1 hari' : ''}`;
}

function FormUbahShift() {
  const [tanggal, setTanggal] = useState('');
  const [tujuan, setTujuan] = useState('');
  const [alasan, setAlasan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [terkirim, setTerkirim] = useState(false);

  const konteks = useQueryAman(['ubah-konteks', tanggal], () => {
    const q = new URLSearchParams({ dari: tanggal, sampai: tanggal, divisi: 'semua' });
    return klien.get<RosterTimResponse>(`/hris/tim/roster?${q}`);
  }, { enabled: tanggal !== '' });
  const shiftMaster = useQueryAman(['shift-master'], () => klien.get<Shift[]>('/hris/kelola/shift'));

  const saya = (konteks.data?.hari[0]?.kru ?? []).find((k) => k.milik_sendiri);
  const kodeAsal = saya?.shift && !saya.shift.libur ? saya.shift.kode : null;
  const opsi = useMemo(() => {
    const divisi = saya?.divisi?.kode ?? '';
    return (shiftMaster.data ?? []).filter(
      (s) => s.aktif && !s.libur && !['OFF', 'CUTI', 'IZIN'].includes(s.kode)
        && (s.divisi.length === 0 || divisi === '' || s.divisi.includes(divisi))
        && (kodeAsal == null || s.kode !== kodeAsal),
    );
  }, [shiftMaster.data, saya?.divisi?.kode, kodeAsal]);

  const defTujuan = opsi.find((s) => s.kode === tujuan);

  const kirim = async () => {
    if (tanggal === '' || tujuan === '' || alasan.trim() === '') {
      setSalah('Isi tanggal, shift tujuan, dan alasan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const body: UbahShiftBody = { tanggal_kerja: tanggal, shift_baru: tujuan, alasan: alasan.trim(), idempotency_key: kunciBaru() };
      await klien.post('/hris/tim/ubah-shift', body);
      setTanggal('');
      setTujuan('');
      setAlasan('');
      setTerkirim(true);
      segarkanRiwayat();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim pengajuan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <section aria-label="Ubah shift satu tanggal" className={cardVariants()}>
      <CardTitle>Ubah shift</CardTitle>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-steel">
          Satu kru, satu tanggal, ke shift kerja lain. Disetujui langsung oleh kepala divisimu.
        </p>
        {terkirim && (
          <p role="status" className="rounded-lg bg-teal-light px-3 py-2 text-sm font-medium text-moss-dark">
            Pengajuan terkirim. Roster berubah setelah disetujui. Untuk tanggal lain, ajukan lagi.
          </p>
        )}
        <Label>
          Tanggal kerja
          <Input type="date" value={tanggal} onChange={(e) => { setTanggal(e.target.value); setTerkirim(false); }} />
        </Label>
        {tanggal !== '' && (
          konteks.isPending ? (
            <p role="status" className="text-sm text-steel">Memuat jadwal tanggal itu…</p>
          ) : konteks.isError ? (
            <p role="alert" className="text-sm text-coral-dark">
              Jadwal tidak terbaca.{' '}
              <Button variant="link" onClick={() => void konteks.refetch()}>Coba lagi</Button>
            </p>
          ) : kodeAsal == null ? (
            <p role="note" className="rounded-lg bg-surface-yellow px-3 py-2 text-sm text-ink">
              Tanggal itu belum ada shift kerja untukmu. Ubah shift hanya untuk tanggal yang sudah dijadwalkan; hubungi kepala atau HR untuk penjadwalan.
            </p>
          ) : defTujuan != null ? (
            <section aria-label="Pratinjau perubahan shift" className="rounded-xl border border-hairline-soft bg-surface p-3">
              <h3 className="text-sm font-semibold text-ink">Pratinjau perubahan</h3>
              <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-steel">Saat ini</dt>
                  <dd className="break-words font-medium text-ink">
                    {saya?.shift?.nama} ({kodeAsal}) · {saya?.shift ? jamPratinjau(saya.shift.mulai, saya.shift.selesai, saya.shift.lintas_hari) : 'Jam tidak tersedia'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-steel">Setelah disetujui</dt>
                  <dd className="break-words font-medium text-ink">
                    {defTujuan.nama} ({defTujuan.kode}) · {jamPratinjau(defTujuan.mulai, defTujuan.selesai)}
                  </dd>
                </div>
              </dl>
              {defTujuan.blok.length >= 2 && (
                <p className="mt-2 text-xs text-steel">
                  Blok kerja: {defTujuan.blok.map((b, i) => `Blok ${i + 1} ${b.mulai}–${b.selesai}`).join(' · ')}.
                </p>
              )}
            </section>
          ) : (
            <p className="text-sm text-steel">
              Shift saat ini: <span className="font-medium text-ink">{saya?.shift?.nama} ({kodeAsal})</span>
              {saya?.shift ? ` · ${jamPratinjau(saya.shift.mulai, saya.shift.selesai, saya.shift.lintas_hari)}` : ''}
            </p>
          )
        )}
        <Label>
          Shift tujuan
          <NativeSelect value={tujuan} onChange={(e) => setTujuan(e.target.value)} disabled={kodeAsal == null}>
            <option value="">Pilih shift…</option>
            {opsi.map((s) => (
              <option key={s.kode} value={s.kode}>
                {s.nama} · {s.mulai}–{s.selesai}
              </option>
            ))}
          </NativeSelect>
        </Label>
        <Label>
          Alasan
          <Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} />
        </Label>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <Button onClick={() => void kirim()} disabled={sibuk || kodeAsal == null}>
          {sibuk ? 'Mengirim…' : 'Kirim ubah shift'}
        </Button>
      </CardContent>
    </section>
  );
}

function segarkanRiwayat() {
  void queryClient.invalidateQueries({ queryKey: ['pengajuan'] });
  void queryClient.invalidateQueries({ queryKey: ['ubah-shift'] });
  void queryClient.invalidateQueries({ queryKey: ['koreksi-absen'] });
}

// Local date bounds for the correction form (server re-validates in WIB).
function tanggalLokalMundur(hari: number): string {
  const d = new Date();
  d.setDate(d.getDate() - hari);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function FormKoreksi() {
  const [tanggal, setTanggal] = useState('');
  const [arah, setArah] = useState<ArahKoreksi | ''>('');
  const [jam, setJam] = useState('');
  const [alasan, setAlasan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [terkirim, setTerkirim] = useState(false);

  // The window is HR's setting (koreksiMaksHari, default 7) from me/today.
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const maksHari = today.data?.aturan?.koreksiMaksHari ?? 7;
  const maksTanggal = tanggalLokalMundur(0);
  const minTanggal = tanggalLokalMundur(maksHari);

  const kirim = async () => {
    if (tanggal === '' || arah === '' || jam === '' || alasan.trim() === '') {
      setSalah('Isi tanggal, arah, jam, dan alasan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const body: KoreksiAbsenBody = {
        tanggal_kerja: tanggal, arah, jam, alasan: alasan.trim(), idempotency_key: kunciBaru(),
      };
      await klien.post('/hris/tim/koreksi-absen', body);
      setTanggal('');
      setArah('');
      setJam('');
      setAlasan('');
      setTerkirim(true);
      segarkanRiwayat();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim koreksi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <section aria-label="Koreksi absen tanggal lampau" className={cardVariants()}>
      <CardTitle>Koreksi absen</CardTitle>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-steel">
          Lupa clock-in atau clock-out maksimal {maksHari} hari ke belakang. Kepala divisimu
          memutuskan; ketukan tercatat setelah disetujui. Untuk hari ini, absen biasa saja.
        </p>
        {terkirim && (
          <p role="status" className="rounded-lg bg-teal-light px-3 py-2 text-sm font-medium text-moss-dark">
            Koreksi terkirim. Ketukan tercatat setelah disetujui. Untuk tanggal lain, ajukan lagi.
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Label>
            Tanggal kerja
            <Input type="date" value={tanggal} min={minTanggal} max={maksTanggal}
              onChange={(e) => { setTanggal(e.target.value); setTerkirim(false); }} />
          </Label>
          <Label>
            Arah yang hilang
            <NativeSelect value={arah} onChange={(e) => setArah(e.target.value as ArahKoreksi | '')}>
              <option value="">Pilih arah…</option>
              <option value="MASUK">Masuk (clock-in)</option>
              <option value="PULANG">Pulang (clock-out)</option>
            </NativeSelect>
          </Label>
          <Label>
            Jam (WIB)
            <Input type="time" value={jam} onChange={(e) => setJam(e.target.value)} />
          </Label>
        </div>
        <Label>
          Alasan
          <Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2}
            placeholder="Misal lupa clock-out, HP mati" />
        </Label>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <Button onClick={() => void kirim()} disabled={sibuk}>
          {sibuk ? 'Mengirim…' : 'Kirim koreksi'}
        </Button>
      </CardContent>
    </section>
  );
}

type BarisRiwayat =
  | { macam: 'izin'; p: Pengajuan }
  | { macam: 'ubah'; p: UbahShiftDetail }
  | { macam: 'koreksi'; p: KoreksiAbsenDetail };

function kodeSnapshot(shift: UbahShiftDetail['shift_lama'] | undefined): string {
  return shift?.kode?.trim() || '—';
}

function Riwayat() {
  const daftar = useQueryAman(['pengajuan'], () => klien.get<Pengajuan[]>('/hris/requests'));
  const ubah = useQueryAman(['ubah-shift'], () => klien.get<UbahShiftDetail[]>('/hris/tim/ubah-shift?per_page=20'));
  const koreksi = useQueryAman(['koreksi-absen'], () => klien.get<KoreksiAbsenDetail[]>('/hris/tim/koreksi-absen?per_page=20'));
  const [jenisFilter, setJenisFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [salahBatal, setSalahBatal] = useState('');

  const baris: BarisRiwayat[] = [
    ...(daftar.data ?? []).map((p): BarisRiwayat => ({ macam: 'izin', p })),
    ...(ubah.data ?? []).map((p): BarisRiwayat => ({ macam: 'ubah', p })),
    ...(koreksi.data ?? []).map((p): BarisRiwayat => ({ macam: 'koreksi', p })),
  ];
  const saring = baris.filter((b) => {
    const jenis = b.macam === 'izin' ? b.p.jenis : b.macam === 'ubah' ? 'UBAH_SHIFT' : 'KOREKSI_ABSEN';
    const status = b.p.status;
    return (jenisFilter === '' || jenis === jenisFilter) && (statusFilter === '' || status === statusFilter);
  });

  const batalIzin = async (id: string) => {
    setSalahBatal('');
    try {
      await klien.del(`/hris/requests/${id}`);
      segarkanRiwayat();
    } catch (e) {
      setSalahBatal(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    }
  };

  const batalUbah = async (id: string, berubah: number) => {
    setSalahBatal('');
    try {
      await klien.post(`/hris/tim/ubah-shift/${id}/batal`, { berubah });
      segarkanRiwayat();
    } catch (e) {
      setSalahBatal(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    }
  };

  const batalKoreksi = async (id: string, berubah: number) => {
    setSalahBatal('');
    try {
      await klien.post(`/hris/tim/koreksi-absen/${id}/batal`, { berubah });
      segarkanRiwayat();
    } catch (e) {
      setSalahBatal(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    }
  };

  const memuat = daftar.isPending || daftar.isError || ubah.isPending || ubah.isError
    || koreksi.isPending || koreksi.isError;

  return (
    <section aria-label="Riwayat pengajuan" className="flex flex-col gap-2">
      <h2 className="text-lg font-medium tracking-tight text-ink">Riwayat pengajuan</h2>
      <div className="grid grid-cols-2 gap-2">
        <Label>
          Jenis
          <NativeSelect value={jenisFilter} onChange={(e) => setJenisFilter(e.target.value)}>
            <option value="">Semua</option>
            <option value="CUTI">Cuti</option>
            <option value="PH">Libur pengganti</option>
            <option value="IZIN">Izin</option>
            <option value="UBAH_SHIFT">Ubah shift</option>
            <option value="KOREKSI_ABSEN">Koreksi absen</option>
          </NativeSelect>
        </Label>
        <Label>
          Status
          <NativeSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Semua</option>
            <option value="MENUNGGU">Menunggu</option>
            <option value="APPLYING">Sedang diterapkan</option>
            <option value="DISETUJUI">Disetujui</option>
            <option value="DITOLAK">Ditolak</option>
            <option value="DIBATALKAN">Dibatalkan</option>
          </NativeSelect>
        </Label>
      </div>
      {memuat ? (
        <StatusAsync
          status={daftar.isPending || ubah.isPending || koreksi.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat riwayat."
          cobaLagi={() => { void daftar.refetch(); void ubah.refetch(); void koreksi.refetch(); }}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : saring.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada pengajuan.</p>
        </Card>
      ) : (
        <>
          {salahBatal !== '' && (
            <p role="alert" className="text-sm font-medium text-coral-dark">{salahBatal}</p>
          )}
          <ul className="flex flex-col divide-y divide-hairline-soft rounded-2xl border border-hairline-soft bg-canvas px-4 py-1">
          {saring.map((b) => (
            <li key={`${b.macam}-${b.p.id}`} className="py-3 first:pt-2 last:pb-2">
              {b.macam === 'izin' ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">{b.p.jenis} · {b.p.tgl_mulai}{b.p.tgl_selesai !== b.p.tgl_mulai ? `–${b.p.tgl_selesai}` : ''}</p>
                    <LencanaStatus status={b.p.status} />
                  </div>
                  <p className="mt-1 text-xs text-steel">{b.p.alasan}</p>
                  {(b.p.status === 'MENUNGGU' || b.p.status === 'MENUNGGU_HRD') && (
                    <Button variant="bahaya" onClick={() => void batalIzin(b.p.id)} className="mt-2">
                      Batalkan
                    </Button>
                  )}
                </>
              ) : b.macam === 'ubah' ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="break-words text-sm font-semibold text-ink">
                      Ubah shift · {b.p.tanggal_kerja} · {kodeSnapshot(b.p.shift_lama)} → {kodeSnapshot(b.p.shift_baru)}
                    </p>
                    <LencanaStatus status={b.p.status} />
                  </div>
                  <p className="mt-1 text-xs text-steel">{b.p.alasan}</p>
                  {b.p.status === 'MENUNGGU' && (
                    <Button variant="bahaya" onClick={() => void batalUbah(b.p.id, b.p.berubah)} className="mt-2">
                      Batalkan
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="break-words text-sm font-semibold text-ink">
                      Koreksi absen · {b.p.tanggal_kerja} · {b.p.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {b.p.jam}
                    </p>
                    <LencanaStatus status={b.p.status} />
                  </div>
                  <p className="mt-1 text-xs text-steel">{b.p.alasan}</p>
                  {b.p.status === 'MENUNGGU' && (
                    <Button variant="bahaya" onClick={() => void batalKoreksi(b.p.id, b.p.berubah)} className="mt-2">
                      Batalkan
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
          </ul>
        </>
      )}
    </section>
  );
}
