import { useEffect, useMemo, useRef, useState } from 'react';
import { Receipt } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { getPengaturan } from '../lib/payroll-store/pengaturan';
import { kirimKlaimServer } from '../lib/payroll-api';
import { kunciIdempotenBaru } from '../lib/payroll-store/simpan';
import { useQueryAman } from '../lib/query-aman';
import { jepret, Kamera } from '../lib/wajah/Kamera';
import { SegeraHadir } from './SegeraHadir';
import {
  ajukanKlaim,
  akumulasiKlaim,
  bulanRunKlaim,
  daftarKlaim,
  KATEGORI_KLAIM,
  LABEL_KATEGORI,
  lewatCutOff,
  validasiKlaim,
  type PengajuanKlaim,
} from '../lib/klaim/aturan';

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const LABEL_STATUS: Record<PengajuanKlaim['status'], string> = {
  'menunggu-kepala': 'Menunggu kepala',
  'menunggu-hr': 'Menunggu HR',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
};

type TabJenis = 'klaim' | 'kasbon' | 'bonus';

function hariIni(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}-${String(k.getDate()).padStart(2, '0')}`;
}

// Crew reimbursement proposal: kategori + nominal + receipt photo (camera or
// gallery, IZIN pattern), live plafon preview, idempotent submit into the
// payroll queue. Kasbon and bonus wait for the next phase.
export function Klaim() {
  const [tab, setTab] = useState<TabJenis>('klaim');
  const [kategori, setKategori] = useState('parkir');
  const [nominalTeks, setNominalTeks] = useState('');
  const [tanggal, setTanggal] = useState(hariIni());
  const [catatan, setCatatan] = useState('');
  const [struk, setStruk] = useState<{ nama: string } | null>(null);
  const [motoTerbuka, setMotoTerbuka] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const berkasRef = useRef<HTMLInputElement | null>(null);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  const [riwayat, setRiwayat] = useState<PengajuanKlaim[]>([]);
  // One key per filled form: a retried submit reuses it so the store
  // dedupes instead of queueing twice.
  const [kunci, setKunci] = useState(() => kunciIdempotenBaru());

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());

  const nominal = Number(nominalTeks.replace(/[^0-9]/g, '') || 0);
  const bulan = tanggal !== '' && pengaturanQ.data ? bulanRunKlaim(tanggal, pengaturanQ.data.cutOffTanggal) : '';

  const info = useMemo(() => {
    const pengaturan = pengaturanQ.data;
    if (!pengaturan || bulan === '') return null;
    // Read inside the memo so the history refresh recomputes usage.
    const terpakai = akumulasiKlaim(kategori, bulan, riwayat);
    const valid = validasiKlaim({ kategori, nominal, strukAda: struk !== null, tanggal, terpakai }, pengaturan);
    const plafon = pengaturan.plafonKlaim[kategori as keyof typeof pengaturan.plafonKlaim] ?? 0;
    return { galat: valid.lolos ? undefined : valid.alasan, plafon, terpakai, sisa: Math.max(0, plafon - terpakai) };
  }, [pengaturanQ.data, kategori, nominal, struk, tanggal, bulan, riwayat]);

  const serverAwal = pengaturanQ.data?.sumberData === 'server';

  // Hooks stay above the loading early-return (Rules of Hooks).
  useEffect(() => {
    if (serverAwal) {
      setRiwayat([]);
      return;
    }
    try {
      setRiwayat(daftarKlaim());
    } catch {
      // Local store unreadable: keep the list as is.
    }
  }, [serverAwal]);

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Klaim</h1>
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
  const pengaturan = pengaturanQ.data;
  // Server mode writes through payrollApi and lists only this session's
  // mapped responses (the backend has no list endpoint yet); local mode
  // keeps the exact legacy store behavior.
  const server = serverAwal;
  const ikutBulanDepan = tanggal !== '' && lewatCutOff(tanggal, pengaturan.cutOffTanggal);

  // Client gate: full local rules in local mode; server mode only checks the
  // basics and lets the backend validate plafon/kategori (422 tampil teks).
  const galatKirim = server
    ? (!info || !struk || !(nominal > 0) ? 'Lengkapi kategori, nominal, tanggal, dan foto struk.' : undefined)
    : info?.galat;

  const segarkan = () => {
    if (server) return;
    try {
      setRiwayat(daftarKlaim());
    } catch {
      // Local store unreadable: keep the list as is.
    }
  };

  const bacaBerkasGambar = (berkas: File) => {
    setSalah('');
    if (!berkas.type.startsWith('image/')) {
      setSalah('Struk harus berupa foto (JPG atau PNG).');
      return;
    }
    setStruk({ nama: berkas.name || `struk-${tanggal || 'tanpa-tanggal'}.jpg` });
    setMotoTerbuka(false);
  };

  const moto = async () => {
    const video = videoRef.current;
    if (!video) {
      setSalah('Kamera belum siap.');
      return;
    }
    try {
      await jepret(video);
      setStruk({ nama: `struk-${tanggal || 'tanpa-tanggal'}.jpg` });
      setMotoTerbuka(false);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dibuat.');
    }
  };

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      if (server) {
        const item = await kirimKlaimServer({
          tanggal,
          kategori,
          nominal,
          struk_nama: struk?.nama ?? '',
          idempotency_key: kunci,
        });
        setOk(`Klaim ${rp(item.nominal)} terkirim, menunggu kepala. Ikut run ${item.bulan}, dibayar bareng gaji.`);
        setRiwayat((s) => [...s, item]);
        setKunci(kunciIdempotenBaru());
        setNominalTeks('');
        setCatatan('');
        setStruk(null);
        setTerbuka(false);
        return;
      }
      const item = ajukanKlaim(
        { kategori, nominal, tanggal, strukNama: struk?.nama ?? '', catatan },
        pengaturan,
        { idempotencyKey: kunci },
      );
      setOk(`Klaim ${rp(item.nominal)} terkirim, menunggu kepala. Ikut run ${item.bulan}, dibayar bareng gaji.`);
      setKunci(kunciIdempotenBaru());
      setNominalTeks('');
      setCatatan('');
      setStruk(null);
      setTerbuka(false);
      segarkan();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengirim klaim.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Klaim" className={cardVariants({ variant: 'rose' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Receipt size={18} aria-hidden /> {ok !== '' ? 'Langkah 3 dari 3: terkirim' : terbuka ? 'Langkah 2 dari 3: tinjau' : 'Langkah 1 dari 3: isi pengajuan'}
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Klaim</h1>
        <div role="group" aria-label="Jenis pengajuan" className="mt-3 flex flex-wrap gap-2">
          {(['klaim', 'kasbon', 'bonus'] as TabJenis[]).map((t) => (
            <Button key={t} type="button" size="sm" variant={tab === t ? 'default' : 'outline'}
              aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === 'klaim' ? 'Reimbursement' : t === 'kasbon' ? 'Kasbon' : 'Bonus'}
            </Button>
          ))}
        </div>
        {tab === 'klaim' && info && (
          <p role="status" className="mt-3 text-sm text-steel">
            Sisa plafon bulan ini: <span className="text-[24px] font-semibold tracking-tight text-ink">{rp(info.sisa)}</span>
            <span> · terpakai {rp(info.terpakai)} dari {rp(info.plafon)}</span>
          </p>
        )}
      </section>

      {tab !== 'klaim' ? (
        <SegeraHadir judul={tab === 'kasbon' ? 'Kasbon' : 'Bonus'} />
      ) : (
      <>
      <p className="text-sm text-steel">
        Struk foto wajib. Klaim lewat cut-off tgl {pengaturan.cutOffTanggal} ikut bulan depan, dibayar bareng gaji.
      </p>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Form klaim" className={cardVariants()}>
        <CardTitle>Ajukan reimbursement</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Kategori
            <NativeSelect value={kategori} onChange={(e) => setKategori(e.target.value)}>
              {KATEGORI_KLAIM.map((k) => (
                <option key={k} value={k}>{LABEL_KATEGORI[k]}</option>
              ))}
            </NativeSelect>
          </Label>
          <Label>
            Nominal (Rp)
            <Input
              inputMode="numeric"
              value={nominalTeks}
              onChange={(e) => setNominalTeks(e.target.value)}
              placeholder="Contoh: 50000"
            />
          </Label>
          <Label>
            Tanggal struk
            <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <Label>
            Catatan
            <Textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: bensin antar galon" rows={2} />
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
                if (berkas) bacaBerkasGambar(berkas);
              }}
            />
            {struk ? (
              <p className="flex-1 text-sm text-steel">
                Struk terpasang: {struk.nama}{' '}
                <Button variant="link" onClick={() => setStruk(null)}>
                  Ganti
                </Button>
              </p>
            ) : motoTerbuka ? (
              <div className="flex flex-col gap-2">
                <Kamera videoRef={videoRef} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => void moto()}>
                    Jepret struk
                  </Button>
                  <Button variant="outline" onClick={() => berkasRef.current?.click()}>
                    Pilih dari galeri
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setMotoTerbuka(true)}>
                  Foto struk
                </Button>
                <Button variant="outline" onClick={() => berkasRef.current?.click()}>
                  Pilih dari galeri
                </Button>
              </div>
            )}
          </div>
        </CardContent>
        {info && (
          <p role="status" className="mt-2 flex items-center gap-2 text-sm text-ink">
            <Receipt size={16} aria-hidden />
            Plafon {LABEL_KATEGORI[kategori as keyof typeof LABEL_KATEGORI] ?? kategori} {rp(info.plafon)}/bulan · terpakai {rp(info.terpakai)} · sisa {rp(info.sisa)}
          </p>
        )}
        {ikutBulanDepan && (
          <p className="mt-2 w-fit">
            <Badge variant="netral">Ikut bulan depan (lewat cut-off {pengaturan.cutOffTanggal}), dibayar bareng gaji</Badge>
          </p>
        )}
        <div className="mt-3">
          <Button onClick={() => setTerbuka(true)} disabled={!info || galatKirim !== undefined || sibuk}>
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
        {riwayat.length === 0 ? (
          <p className="mt-2 text-sm text-steel">{server ? 'Belum ada pengajuan sesi ini - kiriman server tampil di sini.' : 'Belum ada pengajuan klaim.'}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {[...riwayat].reverse().map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline-soft bg-card p-4">
                <span className="text-sm font-medium text-ink">
                  {r.tanggal} · {LABEL_KATEGORI[r.kategori]} · {rp(r.nominal)}
                </span>
                <span className="flex items-center gap-2">
                  {lewatCutOff(r.tanggal, pengaturan.cutOffTanggal) && (
                    <Badge variant="netral">Bulan depan</Badge>
                  )}
                  <Badge variant={r.status === 'disetujui' ? 'sukses' : r.status === 'ditolak' ? 'tolak' : 'tunggu'}>{LABEL_STATUS[r.status]}</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <LembarBawah terbuka={terbuka} tutup={() => setTerbuka(false)} judul="Kirim klaim?" sibuk={sibuk}>
        <p className="text-sm text-ink">
          {LABEL_KATEGORI[kategori as keyof typeof LABEL_KATEGORI] ?? kategori} · {tanggal} · {rp(nominal)}. Ikut run {tanggal !== '' ? bulanRunKlaim(tanggal, pengaturan.cutOffTanggal) : '–'}, dibayar bareng gaji.
        </p>
        <div className="mt-3 flex gap-2">
          <Button onClick={() => void kirim()} disabled={sibuk}>Kirim</Button>
          <Button variant="outline" onClick={() => setTerbuka(false)} disabled={sibuk}>Batal</Button>
        </div>
      </LembarBawah>
      </>
      )}
    </div>
  );
}
