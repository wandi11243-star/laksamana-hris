import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { pesanError, type JenisIzin, type PratinjauHariPengajuan, type JenisPengajuan, type KalenderHari, type JadwalSayaItem, type PengajuanBody, type ProfilResponse } from '@laksamana/api';
import { CalendarBlank, CaretRight } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { CardContent, cardVariants } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../lib/api';
import { AlurSaya } from '../../komponen/AlurSaya';
import { StatusAsync } from '../../komponen/StatusAsync';
import { pratinjauLokal, rentangHari, queryPratinjau, type PratinjauJawab, type TahapIzin } from '../kelola/aturan-izin';
import { useJenisIzin } from '../../lib/pengajuan';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { jepret, Kamera } from '../../lib/wajah/Kamera';
import { useSaldo } from '../../komponen/StripSaldo';
import { kekurangan, sisaJadi } from './ringkas-hari';
import { kunciBaru, pratinjauHariPengajuan, segarkanRiwayat, tanggalLokalMundur, useTunda } from './bersama';
import { AlurPengajuan, type LangkahPengajuan } from './AlurPengajuan';
import { Tinjau } from './Tinjau';
import { Terkirim } from './Terkirim';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';

export function FormIzinCuti({ jenis }: { jenis: JenisPengajuan }) {
  const lokasi = useLocation();
  const navigasi = useNavigate();
  const saldo = useSaldo();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [alasan, setAlasan] = useState('');
  const [izinJenisId, setIzinJenisId] = useState('');
  const [lampiran, setLampiran] = useState<{ base64: string; nama: string; mime: string } | null>(null);
  const berkasRef = useRef<HTMLInputElement | null>(null);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [motoTerbuka, setMotoTerbuka] = useState(false);
  const validTanggal = Boolean(dari) && (sampai === '' || sampai >= dari);
  const jenisIzinQ = useJenisIzin(jenis === 'IZIN');
  const today = useToday({ enabled: jenis === 'IZIN' });
  const izinTerpilih = (jenisIzinQ.data ?? []).find((j) => j.id === izinJenisId) ?? null;
  const wajibBukti = jenis === 'IZIN' && (izinTerpilih?.wajib_bukti ?? true);
  // Allow gallery selection when bukti_galeri is true (or absent on old servers);
  // explicit false restricts proof upload to live camera capture.
  const bolehGaleri = izinTerpilih ? izinTerpilih.bukti_galeri !== false : true;
  const koreksiMaksHari = today.data?.aturan?.koreksiMaksHari;
  const minTanggalMundur = jenis === 'IZIN' && izinTerpilih?.mundur_koreksi && typeof koreksiMaksHari === 'number'
    ? tanggalLokalMundur(koreksiMaksHari)
    : null;
  const tanpaKepala = jenis === 'IZIN' && Boolean(izinTerpilih?.tanpa_kepala);
  const buktiRahasia = jenis === 'IZIN' && Boolean(izinTerpilih?.bukti_rahasia);
  const validDetail = Boolean(alasan.trim()) && (jenis !== 'IZIN' || izinTerpilih !== null) && (!wajibBukti || lampiran !== null);
  // One tap fills the reason with the kind's name, without overwriting a typed one.
  const pilihJenisIzin = (j: JenisIzin) => {
    if (alasan.trim() === '' || alasan === izinTerpilih?.nama) setAlasan(j.nama);
    setIzinJenisId(j.id);
  };
  const langkah = (Number(new URLSearchParams(lokasi.search).get('langkah')) || 1) as LangkahPengajuan;
  const setLangkah = (nomor: LangkahPengajuan) => {
    const q = new URLSearchParams(lokasi.search);
    if (nomor === 1) q.delete('langkah'); else q.set('langkah', String(nomor));
    navigasi({ search: q.toString() ? `?${q}` : '' });
  };
  useEffect(() => {
    if ((langkah >= 2 && !validTanggal) || (langkah === 3 && !validDetail)) setLangkah(1);
  }, [langkah, validTanggal, validDetail]);
  const [terkirim, setTerkirim] = useState(false);
  useEffect(() => {
    const kotor = Boolean(dari || sampai || alasan || lampiran);
    const cegahMuatUlang = (event: BeforeUnloadEvent) => {
      if (!terkirim && kotor) event.preventDefault();
    };
    window.addEventListener('beforeunload', cegahMuatUlang);
    return () => window.removeEventListener('beforeunload', cegahMuatUlang);
  }, [terkirim, dari, sampai, alasan, lampiran]);
  const profil = useQueryAman(['profil'], () => klien.get<ProfilResponse>('/hris/me/profile'));
  const [bulan, setBulan] = useState(() => {
    const hari = new Date();
    return new Date(hari.getFullYear(), hari.getMonth(), 1);
  });
  const awalBulan = `${bulan.getFullYear()}-${String(bulan.getMonth() + 1).padStart(2, '0')}-01`;
  const tanggalAkhirBulan = new Date(bulan.getFullYear(), bulan.getMonth() + 1, 0).getDate();
  const akhirBulan = `${bulan.getFullYear()}-${String(bulan.getMonth() + 1).padStart(2, '0')}-${String(tanggalAkhirBulan).padStart(2, '0')}`;
  const kalender = useQueryAman(['cuti-kalender', awalBulan], () =>
    klien.get<KalenderHari[]>(`/hris/calendar?dari=${awalBulan}&sampai=${akhirBulan}`), { enabled: jenis === 'CUTI' || jenis === 'PH' || jenis === 'IZIN' },
  );
  const jadwal = useQueryAman(['cuti-jadwal', awalBulan], () =>
    klien.get<JadwalSayaItem[]>(`/hris/me/jadwal?dari=${awalBulan}&sampai=${akhirBulan}`), { enabled: jenis === 'CUTI' || jenis === 'PH' || jenis === 'IZIN' },
  );
  const liburNasional = (kalender.data ?? []).filter((hari) => hari.jenis === 'NASIONAL');
  // The server owns the day count: it skips this person's roster OFF days and
  // calendar holidays only for office divisions, so no local guess is made.
  const dariTunda = useTunda(dari, 300);
  const sampaiTunda = useTunda(sampai, 300);
  const menghitung = dari !== dariTunda || sampai !== sampaiTunda;
  const bisaEstimasi = dariTunda !== '' && (sampaiTunda === '' || sampaiTunda >= dariTunda);
  const estimasiQ = useQueryAman(
    ['pengajuan-pratinjau-hari', jenis, dariTunda, sampaiTunda],
    () => pratinjauHariPengajuan(jenis, dariTunda, sampaiTunda),
    { enabled: bisaEstimasi && validTanggal },
  );
  // A stale answer never shows: the query key carries the debounced dates.
  const estimasi = !menghitung && estimasiQ.data ? estimasiQ.data : null;
  const estimasiMemuat = dari !== '' && validTanggal && (menghitung || estimasiQ.isPending);
  const estimasiGagal = !menghitung && estimasiQ.isError;
  const bersaldo = jenis === 'CUTI' || jenis === 'PH';
  const saldoKurang = bersaldo && estimasi !== null && !estimasi.cukup;
  const pesanKurang = estimasi !== null && saldoKurang
    ? `Saldo ${jenis === 'PH' ? 'PH' : 'cuti'} kurang ${kekurangan(estimasi)} hari untuk tanggal ini. Kurangi tanggal yang dipilih.`
    : '';
  // Only used by the local approval-path fallback when the network fails.
  const hariKira = estimasi?.hari_saldo ?? rentangHari(dari, sampai || dari);
  const statusKerja = profil.data?.status_kerja?.toUpperCase();
  const cutiKosongProbation = jenis === 'CUTI' && saldo.data?.CUTI.saldo === 0 && statusKerja === 'PROBATION';
  // Approval path for the applicant's own division; local default only when
  // the network fails.
  const divisiId = profil.data?.divisi?.id ?? '';
  const pratinjau = useQueryAman(['izin-pratinjau', divisiId, jenis, dari, sampai], async (): Promise<TahapIzin[]> => {
    try {
      const jawab = await klien.get<PratinjauJawab>(queryPratinjau(divisiId, jenis, dari, sampai || dari));
      if (Array.isArray(jawab.tahapan) && jawab.tahapan.length > 0) return jawab.tahapan;
    } catch {
      // Network error: fall back to the local default.
    }
    return pratinjauLokal(jenis, hariKira);
  }, { enabled: dari !== '' });
  const tahapanTampil: TahapIzin[] = (() => {
    const asal = pratinjau.data ?? [];
    if (!tanpaKepala) return asal;
    const tanpaAtasan = asal.filter((t) => t.peran !== 'KEPALA_DIVISI' && t.peran !== 'ATASAN_LANGSUNG');
    if (tanpaAtasan.length > 0) return tanpaAtasan.map((t, i) => ({ ...t, urutan: i + 1 }));
    return [{ urutan: 1, peran: 'HR', aturan: 'SATU_CUKUP', min_hari: null }];
  })();
  const offsetAwal = (new Date(bulan.getFullYear(), bulan.getMonth(), 1).getDay() + 6) % 7;
  const gridBulan = Array.from({ length: 42 }, (_, indeks) => new Date(bulan.getFullYear(), bulan.getMonth(), indeks - offsetAwal + 1));
  const namaBulan = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(bulan);
  const pilihTanggal = (tanggal: string) => {
    if (dari === '' || sampai !== '') {
      setDari(tanggal);
      setSampai('');
    } else if (tanggal < dari) {
      setDari(tanggal);
    } else {
      setSampai(tanggal);
    }
  };

  const sisaTinjau = (est: typeof estimasi): string => {
    if (est === null) return estimasiMemuat ? 'Menghitung…' : 'Perkiraan tidak tersedia';
    const sisa = sisaJadi(est);
    return sisa === null ? 'Perkiraan tidak tersedia' : `${sisa} hari`;
  };

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const body: PengajuanBody = { jenis, dari, alasan: alasan.trim(), idempotency_key: kunciBaru() };
      if (jenis === 'IZIN') body.izin_jenis_id = izinJenisId;
      if (sampai !== '') body.sampai = sampai;
      if (lampiran) {
        body.lampiran = lampiran.base64;
        body.lampiran_nama = lampiran.nama;
      }
      await klien.post('/hris/requests', body);
      setTerkirim(true);
      segarkanRiwayat();
      void saldo.refetch();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'terlalu_lama') {
        const maks = typeof e.details?.maks_hari === 'number' ? e.details.maks_hari : null;
        setSalah(
          e.message !== ''
            ? e.message
            : maks !== null
              ? `Pengajuan izin maksimal ${maks} hari ke belakang. Hubungi HR untuk tanggal yang lebih lama.`
              : pesanError(e.code, e.message),
        );
      } else {
        setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim pengajuan.');
      }
    } finally {
      setSibuk(false);
    }
  };

  const lanjut = () => {
    setSalah('');
    if (langkah === 1) {
      if (!dari || (sampai !== '' && sampai < dari)) {
        setSalah('Pilih tanggal mulai dan rentang tanggal yang benar.');
        return;
      }
      if (saldoKurang) {
        setSalah(pesanKurang);
        return;
      }
      setLangkah(2);
      return;
    }
    if (!alasan.trim()) {
      setSalah('Isi tanggal mulai dan alasan.');
      return;
    }
    if (jenis === 'IZIN' && !izinTerpilih) {
      setSalah('Pilih jenis izin dulu.');
      return;
    }
    if (wajibBukti && !lampiran) {
      setSalah(`Izin ${izinTerpilih?.nama ?? ''} wajib melampirkan bukti foto.`);
      return;
    }
    setLangkah(3);
  };

  const tanggalRingkas = (tanggal: string) => tanggal
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(`${tanggal}T00:00:00`))
    : 'Pilih tanggal';
  const judul = jenis === 'IZIN' ? 'Izin tidak masuk' : jenis === 'PH' ? 'Libur pengganti / PH' : 'Cuti';
  const ringkasanTanggal = `${tanggalRingkas(dari)}${sampai && sampai !== dari ? ` – ${tanggalRingkas(sampai)}` : ''}`;
  // Discard guard for the back button: clean drafts leave at once, dirty
  // drafts ask inside LembarBawah instead of the browser dialog.
  const kotor = Boolean(dari || sampai || alasan || lampiran);
  const cegah = useTanyaBuang(true, kotor, false, () => navigasi('/pengajuan'));
  if (terkirim) return <Terkirim ringkasan={`${judul} · ${ringkasanTanggal} · ${alasan.trim()}`} />;

  // Backend contract: lampiran base64 must stay within the server limit.
  const BATAS_LAMPIRAN = 14000000;

  const bacaBerkasGambar = (berkas: File) => {
    setSalah('');
    if (!berkas.type.startsWith('image/')) {
      setSalah('Bukti harus berupa foto (JPG atau PNG).');
      return;
    }
    const baca = new FileReader();
    baca.onload = () => {
      const base64 = String(baca.result ?? '').split(',').pop() ?? '';
      if (base64 === '' || base64.length > BATAS_LAMPIRAN) {
        setSalah('Ukuran foto melebihi batas. Pilih foto yang lebih kecil.');
        return;
      }
      const mime = berkas.type === 'image/png' ? 'image/png' : 'image/jpeg';
      setLampiran({ base64, nama: berkas.name || `bukti-${dari || 'tanpa-tanggal'}.jpg`, mime });
      setMotoTerbuka(false);
    };
    baca.onerror = () => setSalah('Foto gagal dibaca.');
    baca.readAsDataURL(berkas);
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
      setLampiran({ base64, nama: `bukti-${dari || 'tanpa-tanggal'}.jpg`, mime: 'image/jpeg' });
      setMotoTerbuka(false);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dibuat.');
    }
  };

  return (
    <>
    <AlurPengajuan
      judul={judul}
      kembali={cegah.mintaTutup}
      langkah={langkah}
      keLangkah={setLangkah}
      lanjut={langkah < 3 ? lanjut : undefined}
    >
      {langkah < 3 && <section aria-label={langkah === 1 ? 'Tanggal' : 'Detail'} className={cardVariants()}>
      <CardContent className="flex flex-col gap-3">
        {langkah === 1 && <>
        {cutiKosongProbation && (
          <div role="note" className="rounded-xl border border-hairline bg-surface p-3 text-[13px] text-steel">
            Jatah cuti mulai bertambah setelah lulus probation.
          </div>
        )}
        {(jenis === 'IZIN' || jenis === 'CUTI' || jenis === 'PH') && (
          <section aria-label="Kalender tanggal pengajuan" className="rounded-2xl border border-hairline p-3">
            <div className="mb-3 flex items-center justify-between">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Bulan sebelumnya"
                onClick={() => setBulan((nilai) => new Date(nilai.getFullYear(), nilai.getMonth() - 1, 1))}
              >
                ‹
              </Button>
              <h2 className="font-semibold capitalize text-ink">{namaBulan}</h2>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Bulan berikutnya"
                onClick={() => setBulan((nilai) => new Date(nilai.getFullYear(), nilai.getMonth() + 1, 1))}
              >
                ›
              </Button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((hari) => <span key={hari} className="py-1 text-xs text-steel">{hari}</span>)}
              {gridBulan.map((hari) => {
                const tanggal = `${hari.getFullYear()}-${String(hari.getMonth() + 1).padStart(2, '0')}-${String(hari.getDate()).padStart(2, '0')}`;
                const dalamBulan = hari.getMonth() === bulan.getMonth();
                const diLuarBatasMundur = minTanggalMundur !== null && tanggal < minTanggalMundur;
                const dalamRentang = dari !== '' && tanggal >= dari && (sampai === '' ? tanggal === dari : tanggal <= sampai);
                const nasional = liburNasional.some((item) => item.tanggal === tanggal);
                const libur = (jadwal.data ?? []).some((item) => item.tanggal === tanggal && item.libur);
                const nonKerja = libur || nasional;
                return (
                  <button key={tanggal} type="button" disabled={!dalamBulan || diLuarBatasMundur} aria-pressed={dalamRentang}
                    aria-label={`${hari.getDate()} ${namaBulan}${nasional ? ', libur nasional' : ''}${libur ? ', hari libur' : ''}`}
                    onClick={() => pilihTanggal(tanggal)}
                    className={`relative grid min-h-10 place-items-center rounded-full text-sm ${dalamRentang ? 'bg-brand-yellow font-semibold text-ink' : nonKerja ? 'text-muted' : 'text-ink'} ${!dalamBulan || diLuarBatasMundur ? 'text-muted opacity-50' : ''}`}
                  >
                    {hari.getDate()}
                    {(nasional || libur) && <span aria-hidden className={`absolute bottom-1 size-1.5 rounded-full ${nasional ? 'bg-coral-dark' : 'bg-steel'}`} />}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-steel">
              <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-coral-dark" />Libur nasional</span>
              <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-steel" />Hari libur</span>
            </div>
            {minTanggalMundur !== null && koreksiMaksHari != null && (
              <p className="mt-2 text-xs text-steel">Tanggal lewat maksimal {koreksiMaksHari} hari ke belakang.</p>
            )}
          </section>
        )}
        {(jenis === 'IZIN' || jenis === 'CUTI' || jenis === 'PH') && dari !== '' && (
          <div className="flex items-center gap-3 rounded-xl border border-hairline bg-canvas px-4 py-3">
            <CalendarBlank size={24} aria-hidden />
            <p className="flex-1 font-semibold text-ink">{tanggalRingkas(dari)}{sampai && sampai !== dari ? ` – ${tanggalRingkas(sampai)}` : ''}</p>
            <CaretRight size={20} className="text-steel" aria-hidden />
          </div>
        )}
        {(jenis === 'IZIN' || jenis === 'CUTI' || jenis === 'PH') && dari !== '' && (
          <RingkasanHari
            jenis={jenis}
            memuat={estimasiMemuat}
            gagal={estimasiGagal}
            estimasi={estimasi}
            pesanKurang={pesanKurang}
            liburNasional={liburNasional.map((hari) => hari.nama)}
            cobaLagi={() => void estimasiQ.refetch()}
          />
        )}
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        </>}
        {langkah === 2 && <>
        {jenis === 'IZIN' && (
          <StatusAsync
            status={jenisIzinQ.isPending ? 'memuat' : jenisIzinQ.isError ? 'gagal' : 'siap'}
            kosong={(jenisIzinQ.data ?? []).length === 0}
            salah="Gagal memuat jenis izin."
            cobaLagi={() => jenisIzinQ.refetch()}
            offline={!navigator.onLine}
          >
            {() => (
              <div className="flex flex-col gap-2">
                <div role="group" aria-label="Pilih jenis izin" className="flex flex-wrap gap-2">
                  {(jenisIzinQ.data ?? []).map((j) => (
                    <Button key={j.id} type="button" size="sm" variant={izinJenisId === j.id ? 'default' : 'outline'}
                      aria-pressed={izinJenisId === j.id} onClick={() => pilihJenisIzin(j)}>
                      {j.nama}
                    </Button>
                  ))}
                </div>
                {izinTerpilih && (
                  <p className="text-sm text-steel">
                    {izinTerpilih.dibayar
                      ? izinTerpilih.batas_dibayar_hari != null && izinTerpilih.batas_dibayar_hari > 0
                        ? `Izin ini dibayar sampai ${izinTerpilih.batas_dibayar_hari} hari per bulan.`
                        : 'Izin ini tetap dibayar.'
                      : 'Izin ini tidak dibayar, gaji hari itu dipotong.'}
                  </p>
                )}
              </div>
            )}
          </StatusAsync>
        )}
        <Label>
          {jenis === 'IZIN' ? 'Alasan tidak masuk' : 'Alasan'}
          <Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} />
        </Label>
        {jenis === 'IZIN' && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="bukti-izin">Bukti foto ({wajibBukti ? 'wajib' : 'opsional'})</Label>
            {buktiRahasia && (
              <p className="text-xs text-steel">Bukti hanya dilihat HR.</p>
            )}
            <input
              ref={berkasRef}
              id="bukti-izin"
              type="file"
              accept="image/*"
              capture={bolehGaleri ? undefined : 'environment'}
              className="sr-only"
              onChange={(e) => {
                const berkas = e.target.files?.[0];
                e.target.value = '';
                if (berkas) bacaBerkasGambar(berkas);
              }}
            />
            {lampiran ? (
              <div className="flex items-center gap-3">
                <img
                  src={`data:${lampiran.mime};base64,${lampiran.base64}`}
                  alt={lampiran.nama}
                  className="size-16 rounded-lg object-cover"
                />
                <p className="flex-1 text-sm text-steel">
                  Bukti terpasang: {lampiran.nama}{' '}
                  <Button variant="link" onClick={() => setLampiran(null)}>
                    Ganti
                  </Button>
                </p>
              </div>
            ) : motoTerbuka ? (
              <div className="flex flex-col gap-2">
                <Kamera videoRef={videoRef} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => void moto()}>
                    Jepret bukti
                  </Button>
                  {bolehGaleri && (
                    <Button variant="outline" onClick={() => berkasRef.current?.click()}>
                      Pilih dari galeri
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setMotoTerbuka(true)}>
                  Ambil foto
                </Button>
                {bolehGaleri && (
                  <Button variant="outline" onClick={() => berkasRef.current?.click()}>
                    Pilih dari galeri
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        </>}
      </CardContent>
    </section>
      }
      {langkah === 3 && <>
      <Tinjau
        baris={[
          { label: 'Jenis', nilai: judul },
          { label: 'Tanggal', nilai: `${ringkasanTanggal}${estimasi && bersaldo ? ` · ${estimasi.hari_saldo} hari dipotong` : ''}` },
          { label: 'Alasan', nilai: alasan.trim() },
          ...(jenis === 'IZIN'
            ? [{
                label: 'Bukti foto',
                nilai: lampiran && (
                  <img
                    src={`data:${lampiran.mime};base64,${lampiran.base64}`}
                    alt={lampiran.nama}
                    className="size-16 rounded-lg object-cover"
                  />
                ),
              }]
            : []),
          ...(jenis === 'CUTI' ? [{
            label: 'Saldo setelah diajukan',
            nilai: saldo.data
              ? `${sisaTinjau(estimasi)}${cutiKosongProbation ? ' (jatah mulai bertambah setelah lulus probation)' : ''}`
              : 'Memuat saldo…',
          }] : []),
          ...(jenis === 'PH' ? [{
            label: 'Saldo setelah diajukan',
            nilai: saldo.data ? sisaTinjau(estimasi) : 'Memuat saldo…',
          }] : []),
        ]}
        pemutus={profil.data?.pemutus}
        pemutusTeks={tanpaKepala ? 'Diputus oleh HR' : undefined}
        catatanKirim={tanpaKepala ? 'Pengajuan ini langsung diputus HR.' : undefined}
        kirim={kirim}
        sibuk={sibuk}
        salah={salah || pesanKurang}
        terkunci={saldoKurang}
      />
      <section aria-label="Jalur persetujuan" className={cardVariants()}>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink">Jalur persetujuan</h2>
          {pratinjau.isPending ? (
            <StatusAsync status="memuat" kosong={false} salah="" cobaLagi={() => void pratinjau.refetch()} offline={false}>
              {() => null}
            </StatusAsync>
          ) : (
            <AlurSaya tahapan={tahapanTampil} ringkas />
          )}
        </CardContent>
      </section>
      </>}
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


function RingkasanHari({ jenis, memuat, gagal, estimasi, pesanKurang, liburNasional, cobaLagi }: {
  jenis: JenisPengajuan;
  memuat: boolean;
  gagal: boolean;
  estimasi: PratinjauHariPengajuan | null;
  pesanKurang: string;
  liburNasional: string[];
  cobaLagi: () => void;
}) {
  const bersaldo = jenis === 'CUTI' || jenis === 'PH';
  const namaSaldo = jenis === 'PH' ? 'PH' : 'cuti';
  const tanggalPendek = (tanggal: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(`${tanggal}T00:00:00`));
  return (
    <div className="rounded-xl bg-surface-yellow p-3" role="status" aria-live="polite">
      {memuat && <p className="text-sm text-steel">Menghitung hari…</p>}
      {!memuat && gagal && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm text-steel">Perkiraan hari belum tersedia. Pengajuan tetap bisa dikirim, server yang memeriksa saldo.</p>
          <Button type="button" variant="link" onClick={cobaLagi}>Coba lagi</Button>
        </div>
      )}
      {!memuat && estimasi && !bersaldo && <p className="font-semibold text-ink">{estimasi.hari} hari tidak masuk</p>}
      {!memuat && estimasi && bersaldo && (
        <>
          <p className="font-semibold text-ink">{estimasi.hari_saldo} hari dipotong dari saldo {namaSaldo}</p>
          {estimasi.hari_saldo === 0 && (
            <p className="mt-1 text-sm text-steel">Semua tanggal yang kamu pilih sudah hari libur, jadi tidak ada saldo yang terpakai.</p>
          )}
          {estimasi.tanggal_libur.length > 0 && (
            <p className="mt-1 text-sm text-steel">Tidak dipotong (hari libur): {estimasi.tanggal_libur.map(tanggalPendek).join(', ')}</p>
          )}
          {estimasi.cukup && estimasi.saldo !== null && <p className="text-sm text-steel">Sisa jadi {sisaJadi(estimasi)} hari</p>}
          {!estimasi.cukup && <p className="mt-1 text-sm font-medium text-coral-dark">{pesanKurang}</p>}
        </>
      )}
      {liburNasional.length > 0 && <p className="mt-1 text-xs text-steel">Libur nasional bulan ini: {liburNasional.join(', ')}</p>}
    </div>
  );
}
