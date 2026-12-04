import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowsClockwise, CheckCircle, Plus, SignOut, WarningCircle } from '@phosphor-icons/react';
import {
  pesanError, type JenisKontrak, type Kontrak, type KontrakBaruBody, type KontrakMeta,
} from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { TombolBerkas } from '../../../komponen/TombolBerkas';
import { ApiError, klien } from '../../../lib/api';
import { muatStruktur } from '../../../lib/payroll-api';
import { useQueryAman } from '../../../lib/query-aman';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { IsianBerkas } from './IsianBerkas';
import { KUNCI_KARYAWAN } from './kontrak';
import {
  LABEL_JENIS_KONTRAK, LABEL_KEPUTUSAN, LABEL_STATUS_KONTRAK, hariSesudah, perluKeputusan,
  teksBerakhir, teksPeriode, teksPkwt, teksUkuran,
} from './kontrak-berkas';

// Kontrak tab (HR only): current contract, the three decisions when it is
// ending, the add/edit/cancel forms and the history. The API keeps
// status_kerja / akhir_* in sync, so this tab is the only place those change
// once a person has contract rows.

export const KUNCI_KONTRAK = (userId: string) => ['kelola-kontrak', userId];

type Sheet =
  | { tipe: 'baru'; judul: string; jenis: JenisKontrak; mulai: string }
  | { tipe: 'ubah'; kontrak: Kontrak }
  | { tipe: 'batal'; kontrak: Kontrak };

export interface AwalanKeluar { tanggal: string; alasan: string }

const JENIS_PILIHAN: JenisKontrak[] = ['PROBATION', 'PKWT', 'PKWTT', 'MAGANG'];

function tonKeputusan(k: Kontrak): 'sukses' | 'netral' | 'tolak' {
  return k.keputusan === 'DIAKHIRI' ? 'tolak' : k.keputusan ? 'sukses' : 'netral';
}

function BadgeStatus({ k }: { k: Kontrak }) {
  if (k.sumber === 'profil') return <Badge variant="netral">Dari data profil</Badge>;
  if (k.status === 'DIBATALKAN') return <Badge variant="tolak">{LABEL_STATUS_KONTRAK.DIBATALKAN}</Badge>;
  if (k.keputusan) return <Badge variant={tonKeputusan(k)}>{LABEL_KEPUTUSAN[k.keputusan]}</Badge>;
  return <Badge variant={k.status === 'AKTIF' ? 'sukses' : 'netral'}>{LABEL_STATUS_KONTRAK[k.status]}</Badge>;
}

function SisaWaktu({ k }: { k: Kontrak }) {
  if (k.sisa_hari === null || k.status === 'DIBATALKAN' || k.status === 'SELESAI') return null;
  const dekat = k.sisa_hari <= 30;
  return <Badge variant={k.sisa_hari < 0 ? 'tolak' : dekat ? 'tunggu' : 'netral'}>{teksBerakhir(k.sisa_hari)}</Badge>;
}

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

/** "Desember 2026" from a YYYY-MM-DD date. */
function labelBulan(tanggal: string): string {
  return labelTanggalPanjang(tanggal).split(' ').slice(1).join(' ');
}

export function TabKontrak({ userId, nama, statusKerja, mulaiKeluar }: {
  userId: string;
  nama: string;
  /** Employee status_kerja from the profile; PROBATION enables the new-pokok field. */
  statusKerja?: string | null;
  /** Opens the exit flow with this prefill (alasan KONTRAK_HABIS). */
  mulaiKeluar: (awalan: AwalanKeluar) => void;
}) {
  const qc = useQueryClient();
  const kontrak = useQueryAman(KUNCI_KONTRAK(userId), () =>
    klien.halaman<Kontrak[], KontrakMeta>(`/hris/kelola/karyawan/${userId}/kontrak`));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [kabar, setKabar] = useState<{ teks: string; peringatan: string[] } | null>(null);

  const selesai = (teks: string, peringatan: string[] = []) => {
    setSheet(null);
    setKabar({ teks, peringatan });
    void qc.invalidateQueries({ queryKey: KUNCI_KONTRAK(userId) });
    // Contract writes re-sync status_kerja / akhir_* on the employee.
    void qc.invalidateQueries({ queryKey: KUNCI_KARYAWAN.detail(userId) });
    void qc.invalidateQueries({ queryKey: [...KUNCI_KARYAWAN.daftar] });
  };

  if (kontrak.isPending || kontrak.isError) {
    return <StatusAsync
      status={kontrak.isPending ? 'memuat' : 'gagal'} kosong={false}
      salah={kontrak.error ? pesanError((kontrak.error as { code?: string }).code ?? '', 'Kontrak belum dapat dimuat.') : ''}
      cobaLagi={() => void kontrak.refetch()} offline={!navigator.onLine}
    >{() => null}</StatusAsync>;
  }

  const baris = Array.isArray(kontrak.data.data) ? kontrak.data.data : [];
  const meta = kontrak.data.meta as KontrakMeta | undefined;
  const aktif = baris.find((k) => meta?.aktif_id != null && k.id === meta.aktif_id)
    ?? baris.find((k) => k.status === 'AKTIF') ?? null;
  const lain = baris.filter((k) => k !== aktif);
  const akhirAktif = aktif?.akhir ?? null;

  const bukaLanjutan = (jenis: JenisKontrak, judul: string) => {
    setKabar(null);
    setSheet({ tipe: 'baru', judul, jenis, mulai: akhirAktif ? hariSesudah(akhirAktif) : '' });
  };

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-ink text-lg font-bold lg:text-xl">Kontrak kerja</h2>
      <Button variant="outline" onClick={() => { setKabar(null); setSheet({ tipe: 'baru', judul: 'Tambah kontrak', jenis: 'PKWT', mulai: '' }); }}>
        <Plus aria-hidden size={18} />Tambah kontrak</Button>
    </div>

    {kabar && <div role="status" className="flex flex-col gap-2 rounded-xl border border-hairline bg-white p-4 text-sm">
      <p className="flex items-center gap-2 font-medium text-moss-dark"><CheckCircle aria-hidden size={18} />{kabar.teks}</p>
      {kabar.peringatan.length > 0 && <ul className="flex flex-col gap-1 text-ink">
        {kabar.peringatan.map((p) => <li key={p} className="flex items-start gap-2">
          <WarningCircle aria-hidden size={18} className="mt-0.5 shrink-0 text-yellow-deep" />{p}</li>)}
      </ul>}
    </div>}

    {meta && (meta.pkwt_mendekati_batas || meta.pkwt_lewat_batas) && <div
      role="alert"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm text-ink ${
        meta.pkwt_lewat_batas ? 'border-coral-dark bg-coral-light' : 'border-yellow-deep bg-surface-yellow'}`}
    >
      <WarningCircle aria-hidden size={20} className="mt-0.5 shrink-0" />
      <span>
        <strong className="block">{meta.pkwt_lewat_batas ? 'PKWT melewati batas 5 tahun' : 'PKWT mendekati batas 5 tahun'}</strong>
        {teksPkwt(meta.pkwt_total_hari)}. {meta.pkwt_lewat_batas
          ? 'Pertimbangkan mengangkat karyawan ini sebagai karyawan tetap.'
          : 'Pertimbangkan keputusan sebelum batas tercapai.'}
      </span>
    </div>}

    {aktif === null ? <section aria-label="Kontrak saat ini" className="rounded-xl border border-hairline bg-white p-4 shadow-sm">
      <p className="text-sm text-steel">
        {baris.length === 0
          ? `Belum ada kontrak tercatat untuk ${nama}. Tambah kontrak pertama agar status kerja dan tanggal akhir diatur dari sini.`
          : 'Tidak ada kontrak yang sedang berjalan.'}
      </p>
    </section> : <section aria-label="Kontrak saat ini" className="flex flex-col gap-3 rounded-xl border border-hairline bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-ink">{LABEL_JENIS_KONTRAK[aktif.jenis]}</h3>
        <BadgeStatus k={aktif} />
        <SisaWaktu k={aktif} />
      </div>
      <p className="text-sm text-ink">{teksPeriode(aktif)}</p>
      {meta && aktif.jenis === 'PKWT' && meta.pkwt_total_hari > 0 && <p className="text-sm text-steel">{teksPkwt(meta.pkwt_total_hari)}</p>}
      {aktif.catatan && <p className="break-words text-sm text-steel">{aktif.catatan}</p>}
      {aktif.berkas && <div className="flex flex-wrap items-center gap-2">
        <TombolBerkas berkas={aktif.berkas} label="Lihat berkas kontrak" />
        <span className="text-xs text-steel">{teksUkuran(aktif.berkas.ukuran)}</span>
      </div>}
      {aktif.sumber === 'profil' && <p className="rounded-lg bg-surface px-3 py-2 text-sm text-slate">
        Ini dibaca dari data profil karyawan dan belum punya data kontrak. Tambah kontrak pertama untuk mulai mencatat berkas dan keputusan.</p>}

      {perluKeputusan(aktif) && <div className="flex flex-col gap-2 border-t border-hairline-soft pt-3">
        <p className="text-sm font-medium text-ink">Kontrak ini perlu keputusan.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button onClick={() => bukaLanjutan('PKWT', 'Perpanjang kontrak')}><ArrowsClockwise aria-hidden size={18} />Perpanjang</Button>
          <Button variant="outline" onClick={() => bukaLanjutan('PKWTT', 'Angkat tetap')}>Angkat tetap</Button>
          <Button variant="bahaya" onClick={() => mulaiKeluar({ tanggal: aktif.akhir ?? '', alasan: 'KONTRAK_HABIS' })}>
            <SignOut aria-hidden size={18} />Akhiri</Button>
        </div>
      </div>}

      {aktif.sumber === 'kontrak' && <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => { setKabar(null); setSheet({ tipe: 'ubah', kontrak: aktif }); }}>Ubah</Button>
        <Button variant="bahaya" size="sm" onClick={() => { setKabar(null); setSheet({ tipe: 'batal', kontrak: aktif }); }}>Batalkan kontrak</Button>
      </div>}
    </section>}


    <section aria-label="Riwayat kontrak" className="rounded-xl border border-hairline bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-base font-semibold text-ink">Riwayat kontrak</h3>
      {lain.length === 0 ? <p className="text-sm text-steel">Belum ada kontrak lain.</p> : <ol className="flex flex-col divide-y divide-hairline-soft">
        {lain.map((k, i) => <li key={k.id ?? `profil-${i}`} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-sm text-ink">{LABEL_JENIS_KONTRAK[k.jenis]}</strong>
            <BadgeStatus k={k} />
            {k.status === 'AKAN_DATANG' && <SisaWaktu k={k} />}
          </div>
          <p className="text-sm text-steel">{teksPeriode(k)}</p>
          {k.status === 'DIBATALKAN' && k.alasan_batal && <p className="break-words text-sm text-steel">Alasan batal: {k.alasan_batal}</p>}
          {k.catatan && k.status !== 'DIBATALKAN' && <p className="break-words text-sm text-steel">{k.catatan}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {k.berkas && <TombolBerkas berkas={k.berkas} label="Lihat berkas" />}
            {k.sumber === 'kontrak' && k.status !== 'DIBATALKAN' && <>
              <Button variant="outline" size="sm" onClick={() => { setKabar(null); setSheet({ tipe: 'ubah', kontrak: k }); }}>Ubah</Button>
              <Button variant="bahaya" size="sm" onClick={() => { setKabar(null); setSheet({ tipe: 'batal', kontrak: k }); }}>Batalkan</Button>
            </>}
          </div>
          {k.sumber === 'profil' && <p className="text-xs text-steel">Dibaca dari data profil. Tambah kontrak pertama untuk mencatatnya di sini.</p>}
        </li>)}
      </ol>}
    </section>

    {sheet && (sheet.tipe === 'batal'
      ? <FormBatal key={sheet.kontrak.id} kontrak={sheet.kontrak} tutup={() => setSheet(null)} selesai={selesai} />
      : <FormKontrak
        key={sheet.tipe === 'ubah' ? sheet.kontrak.id : `${sheet.judul}-${sheet.mulai}`}
        userId={userId} sheet={sheet} sedangProbation={statusKerja === 'PROBATION' || aktif?.jenis === 'PROBATION'}
        tutup={() => setSheet(null)} selesai={selesai}
      />)}
  </div>;
}

function FormKontrak({ userId, sheet, sedangProbation, tutup, selesai }: {
  userId: string;
  sedangProbation: boolean;
  sheet: Exclude<Sheet, { tipe: 'batal' }>;
  tutup: () => void;
  selesai: (teks: string, peringatan?: string[]) => void;
}) {
  const ubah = sheet.tipe === 'ubah';
  const awal = ubah
    ? { jenis: sheet.kontrak.jenis, mulai: sheet.kontrak.mulai ?? '', akhir: sheet.kontrak.akhir ?? '', catatan: sheet.kontrak.catatan ?? '' }
    : { jenis: sheet.jenis, mulai: sheet.mulai, akhir: '', catatan: '' };
  const [jenis, setJenis] = useState<JenisKontrak>(awal.jenis);
  const [mulai, setMulai] = useState(awal.mulai);
  const [akhir, setAkhir] = useState(awal.akhir);
  const [catatan, setCatatan] = useState(awal.catatan);
  const [berkas, setBerkas] = useState<File | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [gajiBaru, setGajiBaru] = useState<number | null>(null);
  const tanpaAkhir = jenis === 'PKWTT';
  // New pokok only when HR moves a probation employee onto PKWT/PKWTT.
  const tampilGaji = !ubah && sedangProbation && (jenis === 'PKWT' || jenis === 'PKWTT');
  const pokokSaatIni = useQueryAman(['payroll-struktur', userId], () => muatStruktur(userId), { enabled: tampilGaji });
  const pokokLama = pokokSaatIni.data?.struktur.pokok ?? null;
  const nilaiGaji = gajiBaru ?? pokokLama;
  const gajiBerubah = tampilGaji && gajiBaru !== null && pokokLama !== null && gajiBaru !== pokokLama;
  const kotor = jenis !== awal.jenis || mulai !== awal.mulai || akhir !== awal.akhir
    || catatan !== awal.catatan || berkas !== null || gajiBerubah;
  const penjaga = useTanyaBuang(true, kotor, sibuk, tutup);

  const simpan = async () => {
    if (mulai === '') { setSalah('Isi tanggal mulai.'); return; }
    if (!tanpaAkhir && akhir === '') { setSalah('Isi tanggal akhir. Hanya karyawan tetap yang boleh tanpa tanggal akhir.'); return; }
    if (!tanpaAkhir && akhir < mulai) { setSalah('Tanggal akhir tidak boleh sebelum tanggal mulai.'); return; }
    if (tampilGaji && nilaiGaji !== null && nilaiGaji < 1) { setSalah('Gaji pokok baru minimal Rp1.'); return; }
    setSibuk(true);
    setSalah('');
    try {
      const nilai: Record<string, string> = { mulai, catatan: catatan.trim() };
      if (!tanpaAkhir) nilai.akhir = akhir;
      let hasil: Kontrak;
      if (ubah) {
        const id = sheet.kontrak.id;
        if (berkas) {
          // PHP does not parse multipart on PATCH: POST with _method=PATCH.
          const fd = new FormData();
          Object.entries({ ...nilai, _method: 'PATCH' }).forEach(([k, v]) => fd.append(k, v));
          fd.append('berkas', berkas);
          hasil = await klien.post<Kontrak>(`/hris/kelola/kontrak/${id}`, fd);
        } else {
          hasil = await klien.patch<Kontrak>(`/hris/kelola/kontrak/${id}`, { ...nilai, akhir: tanpaAkhir ? null : akhir });
        }
      } else if (berkas) {
        const fd = new FormData();
        Object.entries({ jenis, ...nilai }).forEach(([k, v]) => fd.append(k, v));
        if (gajiBerubah) fd.append('gaji_baru', String(gajiBaru));
        fd.append('berkas', berkas);
        hasil = await klien.post<Kontrak>(`/hris/kelola/karyawan/${userId}/kontrak`, fd);
      } else {
        const badan: KontrakBaruBody = { jenis, ...nilai } as KontrakBaruBody;
        if (gajiBerubah && gajiBaru !== null) badan.gaji_baru = gajiBaru;
        hasil = await klien.post<Kontrak>(`/hris/kelola/karyawan/${userId}/kontrak`, badan);
      }
      const pesan = ubah ? 'Kontrak diperbarui.' : 'Kontrak ditambahkan.';
      const g = hasil?.gaji_baru;
      selesai(g ? `${pesan} Gaji baru ${rp(g.pokok)} berlaku mulai ${labelTanggalPanjang(g.berlaku_tanggal ?? mulai)}.` : pesan, hasil?.peringatan ?? []);
    } catch (e) {
      // The generic validation_failed text hides why gaji_baru was refused; show the server's own message.
      setSalah(e instanceof ApiError
        ? (gajiBerubah && e.code === 'validation_failed' && e.message ? e.message : pesanError(e.code, e.message))
        : 'Kontrak gagal disimpan. Coba lagi.');
    } finally { setSibuk(false); }
  };

  return <LembarBawah
    pusat ukuran="lebar" terbuka tutup={penjaga.mintaTutup} sibuk={sibuk}
    judul={ubah ? 'Ubah kontrak' : sheet.judul}
    kaki={penjaga.tanya ? undefined : <>
      <Button variant="outline" onClick={penjaga.mintaTutup} disabled={sibuk}>Batal</Button>
      <Button onClick={() => void simpan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan kontrak'}</Button>
    </>}
  >
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {ubah
          ? <p className="text-sm text-ink sm:col-span-2">Jenis: <strong>{LABEL_JENIS_KONTRAK[jenis]}</strong>
            <span className="block text-xs text-steel">Jenis tidak bisa diubah. Batalkan kontrak lalu buat ulang bila salah.</span></p>
          : <Label className="sm:col-span-2">Jenis kontrak
            <NativeSelect value={jenis} onChange={(e) => setJenis(e.target.value as JenisKontrak)}>
              {JENIS_PILIHAN.map((j) => <option key={j} value={j}>{LABEL_JENIS_KONTRAK[j]}</option>)}
            </NativeSelect></Label>}
        <Label>Mulai<Input type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} /></Label>
        {!tanpaAkhir && <Label>Akhir<Input type="date" value={akhir} min={mulai || undefined} onChange={(e) => setAkhir(e.target.value)} /></Label>}
      </div>
      {tanpaAkhir && <p className="text-sm text-steel">Karyawan tetap tidak punya tanggal akhir.</p>}
      {tampilGaji && <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor="gaji-baru">Gaji pokok baru</Label>
        <div className="flex w-full min-w-0 items-center gap-2">
          <span aria-hidden className="text-sm text-steel">Rp</span>
          <Input
            id="gaji-baru" type="text" inputMode="numeric" autoComplete="off" className="w-full min-w-0"
            disabled={pokokLama === null}
            value={nilaiGaji === null ? '' : nilaiGaji.toLocaleString('id-ID')}
            onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); setGajiBaru(d === '' ? 0 : Number(d)); }}
          />
        </div>
        <p className="text-xs text-steel">
          {pokokSaatIni.isError ? 'Gaji pokok saat ini belum dapat dimuat. Kontrak tetap bisa disimpan tanpa perubahan gaji.'
            : mulai ? `Berlaku mulai ${labelTanggalPanjang(mulai)}` : 'Isi tanggal mulai untuk melihat tanggal berlaku.'}
        </p>
        {gajiBerubah && mulai && pokokLama !== null && gajiBaru !== null && <p className="break-words text-xs text-ink">
          {pokokLama === 0
            ? `Belum ada gaji pokok di Struktur gaji. Mulai ${labelTanggalPanjang(mulai)} memakai ${rp(gajiBaru)}.`
            : mulai.slice(8, 10) === '01'
            ? `Bulan ${labelBulan(mulai)}: seluruhnya memakai ${rp(gajiBaru)}.`
            : `Bulan ${labelBulan(mulai)}: dibagi per hari kerja antara ${rp(pokokLama)} dan ${rp(gajiBaru)}.`}
        </p>}
      </div>}
      <Label>Catatan (opsional)<Textarea value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} /></Label>
      <IsianBerkas
        label={ubah && sheet.kontrak.berkas ? 'Ganti berkas (opsional)' : 'Berkas kontrak (opsional)'}
        bantu={ubah && sheet.kontrak.berkas ? `Berkas saat ini: ${sheet.kontrak.berkas.nama}. PDF, JPEG, atau PNG, maksimal 10 MB.` : 'PDF, JPEG, atau PNG, maksimal 10 MB.'}
        onPilih={setBerkas}
      />
      {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {penjaga.tanya && <KonfirmasiBuang lanjut={penjaga.lanjut} buang={penjaga.buang} />}
    </div>
  </LembarBawah>;
}

function FormBatal({ kontrak, tutup, selesai }: {
  kontrak: Kontrak;
  tutup: () => void;
  selesai: (teks: string, peringatan?: string[]) => void;
}) {
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const penjaga = useTanyaBuang(true, alasan.trim() !== '', sibuk, tutup);

  const batalkan = async () => {
    if (alasan.trim() === '') { setSalah('Isi alasan pembatalan.'); return; }
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await klien.post<Kontrak>(`/hris/kelola/kontrak/${kontrak.id}/batal`, { alasan: alasan.trim() });
      selesai('Kontrak dibatalkan.', hasil?.peringatan ?? []);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Kontrak gagal dibatalkan. Coba lagi.');
    } finally { setSibuk(false); }
  };

  return <LembarBawah
    pusat terbuka tutup={penjaga.mintaTutup} sibuk={sibuk} judul="Batalkan kontrak"
    kaki={penjaga.tanya ? undefined : <>
      <Button variant="outline" onClick={penjaga.mintaTutup} disabled={sibuk}>Kembali</Button>
      <Button variant="bahaya" onClick={() => void batalkan()} disabled={sibuk}>{sibuk ? 'Membatalkan…' : 'Ya, batalkan kontrak'}</Button>
    </>}
  >
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink">
        Kontrak {LABEL_JENIS_KONTRAK[kontrak.jenis]} ({teksPeriode(kontrak)}) tetap tampil di riwayat dengan status
        Dibatalkan. Status kerja dan tanggal akhir karyawan ikut disesuaikan.
      </p>
      <Label>Alasan pembatalan <span className="text-destructive">*</span>
        <Textarea value={alasan} maxLength={255} onChange={(e) => setAlasan(e.target.value)} />
      </Label>
      {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {penjaga.tanya && <KonfirmasiBuang lanjut={penjaga.lanjut} buang={penjaga.buang} />}
    </div>
  </LembarBawah>;
}
