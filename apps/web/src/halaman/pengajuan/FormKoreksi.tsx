import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  pesanError,
  type ArahKoreksi,
  type KoreksiAbsenBody,
  type JadwalSayaItem,
  type ProfilResponse,
  type PunchesResponse,
} from '@laksamana/api';
import { CardContent, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { AlurPengajuan, type LangkahPengajuan } from './AlurPengajuan';
import { Terkirim } from './Terkirim';
import { Tinjau } from './Tinjau';
import { PilihFotoKoreksi } from '../../komponen/FotoKoreksi';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { kunciBaru, segarkanRiwayat, tanggalLokalMundur } from './bersama';

export function FormKoreksi() {
  const lokasi = useLocation();
  const navigasi = useNavigate();
  // Prefill from the forgotten clock-out lock (?tanggal=&arah=&blok=): only
  // well-formed values inside the allowed window are accepted.
  const [awal] = useState(() => {
    const cari = new URLSearchParams(lokasi.search);
    const t = cari.get('tanggal') ?? '';
    const a = cari.get('arah');
    const b = Number(cari.get('blok'));
    const sah = /^\d{4}-\d{2}-\d{2}$/.test(t) && t >= tanggalLokalMundur(7) && t <= tanggalLokalMundur(0) && (a === 'MASUK' || a === 'PULANG');
    return sah ? { tanggal: t, arah: a as ArahKoreksi, blok: b === 1 || b === 2 ? b : undefined } : null;
  });
  const [tanggal, setTanggal] = useState(awal?.tanggal ?? '');
  const [arah, setArah] = useState<ArahKoreksi | ''>(awal?.arah ?? '');
  const [jam, setJam] = useState('');
  const [alasan, setAlasan] = useState('');
  const [foto, setFoto] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const langkah = (Number(new URLSearchParams(lokasi.search).get('langkah')) || 1) as LangkahPengajuan;
  const setLangkah = (nomor: LangkahPengajuan) => navigasi({ search: nomor === 1 ? '' : `?langkah=${nomor}` });
  const [terkirim, setTerkirim] = useState(false);
  const [blok, setBlok] = useState<number | undefined>(awal?.blok);
  // Prefilled: land on the detail step (jam + alasan) right away.
  useEffect(() => {
    if (awal && langkah === 1) navigasi({ search: '?langkah=2' }, { replace: true });
  }, []);
  useEffect(() => {
    const kotor = Boolean(tanggal !== (awal?.tanggal ?? "") || arah !== (awal?.arah ?? "") || jam || alasan || foto || blok !== awal?.blok);
    const cegahMuatUlang = (event: BeforeUnloadEvent) => {
      if (!terkirim && kotor) event.preventDefault();
    };
    window.addEventListener('beforeunload', cegahMuatUlang);
    return () => window.removeEventListener('beforeunload', cegahMuatUlang);
  }, [terkirim, tanggal, arah, jam, alasan, blok]);
  const profil = useQueryAman(['profil'], () => klien.get<ProfilResponse>('/hris/me/profile'));
  const today = useToday();
  const maksHari = today.data?.aturan?.koreksiMaksHari ?? 7;
  const maksTanggal = tanggalLokalMundur(0);
  const minTanggal = tanggalLokalMundur(maksHari);
  const jadwalTanggal = useQueryAman(['koreksi-jadwal', tanggal], () =>
    klien.get<JadwalSayaItem[]>(`/hris/me/jadwal?dari=${tanggal}&sampai=${tanggal}`), { enabled: tanggal !== '' },
  );
  const jumlahBlok = jadwalTanggal.data?.[0]?.blok?.length ?? 0;
  const absensi = useQueryAman(['koreksi-punches', tanggal], () =>
    klien.get<PunchesResponse>(`/hris/punches?from=${tanggal}&to=${tanggal}`), { enabled: tanggal !== '' },
  );
  const blokJadwal = jadwalTanggal.data?.[0]?.blok ?? [];
  const blokTampil = Array.from({ length: Math.max(1, jumlahBlok) }, (_, indeks) => indeks + 1);
  useEffect(() => {
    if (langkah >= 2 && (!tanggal || tanggal < minTanggal || tanggal > maksTanggal)) setLangkah(1);
    if (langkah === 3 && (!arah || !jam || !alasan.trim() || !foto || (jumlahBlok >= 2 && blok == null))) setLangkah(1);
  }, [langkah, tanggal, minTanggal, maksTanggal, arah, jam, alasan, foto, jumlahBlok, blok]);
  const gantiTanggal = (nilai: string) => {
    setTanggal(nilai);
    setBlok(undefined);
    setSalah('');
  };
  const lanjut = () => {
    setSalah('');
    if (langkah === 1) {
      if (!tanggal || tanggal < minTanggal || tanggal > maksTanggal) {
        setSalah(`Pilih tanggal maksimal ${maksHari} hari ke belakang.`);
        return;
      }
      setLangkah(2);
      return;
    }
    if (!arah || !jam || !alasan.trim() || !foto || (jumlahBlok >= 2 && blok == null)) {
      setSalah('Isi tanggal, arah, jam, alasan, dan foto bukti.');
      return;
    }
    setLangkah(3);
  };
  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const body: KoreksiAbsenBody = {
        foto, tanggal_kerja: tanggal, arah: arah as ArahKoreksi, jam, alasan: alasan.trim(), idempotency_key: kunciBaru(),
      };
      if (jumlahBlok >= 2 && blok != null) body.blok = blok;
      await klien.post('/hris/tim/koreksi-absen', body);
      setTerkirim(true);
      segarkanRiwayat();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim koreksi.');
    } finally {
      setSibuk(false);
    }
  };
  const tanggalRingkas = tanggal ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(`${tanggal}T00:00:00`)) : '';
  const arahTeks = arah === 'MASUK' ? 'Masuk' : 'Pulang';
  // Discard guard for the back button: clean drafts leave at once, dirty
  // drafts ask inside LembarBawah instead of the browser dialog.
  const kotor = Boolean(tanggal !== (awal?.tanggal ?? "") || arah !== (awal?.arah ?? "") || jam || alasan || foto || blok !== awal?.blok);
  const cegah = useTanyaBuang(true, kotor, sibuk, () => navigasi('/pengajuan'));
  if (terkirim) return <Terkirim ringkasan={`Koreksi absen · ${tanggalRingkas} · ${arahTeks} ${jam}`} />;

  return (
    <>
    <AlurPengajuan judul="Koreksi absen" kembali={cegah.mintaTutup} langkah={langkah} keLangkah={setLangkah} lanjut={langkah < 3 ? lanjut : undefined}>
      {langkah < 3 && <section aria-label={langkah === 1 ? 'Tanggal' : 'Detail'} className={cardVariants()}>
        <CardContent className="flex flex-col gap-4">
          {langkah === 1 && <>
            <p className="rounded-xl bg-surface-yellow p-3 text-sm text-ink">Maksimal {maksHari} hari ke belakang.</p>
            <Label>Tanggal kerja
              <Input type="date" value={tanggal} min={minTanggal} max={maksTanggal} onChange={(e) => gantiTanggal(e.target.value)} />
            </Label>
            {tanggal && <section aria-label="Ringkasan absensi" className="rounded-xl border border-hairline p-4">
              <h2 className="text-ink text-lg font-bold lg:text-xl">Ringkasan absensi</h2>
              <p className="mt-1 text-sm text-steel">{tanggalRingkas}</p>
              <ol className="mt-3 flex flex-col gap-3">
                {blokTampil.map((nomor) => {
                  const ketukan = absensi.data?.ketukan ?? [];
                  const masuk = ketukan.find((item) => item.arah === 'MASUK' && (jumlahBlok < 2 || item.blok === nomor));
                  const pulang = ketukan.find((item) => item.arah === 'PULANG' && (jumlahBlok < 2 || item.blok === nomor));
                  const waktuBlok = blokJadwal[nomor - 1];
                  return <li key={nomor} className="border-l-2 border-hairline pl-3">
                    {jumlahBlok >= 2 && <p className="mb-1 text-xs font-semibold text-steel">Blok {nomor} · {waktuBlok?.mulai}–{waktuBlok?.selesai}</p>}
                    <p className="text-sm text-ink">Masuk · {masuk?.jam ?? '—'}</p>
                    <p className="text-sm text-ink">Pulang · {pulang?.jam ?? '—'}</p>
                    {!masuk && !pulang && <p className="text-xs text-steel">Belum tercatat</p>}
                  </li>;
                })}
              </ol>
            </section>}
          </>}
          {langkah === 2 && <>
            {tanggalRingkas && <p className="rounded-xl bg-surface p-3 text-sm text-ink">Tanggal kerja <span className="font-semibold">{tanggalRingkas}</span></p>}
            <fieldset>
              <legend className="mb-2 font-semibold text-ink">Arah yang dikoreksi</legend>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Arah yang dikoreksi">
                {([{ value: 'MASUK', label: 'Masuk' }, { value: 'PULANG', label: 'Pulang' }] as const).map((opsi) => (
                  <button key={opsi.value} type="button" aria-pressed={arah === opsi.value} onClick={() => setArah(opsi.value)}
                    className={`min-h-12 rounded-xl border px-3 font-medium ${arah === opsi.value ? 'border-yellow-deep bg-surface-yellow text-ink' : 'border-hairline text-ink'}`}>
                    {opsi.label}
                  </button>
                ))}
              </div>
            </fieldset>
            {jumlahBlok >= 2 && <fieldset>
              <legend className="mb-2 font-semibold text-ink">Blok kehadiran</legend>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Blok kehadiran">
                {[1, 2].map((nomor) => <button key={nomor} type="button" aria-pressed={blok === nomor} onClick={() => setBlok(nomor)}
                  className={`min-h-12 rounded-xl border px-3 font-medium ${blok === nomor ? 'border-yellow-deep bg-surface-yellow text-ink' : 'border-hairline text-ink'}`}>
                  Blok {nomor}<span className="block text-sm font-normal">{blokJadwal[nomor - 1]?.mulai}–{blokJadwal[nomor - 1]?.selesai}</span>
                </button>)}
              </div>
            </fieldset>}
            <Label>Jam yang benar<Input type="time" value={jam} onChange={(e) => setJam(e.target.value)} /></Label>
            <Label>Alasan koreksi<Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} placeholder="Misal lupa clock-out, HP mati" /></Label>
            <PilihFotoKoreksi foto={foto} ubah={setFoto} />
          </>}
          {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        </CardContent>
      </section>}
      {langkah === 3 && <Tinjau
        baris={[
          { label: 'Jenis', nilai: 'Koreksi absen' },
          { label: 'Tanggal', nilai: tanggalRingkas },
          { label: 'Arah + Blok', nilai: `${arahTeks}${jumlahBlok >= 2 ? ` · Blok ${blok}` : ''}` },
          { label: 'Jam', nilai: jam },
          { label: 'Alasan', nilai: alasan.trim() },
          { label: 'Foto bukti', nilai: 'Terlampir' },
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
