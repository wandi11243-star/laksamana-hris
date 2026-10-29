import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { pesanError, type ProfilResponse, type RosterTimResponse, type Shift, type UbahShiftBody } from '@laksamana/api';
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

export function FormUbahShift({ lihatPengajuan }: { lihatPengajuan?: () => void } = {}) {
  const lokasi = useLocation();
  const navigasi = useNavigate();
  const lihatSaya = lihatPengajuan ?? (() => navigasi('/pengajuan/saya'));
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
  const [tanggalAcuan, setTanggalAcuan] = useState(() => {
    const sekarang = new Date();
    return new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate());
  });
  const tanggal14 = Array.from({ length: 14 }, (_, indeks) => {
    const hari = new Date(tanggalAcuan);
    hari.setDate(hari.getDate() + indeks);
    return hari;
  });
  const tanggalIso = (hari: Date) => `${hari.getFullYear()}-${String(hari.getMonth() + 1).padStart(2, '0')}-${String(hari.getDate()).padStart(2, '0')}`;
  const konteks = useQueryAman(['ubah-konteks', tanggal], () => {
    const q = new URLSearchParams({ dari: tanggal, sampai: tanggal, divisi: 'semua' });
    return klien.get<RosterTimResponse>(`/hris/tim/roster?${q}`);
  }, { enabled: tanggal !== '' });
  const shiftMaster = useQueryAman(['shift-master'], () => klien.get<Shift[]>('/hris/kelola/shift'));
  const profil = useQueryAman(['profil'], () => klien.get<ProfilResponse>('/hris/me/profile'));
  const saya = (konteks.data?.hari[0]?.kru ?? []).find((k) => k.milik_sendiri);
  const shiftLama = saya?.shift;
  const kodeAsal = shiftLama && !shiftLama.libur ? shiftLama.kode : null;
  useEffect(() => {
    if (langkah >= 2 && (!tanggal || kodeAsal == null)) setLangkah(1);
    if (langkah === 3 && (!tujuan || !alasan.trim())) setLangkah(1);
  }, [langkah, tanggal, kodeAsal, tujuan, alasan]);
  const opsi = useMemo(() => {
    const divisi = saya?.divisi?.kode ?? '';
    return (shiftMaster.data ?? []).filter((s) => s.aktif && !s.libur && !['OFF', 'CUTI', 'IZIN'].includes(s.kode)
      && (s.divisi.length === 0 || divisi === '' || s.divisi.includes(divisi))
      && (kodeAsal == null || s.kode !== kodeAsal));
  }, [shiftMaster.data, saya?.divisi?.kode, kodeAsal]);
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
        setSalah('Pilih tanggal kerja yang sudah memiliki shift.');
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
  const waktuShift = (shift: { mulai: string; selesai: string; lintas_hari?: boolean; blok?: { mulai: string; selesai: string }[] }) =>
    shift.blok && shift.blok.length >= 2
      ? shift.blok.map((b, i) => `Blok ${i + 1} ${b.mulai}–${b.selesai}`).join(' · ')
      : jamPratinjau(shift.mulai, shift.selesai, shift.lintas_hari);
  const namaShift = (shift: { nama: string; kode: string; mulai: string; selesai: string; lintas_hari?: boolean }) =>
    `${shift.nama} (${shift.kode}) · ${jamPratinjau(shift.mulai, shift.selesai, shift.lintas_hari)}`;
  // Discard guard for the back button: clean drafts leave at once, dirty
  // drafts ask inside LembarBawah instead of the browser dialog.
  const kotor = Boolean(tanggal || tujuan || alasan);
  const cegah = useTanyaBuang(true, kotor, false, () => navigasi('/pengajuan'));
  if (terkirim) return <Terkirim ringkasan={`Ubah shift · ${tanggalRingkas} · ${shiftBaru?.nama ?? tujuan}`} lihat={lihatSaya} />;

  return (
    <>
    <AlurPengajuan judul="Ubah shift" kembali={cegah.mintaTutup} langkah={langkah} keLangkah={setLangkah} lanjut={langkah < 3 ? lanjut : undefined}>
      {langkah < 3 && <section aria-label={langkah === 1 ? 'Tanggal' : 'Detail'} className={cardVariants()}>
        <CardContent className="flex flex-col gap-4">
          {langkah === 1 && <>
            <div aria-label="Tanggal 14 hari" className="flex gap-2 overflow-x-auto pb-1">
              {tanggal14.map((hari) => {
                const iso = tanggalIso(hari);
                const dipilih = tanggal === iso;
                return (
                  <button key={iso} type="button" aria-pressed={dipilih} onClick={() => gantiTanggal(iso)}
                    className={`grid min-w-16 place-items-center rounded-xl px-3 py-2 ${dipilih ? 'bg-brand-yellow text-ink' : 'bg-surface text-ink'}`}>
                    <span className="font-semibold">{hari.getDate()}</span>
                    <span className="text-xs">{new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(hari)}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="text-sm text-steel" onClick={() => setTanggalAcuan((awal) => new Date(awal.getFullYear(), awal.getMonth(), awal.getDate() - 7))}>Sebelumnya</button>
              <button type="button" className="text-sm text-steel" onClick={() => setTanggalAcuan((awal) => new Date(awal.getFullYear(), awal.getMonth(), awal.getDate() + 7))}>Berikutnya</button>
            </div>
            {tanggal && <section aria-label="Jadwal saat ini" className="rounded-xl bg-surface p-4">
              <h2 className="font-semibold text-ink">Jadwal saat ini</h2>
              {konteks.isPending ? <p className="text-sm text-steel">Memuat jadwal…</p> : shiftLama ? <>
                <p className="mt-1 inline-flex rounded-full bg-surface-yellow px-3 py-1 font-semibold text-ink">
                  {shiftLama.kode} · {waktuShift(shiftLama)}
                </p>
                {shiftLama.blok.length >= 2 && <ul className="mt-2 flex flex-col gap-1 text-sm text-steel">
                  {shiftLama.blok.map((b, i) => <li key={`${b.mulai}-${b.selesai}`}>Blok {i + 1} · {b.mulai}–{b.selesai}</li>)}
                </ul>}
              </> : <p className="text-sm text-steel">Belum ada shift kerja pada tanggal ini.</p>}
            </section>}
          </>}
          {langkah === 2 && <>
            <h2 className="text-xl font-semibold text-ink">Pilih shift baru</h2>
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
                <span aria-hidden className={`mt-1 grid size-6 shrink-0 place-items-center rounded-full border ${dipilih ? 'border-yellow-deep bg-brand-yellow' : 'border-stone'}`}>
                  {dipilih && <span className="size-2.5 rounded-full bg-ink" />}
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
          { label: 'Shift lama → Shift baru', nilai: <span>{shiftLama ? namaShift(shiftLama) : '—'} → {shiftBaru ? namaShift(shiftBaru) : '—'}</span> },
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
