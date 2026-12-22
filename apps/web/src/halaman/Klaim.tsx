import { InputUang } from '@/komponen/ui/isian-uang';
import { useMemo, useRef, useState } from 'react';
import { Camera, Eye, Images, PaperPlaneTilt, Receipt } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { FotoStruk } from '../komponen/FotoStruk';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { bulanRun } from '../lib/payroll/hitung';
import { kirimKlaim, muatPengaturanKru, riwayatKlaimSaya } from '../lib/payroll-api';
import type { KategoriKlaim } from '../lib/payroll/pengaturan';
import { useQueryAman } from '../lib/query-aman';
import { jepret, Kamera } from '../lib/wajah/Kamera';
import { kunciBaru } from './pengajuan/bersama';
import {
  akumulasiKlaim,
  KATEGORI_KLAIM,
  LABEL_KATEGORI,
  validasiKlaim,
  type PengajuanKlaim,
} from '../lib/klaim/aturan';

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const LEBAR_STRUK = 1600;
const BATAS_STRUK_BYTES = 10 * 1024 * 1024;

const LABEL_STATUS: Record<PengajuanKlaim['status'], string> = {
  'menunggu-kepala': 'Menunggu kepala',
  'menunggu-hr': 'Menunggu HR',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
};

function hariIni(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}-${String(k.getDate()).padStart(2, '0')}`;
}

function blobKeBase64(blob: Blob): Promise<string> {
  return new Promise((selesai, gagal) => {
    const baca = new FileReader();
    baca.onload = () => {
      const base64 = String(baca.result ?? '').split(',').pop() ?? '';
      if (base64 === '') {
        gagal(new Error('Foto struk gagal dibaca. Pilih foto lain lalu coba lagi.'));
        return;
      }
      selesai(base64);
    };
    baca.onerror = () => gagal(new Error('Foto struk gagal dibaca. Pilih foto lain lalu coba lagi.'));
    baca.readAsDataURL(blob);
  });
}

// Downscale gallery image to max 1600px JPEG via canvas so receipt text stays
// readable while the upload stays light; smaller images keep their own width.
async function kecilkanBerkasStruk(berkas: File): Promise<string> {
  const dataUrl = await new Promise<string>((selesai, gagal) => {
    const baca = new FileReader();
    baca.onload = () => selesai(String(baca.result ?? ''));
    baca.onerror = () => gagal(new Error('Foto struk gagal dibaca. Pilih foto lain lalu coba lagi.'));
    baca.readAsDataURL(berkas);
  });
  if (!dataUrl.startsWith('data:image/')) {
    throw new Error('Foto struk gagal dibaca. Pilih foto lain lalu coba lagi.');
  }
  const img = await new Promise<HTMLImageElement>((selesai, gagal) => {
    const el = new Image();
    el.onload = () => selesai(el);
    el.onerror = () => gagal(new Error('Foto struk tidak bisa dibuka. Pilih foto JPG atau PNG yang jelas.'));
    el.src = dataUrl;
  });
  const wAsli = img.naturalWidth || img.width;
  const hAsli = img.naturalHeight || img.height;
  if (!wAsli || !hAsli) {
    throw new Error('Foto struk tidak bisa dibuka. Pilih foto JPG atau PNG yang jelas.');
  }
  const skala = Math.min(1, LEBAR_STRUK / wAsli);
  const kanvas = document.createElement('canvas');
  kanvas.width = Math.max(1, Math.round(wAsli * skala));
  kanvas.height = Math.max(1, Math.round(hAsli * skala));
  const ctx = kanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Kanvas tidak bisa dibaca di peramban ini.');
  }
  ctx.drawImage(img, 0, 0, kanvas.width, kanvas.height);
  const blob = await new Promise<Blob | null>((selesai) => kanvas.toBlob(selesai, 'image/jpeg', 0.8));
  if (!blob) {
    throw new Error('Foto struk gagal diolah. Pilih foto lain lalu coba lagi.');
  }
  if (blob.size > BATAS_STRUK_BYTES) {
    throw new Error('Ukuran foto struk melebihi 10 MB. Pilih foto yang lebih kecil.');
  }
  return blobKeBase64(blob);
}

// Crew reimbursement proposal: kategori + nominal + receipt photo (camera or
// gallery, 1600px JPEG), live plafon preview, idempotent submit into the
// payroll queue. Kasbon and bonus wait for the next phase.
export function Klaim() {
  const [kategori, setKategori] = useState<KategoriKlaim>('parkir');
  const [nominalTeks, setNominalTeks] = useState('');
  const [tanggal, setTanggal] = useState(hariIni());
  const [struk, setStruk] = useState<{ nama: string; base64: string; mime: string } | null>(null);
  const [motoTerbuka, setMotoTerbuka] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const berkasRef = useRef<HTMLInputElement | null>(null);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  const [lihatStruk, setLihatStruk] = useState<PengajuanKlaim | null>(null);
  // One key per filled form: a retried submit reuses it so the server
  // replays instead of queueing twice. Changing the photo mints a fresh key
  // because the server rejects the same key with a different photo (409).
  const [kunci, setKunci] = useState(() => kunciBaru());

  const pengaturanQ = useQueryAman(['payroll-pengaturan-kru'], muatPengaturanKru);
  const riwayatQ = useQueryAman(['klaim-saya'], riwayatKlaimSaya);
  const riwayat: PengajuanKlaim[] = useMemo(() => riwayatQ.data ?? [], [riwayatQ.data]);

  const nominal = Number(nominalTeks.replace(/[^0-9]/g, '') || 0);
  const bulan = tanggal !== '' ? bulanRun(tanggal) : '';

  const info = useMemo(() => {
    const pengaturan = pengaturanQ.data;
    if (!pengaturan || bulan === '') return null;
    const terpakai = akumulasiKlaim(kategori, bulan, riwayat);
    const valid = validasiKlaim({ kategori, nominal, strukAda: struk !== null, terpakai }, pengaturan.plafonKlaim);
    const plafon = pengaturan.plafonKlaim[kategori] ?? 0;
    return { galat: valid.lolos ? undefined : valid.alasan, plafon, terpakai, sisa: Math.max(0, plafon - terpakai) };
  }, [pengaturanQ.data, kategori, nominal, struk, bulan, riwayat]);

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="judul-halaman text-ink">Klaim</h1>
        <StatusAsync
          status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan klaim."
          cobaLagi={() => pengaturanQ.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }
  const galatKirim = info?.galat;

  const bacaBerkasGambar = async (berkas: File) => {
    setSalah('');
    if (!berkas.type.startsWith('image/')) {
      setSalah('Struk harus berupa foto (JPG atau PNG).');
      return;
    }
    try {
      const base64 = await kecilkanBerkasStruk(berkas);
      const namaAsli = berkas.name.trim() !== '' ? berkas.name.replace(/\.[^.]+$/, '.jpg') : `struk-${tanggal || 'tanpa-tanggal'}.jpg`;
      setStruk({ nama: namaAsli, base64, mime: 'image/jpeg' });
      setMotoTerbuka(false);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto struk gagal dibaca. Pilih foto lain lalu coba lagi.');
    }
  };

  const moto = async () => {
    const video = videoRef.current;
    if (!video) {
      setSalah('Kamera belum siap.');
      return;
    }
    try {
      const { blob } = await jepret(video, LEBAR_STRUK);
      const base64 = await blobKeBase64(blob);
      setStruk({ nama: `struk-${tanggal || 'tanpa-tanggal'}.jpg`, base64, mime: 'image/jpeg' });
      setMotoTerbuka(false);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dibuat.');
    }
  };

  const gantiFoto = () => {
    setStruk(null);
    setKunci(kunciBaru());
  };

  const kirim = async () => {
    if (!struk) return;
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const item = await kirimKlaim({
        tanggal,
        kategori,
        nominal,
        struk: struk.base64,
        struk_nama: struk.nama,
        idempotency_key: kunci,
      });
      setOk(`Klaim ${rp(item.nominal)} terkirim, menunggu kepala. Ikut run ${item.bulan}, dibayar bareng gaji.`);
      setKunci(kunciBaru());
      setNominalTeks('');
      setStruk(null);
      setTerbuka(false);
      void riwayatQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengirim klaim.');
    } finally {
      setSibuk(false);
    }
  };

  const srcPratinjau = struk ? `data:${struk.mime};base64,${struk.base64}` : '';

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Klaim" className={cardVariants({ variant: 'rose' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Receipt size={18} aria-hidden /> {ok !== '' ? 'Langkah 3 dari 3: terkirim' : terbuka ? 'Langkah 2 dari 3: tinjau' : 'Langkah 1 dari 3: isi pengajuan'}
        </p>
        <h1 className="judul-halaman mt-1 text-ink">Klaim</h1>
        {info && (
          <p role="status" className="mt-3 text-sm text-steel">
            Sisa plafon bulan ini: <span className="text-[24px] font-semibold tracking-tight text-ink">{rp(info.sisa)}</span>
            <span> · terpakai {rp(info.terpakai)} dari {rp(info.plafon)}</span>
          </p>
        )}
      </section>

      <p className="text-sm text-steel">
        Struk foto wajib. Klaim ikut run bulan tanggal struknya, dibayar bareng gaji.
      </p>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Form klaim" className={cardVariants()}>
        <CardTitle>Ajukan reimbursement</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Kategori
            <NativeSelect value={kategori} onChange={(e) => setKategori(e.target.value as KategoriKlaim)}>
              {KATEGORI_KLAIM.map((k) => (
                <option key={k} value={k}>{LABEL_KATEGORI[k]}</option>
              ))}
            </NativeSelect>
          </Label>
          <Label>
            Nominal (Rp)
            <InputUang
              value={nominalTeks}
              onValueChange={(n) => setNominalTeks(n === null ? '' : String(n))}
              placeholder="Contoh: 50.000"
            />
          </Label>
          <Label>
            Tanggal struk
            <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor="struk-klaim">Foto struk (wajib)</Label>
            <input
              ref={berkasRef}
              id="struk-klaim"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const berkas = e.target.files?.[0];
                e.target.value = '';
                if (berkas) void bacaBerkasGambar(berkas);
              }}
            />
            {struk ? (
              <div className="flex items-center gap-3">
                <img
                  src={srcPratinjau}
                  alt={`Pratinjau struk ${struk.nama}`}
                  className="size-16 rounded-lg border border-hairline-soft object-cover"
                />
                <p className="flex-1 text-sm text-steel">
                  Struk terpasang: {struk.nama}{' '}
                  <Button variant="link" onClick={gantiFoto}>
                    Ganti
                  </Button>
                </p>
              </div>
            ) : motoTerbuka ? (
              <div className="flex flex-col gap-2">
                <Kamera videoRef={videoRef} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => void moto()}>
                    <Camera size={18} aria-hidden />
                    Jepret struk
                  </Button>
                  <Button variant="outline" onClick={() => berkasRef.current?.click()}>
                    <Images size={18} aria-hidden />
                    Pilih dari galeri
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setMotoTerbuka(true)}>
                  <Camera size={18} aria-hidden />
                  Foto struk
                </Button>
                <Button variant="outline" onClick={() => berkasRef.current?.click()}>
                  <Images size={18} aria-hidden />
                  Pilih dari galeri
                </Button>
              </div>
            )}
          </div>
        </CardContent>
        {info && (
          <p role="status" className="mt-2 flex items-center gap-2 text-sm text-ink">
            <Receipt size={16} aria-hidden />
            Plafon {LABEL_KATEGORI[kategori]} {rp(info.plafon)}/bulan · terpakai {rp(info.terpakai)} · sisa {rp(info.sisa)}
          </p>
        )}
        <div className="mt-3">
          <Button onClick={() => setTerbuka(true)} disabled={!info || galatKirim !== undefined || sibuk}>
            <Eye size={18} aria-hidden />
            Tinjau &amp; kirim
          </Button>
          {(!struk) && (
            <p className="mt-2 text-sm text-steel">Lampirkan foto struk dulu untuk mengaktifkan tombol kirim.</p>
          )}
          {galatKirim !== undefined && galatKirim !== '' && struk && (
            <p className="mt-2 text-sm text-steel">{galatKirim}</p>
          )}
        </div>
      </section>

      <section aria-label="Riwayat klaim" className={cardVariants()}>
        <CardTitle>Riwayat saya</CardTitle>
        <StatusAsync
          status={riwayatQ.isPending ? 'memuat' : riwayatQ.isError ? 'gagal' : 'siap'}
          kosong={riwayat.length === 0}
          salah="Gagal memuat riwayat klaim."
          cobaLagi={() => riwayatQ.refetch()}
          offline={!navigator.onLine}
        >
          {() => (
            <ul className="mt-2 flex flex-col gap-2">
              {riwayat.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-hairline-soft bg-card shadow-panel p-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-medium text-ink">
                      {r.tanggal} · {LABEL_KATEGORI[r.kategori]} · {rp(r.nominal)}
                    </span>
                    {r.adaStruk ? (
                      <div>
                        <Button size="sm" variant="outline" onClick={() => setLihatStruk(r)}>
                          <Receipt size={18} aria-hidden />
                          Lihat struk
                        </Button>
                      </div>
                    ) : (
                      <span className="text-sm text-steel">Tanpa foto struk (klaim lama)</span>
                    )}
                  </div>
                  <span className="flex items-center gap-2">
                    <Badge variant="netral">Run {r.bulan}</Badge>
                    <Badge variant={r.status === 'disetujui' ? 'sukses' : r.status === 'ditolak' ? 'tolak' : 'tunggu'}>{LABEL_STATUS[r.status]}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </StatusAsync>
      </section>

      <LembarBawah terbuka={terbuka} tutup={() => setTerbuka(false)} judul="Kirim klaim?" sibuk={sibuk}>
        <p className="text-sm text-ink">
          {LABEL_KATEGORI[kategori]} · {tanggal} · {rp(nominal)}. Ikut run {bulan !== '' ? bulan : '–'}, dibayar bareng gaji.
        </p>
        {struk && (
          <img
            src={srcPratinjau}
            alt={`Pratinjau struk ${LABEL_KATEGORI[kategori]} tanggal ${tanggal} senilai ${rp(nominal)}`}
            className="mt-3 max-h-48 w-full rounded-2xl border border-hairline-soft object-contain bg-surface"
          />
        )}
        <div className="mt-3 flex gap-2">
          <Button onClick={() => void kirim()} disabled={sibuk}><PaperPlaneTilt size={18} aria-hidden />Kirim</Button>
          <Button variant="outline" onClick={() => setTerbuka(false)} disabled={sibuk}>Batal</Button>
        </div>
      </LembarBawah>

      <LembarBawah
        pusat
        ukuran="lebar"
        tutupLuar={false}
        terbuka={lihatStruk !== null}
        tutup={() => setLihatStruk(null)}
        judul={lihatStruk ? `Struk · ${LABEL_KATEGORI[lihatStruk.kategori]}` : 'Struk'}
      >
        {lihatStruk && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-steel">
              {lihatStruk.tanggal} · {LABEL_KATEGORI[lihatStruk.kategori]} · {rp(lihatStruk.nominal)}
            </p>
            <FotoStruk klaim={lihatStruk} />
          </div>
        )}
      </LembarBawah>
    </div>
  );
}
