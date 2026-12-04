import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { pesanError, type JadwalSayaItem, type ProfilResponse, type Shift, type UbahShiftBody } from '@laksamana/api';
import { CardContent, cardVariants } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { AlurPengajuan, type LangkahPengajuan } from './AlurPengajuan';
import { Terkirim } from './Terkirim';
import { Tinjau } from './Tinjau';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { jamPratinjau, kunciBaru, segarkanRiwayat } from './bersama';
import { formatHari, geserHari, tanggalKini } from '../jadwal';

const HARI_AWAL = 14;
// /hris/me/jadwal accepts at most 62 days; four fortnights stay inside it.
const HARI_MAKS = 56;

function jamKini(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Hours on one line: block shifts list every block, comma-separated. */
function jamRingkas(j: JadwalSayaItem): string {
  return j.blok.length >= 2 ? j.blok.map((b) => `${b.mulai}–${b.selesai}`).join(', ') : jamPratinjau(j.mulai, j.selesai);
}

function warnaHex(warna: string): string | null {
  return /^#([\da-f]{3}|[\da-f]{6})$/i.test(warna) ? warna : null;
}

export function FormUbahShift() {
  const lokasi = useLocation();
  const navigasi = useNavigate();
  const [tanggal, setTanggal] = useState('');
  const [tujuan, setTujuan] = useState('');
  const [alasan, setAlasan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const langkah = (Number(new URLSearchParams(lokasi.search).get('langkah')) || 1) as LangkahPengajuan;
  const setLangkah = (nomor: LangkahPengajuan) => navigasi({ search: nomor === 1 ? '' : `?langkah=${nomor}` });
  const [terkirim, setTerkirim] = useState(false);
  useEffect(() => {
    const kotor = Boolean(tanggal || tujuan || alasan);
    const cegahMuatUlang = (event: BeforeUnloadEvent) => {
      if (!terkirim && kotor) event.preventDefault();
    };
    window.addEventListener('beforeunload', cegahMuatUlang);
    return () => window.removeEventListener('beforeunload', cegahMuatUlang);
  }, [terkirim, tanggal, tujuan, alasan]);
  const kini = tanggalKini();
  const [rentangHari, setRentangHari] = useState(HARI_AWAL);
  const sampai = geserHari(kini, rentangHari - 1);
  const jadwal = useQueryAman(['jadwal-saya', kini, sampai], () =>
    klien.get<JadwalSayaItem[]>(`/hris/me/jadwal?dari=${kini}&sampai=${sampai}`));
  // Only explicit working cells can be changed (OFF, leave and empty days cannot).
  const hariKerja = (jadwal.data ?? []).filter((j) => !j.libur && !['OFF', 'CUTI', 'IZIN'].includes(j.kode));
  const shiftMaster = useQueryAman(['shift-master'], () => klien.get<Shift[]>('/hris/kelola/shift'));
  const profil = useQueryAman(['profil'], () => klien.get<ProfilResponse>('/hris/me/profile'));
  const shiftLama = hariKerja.find((j) => j.tanggal === tanggal);
  const kodeAsal = shiftLama?.kode ?? null;
  useEffect(() => {
    if (langkah >= 2 && (!tanggal || kodeAsal == null)) setLangkah(1);
    if (langkah === 3 && (!tujuan || !alasan.trim())) setLangkah(1);
  }, [langkah, tanggal, kodeAsal, tujuan, alasan]);
  const opsi = useMemo(() => {
    const divisi = profil.data?.divisi?.kode ?? '';
    return (shiftMaster.data ?? []).filter((s) => s.aktif && !s.libur && !['OFF', 'CUTI', 'IZIN'].includes(s.kode)
      && (s.divisi.length === 0 || divisi === '' || s.divisi.includes(divisi))
      && (kodeAsal == null || s.kode !== kodeAsal));
  }, [shiftMaster.data, profil.data?.divisi?.kode, kodeAsal]);
  const shiftBaru = opsi.find((s) => s.kode === tujuan);
  const gantiTanggal = (nilai: string) => {
    setTanggal(nilai);
    setTujuan('');
    setSalah('');
  };
  const lanjut = () => {
    setSalah('');
    if (langkah === 1) {
      if (!tanggal || kodeAsal == null) {
        setSalah('Pilih dulu jadwal yang mau diubah.');
        return;
      }
      setLangkah(2);
      return;
    }
    if (!tujuan || !alasan.trim()) {
      setSalah('Isi tanggal, shift tujuan, dan alasan.');
      return;
    }
    setLangkah(3);
  };
  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const body: UbahShiftBody = { tanggal_kerja: tanggal, shift_baru: tujuan, alasan: alasan.trim(), idempotency_key: kunciBaru() };
      await klien.post('/hris/tim/ubah-shift', body);
      setTerkirim(true);
      segarkanRiwayat();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim pengajuan.');
    } finally {
      setSibuk(false);
    }
  };
  const tanggalRingkas = tanggal ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(`${tanggal}T00:00:00`)) : '';
  const namaShift = (shift: { nama: string; kode: string; mulai: string; selesai: string; lintas_hari?: boolean }) =>
    `${shift.nama} (${shift.kode}) · ${jamPratinjau(shift.mulai, shift.selesai, shift.lintas_hari)}`;
  // Discard guard for the back button: clean drafts leave at once, dirty
  // drafts ask inside LembarBawah instead of the browser dialog.
  const kotor = Boolean(tanggal || tujuan || alasan);
  const cegah = useTanyaBuang(true, kotor, sibuk, () => navigasi('/pengajuan'));
  if (terkirim) return <Terkirim ringkasan={`Ubah shift · ${tanggalRingkas} · ${shiftBaru?.nama ?? tujuan}`} />;

  return (
    <>
    <AlurPengajuan judul="Ubah shift" kembali={cegah.mintaTutup} langkah={langkah} keLangkah={setLangkah} lanjut={langkah < 3 ? lanjut : undefined}>
      {langkah < 3 && <section aria-label={langkah === 1 ? 'Tanggal' : 'Detail'} className={cardVariants()}>
        <CardContent className="flex flex-col gap-4">
          {langkah === 1 && <>
            <div>
              <h2 className="text-ink text-lg font-bold lg:text-xl">Jadwal mana yang mau diubah?</h2>
              <p className="mt-1 text-sm text-steel">Shift kerjamu {rentangHari} hari ke depan. Hari libur dan hari yang belum dijadwalkan tidak bisa diubah di sini.</p>
            </div>
            {jadwal.isPending ? <p role="status" className="text-sm text-steel">Memuat jadwalmu…</p>
              : jadwal.isError ? <div role="alert" className="flex flex-col items-start gap-2">
                <p className="text-sm text-coral-dark">Jadwalmu gagal dimuat.</p>
                <button type="button" onClick={() => void jadwal.refetch()} className="min-h-11 rounded-field border border-hairline px-4 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Muat ulang</button>
              </div>
              : hariKerja.length === 0 ? <p className="rounded-xl bg-surface p-4 text-sm text-steel">
                Belum ada shift kerja dalam {rentangHari} hari ke depan. Hubungi kepala divisi kalau jadwalmu belum diisi.
              </p>
              : <ul aria-label="Jadwal kerjamu" className="flex flex-col gap-2">
                {hariKerja.map((j) => {
                  const dipilih = tanggal === j.tanggal;
                  const mulai = j.blok[0]?.mulai ?? j.mulai;
                  const sudahMulai = j.tanggal === kini && mulai !== '' && jamKini() >= mulai;
                  const label = j.tanggal === kini ? 'Hari ini' : j.tanggal === geserHari(kini, 1) ? 'Besok' : null;
                  const titik = warnaHex(j.warna);
                  return <li key={j.tanggal}>
                    <button type="button" aria-pressed={dipilih} disabled={sudahMulai} onClick={() => gantiTanggal(j.tanggal)}
                      className={`flex min-h-16 w-full items-center gap-3 rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${sudahMulai ? 'border-hairline bg-surface' : dipilih ? 'border-yellow-deep bg-surface-yellow' : 'border-hairline bg-canvas'}`}>
                      <span className="w-16 shrink-0">
                        <span className="block text-sm font-semibold text-ink">{formatHari(j.tanggal).split(', ')[1]}</span>
                        <span className="block text-xs text-steel">{label ?? formatHari(j.tanggal).split(', ')[0]}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          {titik && <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: titik }} />}
                          <span className="truncate">{j.nama}</span>
                        </span>
                        <span className="block text-sm text-steel">{sudahMulai ? 'Sudah mulai, hubungi HR' : jamRingkas(j)}</span>
                      </span>
                      {!sudahMulai && <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full border ${dipilih ? 'border-yellow-deep bg-gold-soft' : 'border-stone'}`}>
                        {dipilih && <span className="size-2.5 rounded-full bg-gold-deep" />}
                      </span>}
                    </button>
                  </li>;
                })}
              </ul>}
            {!jadwal.isPending && !jadwal.isError && rentangHari < HARI_MAKS && (
              <button type="button" onClick={() => setRentangHari((n) => Math.min(HARI_MAKS, n + HARI_AWAL))}
                className="min-h-11 self-start rounded-field border border-hairline px-4 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                Tampilkan 2 minggu berikutnya
              </button>
            )}
          </>}
          {langkah === 2 && <>
            {shiftLama && <p className="rounded-xl bg-surface p-3 text-sm text-steel">
              <span className="block font-semibold text-ink">{formatHari(shiftLama.tanggal)}</span>
              Sekarang {shiftLama.nama}, {jamRingkas(shiftLama)}
            </p>}
            <h2 className="text-ink text-lg font-bold lg:text-xl">Pilih shift baru</h2>
            {opsi.map((shift) => {
              const dipilih = tujuan === shift.kode;
              return <button key={shift.kode} type="button" aria-pressed={dipilih} onClick={() => setTujuan(shift.kode)}
                className={`flex w-full items-start justify-between gap-3 rounded-xl border p-4 text-left ${dipilih ? 'border-yellow-deep bg-surface-yellow' : 'border-hairline bg-canvas'}`}>
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{shift.nama} · {shift.kode}</span>
                  {shift.blok.length >= 2 ? <span className="mt-2 flex flex-col gap-1 text-sm text-steel">
                    {shift.blok.map((b, i) => <span key={`${b.mulai}-${b.selesai}`}>Blok {i + 1} · {b.mulai}–{b.selesai}</span>)}
                  </span> : <span className="text-sm text-steel">{jamPratinjau(shift.mulai, shift.selesai)}</span>}
                </span>
                <span aria-hidden className={`mt-1 grid size-6 shrink-0 place-items-center rounded-full border ${dipilih ? 'border-yellow-deep bg-gold-soft' : 'border-stone'}`}>
                  {dipilih && <span className="size-2.5 rounded-full bg-gold-deep" />}
                </span>
              </button>;
            })}
            <Label>Alasan<Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} /></Label>
          </>}
          {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        </CardContent>
      </section>}
      {langkah === 3 && <Tinjau
        baris={[
          { label: 'Jenis', nilai: 'Ubah shift' },
          { label: 'Tanggal', nilai: tanggalRingkas },
          { label: 'Shift lama → Shift baru', nilai: <span>{shiftLama ? `${shiftLama.nama} (${shiftLama.kode}) · ${jamRingkas(shiftLama)}` : '-'} → {shiftBaru ? namaShift(shiftBaru) : '-'}</span> },
          { label: 'Alasan', nilai: alasan.trim() },
        ]}
        pemutus={profil.data?.pemutus}
        kirim={kirim}
        sibuk={sibuk}
        salah={salah}
      />}
    </AlurPengajuan>
    <LembarBawah pusat ukuran="ringkas" terbuka={cegah.tanya} tutup={cegah.lanjut} judul="Buang isian pengajuan?">
      <KonfirmasiBuang
        judul="Buang isian pengajuan ini?"
        deskripsi="Isian yang sudah ditulis akan hilang. Lanjut isi mempertahankan semua nilai."
        teksLanjut="Lanjut isi"
        teksBuang="Buang"
        lanjut={cegah.lanjut}
        buang={cegah.buang}
      />
    </LembarBawah>
    </>
  );
}
