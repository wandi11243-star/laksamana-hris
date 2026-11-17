import { useMemo, useState } from 'react';
import { Clock, Eye, PaperPlaneTilt } from '@phosphor-icons/react';
import type { KalenderHari } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { bulanRun, overtimeLeave, tarifLemburFlat } from '../lib/payroll/hitung';
import { kirimLembur, muatPengaturanKru, riwayatLemburSaya } from '../lib/payroll-api';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { akhirBulan } from '../lib/tanggal-wib';
import {
  hitungJamLembur,
  jamLemburAktif,
  tanggalMerahDariKalender,
  validasiLembur,
  type PengajuanLembur,
} from '../lib/lembur/aturan';
import { kunciBaru } from './pengajuan/bersama';

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const LABEL_STATUS: Record<PengajuanLembur['status'], string> = {
  'menunggu-kepala': 'Menunggu kepala',
  'menunggu-hr': 'Menunggu HR',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
};

function hariIni(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}-${String(k.getDate()).padStart(2, '0')}`;
}

// Crew overtime proposal: date + start–end + reason, live pay preview,
// idempotent submit. Pre-approval happens in person with the head; the form
// records that it exists (checkbox).
export function Lembur() {
  const [tanggal, setTanggal] = useState(hariIni());
  const [mulai, setMulai] = useState('18:00');
  const [selesai, setSelesai] = useState('20:00');
  const [alasan, setAlasan] = useState('');
  const [praSetuju, setPraSetuju] = useState(false);
  const [dispensasi, setDispensasi] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  // One key per filled form: a retried submit reuses it so the server
  // replays instead of queueing twice.
  const [kunci, setKunci] = useState(() => kunciBaru());

  const pengaturanQ = useQueryAman(['payroll-pengaturan-kru'], muatPengaturanKru);
  const riwayatQ = useQueryAman(['lembur-saya'], riwayatLemburSaya);
  // Calendar rows (national and company) for the red-date gate, so a red date is flagged before
  // sending. A failed lookup is surfaced as a notice; the server still refuses red dates.
  const bulanTanggal = tanggal.slice(0, 7);
  const kalenderQ = useQueryAman(
    ['lembur-kalender-kru', bulanTanggal],
    async (): Promise<KalenderHari[]> => {
      const jawab = await klien.get<KalenderHari[]>(`/hris/calendar?dari=${bulanTanggal}-01&sampai=${akhirBulan(bulanTanggal)}`);
      return Array.isArray(jawab) ? jawab : [];
    },
    { enabled: /^\d{4}-\d{2}$/.test(bulanTanggal) },
  );

  const merahKalender = useMemo(() => tanggalMerahDariKalender(kalenderQ.data ?? []), [kalenderQ.data]);
  const tanggalMerah = tanggal !== '' && merahKalender.has(tanggal);

  const info = useMemo(() => {
    const pengaturan = pengaturanQ.data;
    if (!pengaturan) return null;
    const jam = hitungJamLembur(mulai, selesai);
    const rupiah = tarifLemburFlat(jam, pengaturan.tarifLemburJam);
    const aktifJam = jamLemburAktif(riwayatQ.data ?? [], pengaturan.overtimeLeaveBerlakuBulan, hariIni().slice(0, 7)) + jam;
    const off = overtimeLeave(aktifJam, pengaturan.overtimeLeaveJam);
    const valid = validasiLembur({ mulai, selesai, praSetuju, tanggalMerah, dispensasi }, pengaturan.maksLemburJamHari);
    return { jam, rupiah, aktifJam, off, galat: alasan.trim() === '' ? 'Isi alasan lembur.' : valid.ditolakAlasan };
  }, [pengaturanQ.data, riwayatQ.data, mulai, selesai, praSetuju, alasan, tanggalMerah, dispensasi]);

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Lembur</h1>
        <StatusAsync
          status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan lembur."
          cobaLagi={() => pengaturanQ.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }
  const pengaturan = pengaturanQ.data;
  const galatKirim = info?.galat;
  const bulanRunInfo = tanggal !== '' ? bulanRun(tanggal) : '–';
  const riwayat: PengajuanLembur[] = riwayatQ.data ?? [];

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const item = await kirimLembur({
        tanggal,
        mulai,
        selesai,
        alasan: alasan.trim(),
        pra_setuju: praSetuju,
        ...(tanggalMerah ? { dispensasi } : {}),
        idempotency_key: kunci,
      });
      setOk(`Lembur ${item.jam} jam terkirim, menunggu kepala. Ikut run ${item.bulan}.`);
      setKunci(kunciBaru());
      setAlasan('');
      setPraSetuju(false);
      setDispensasi(false);
      setTerbuka(false);
      void riwayatQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal mengirim lembur.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Lembur" className={cardVariants({ variant: 'kuning' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Clock size={18} aria-hidden /> {ok !== '' ? 'Langkah 3 dari 3: terkirim' : terbuka ? 'Langkah 2 dari 3: tinjau' : 'Langkah 1 dari 3: isi pengajuan'}
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Lembur</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Tarif flat {rp(pengaturan.tarifLemburJam)}/jam, maks {pengaturan.maksLemburJamHari} jam per hari.
        </p>
        {kalenderQ.isError && (
          <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">
            Kalender libur belum bisa dimuat. Bila tanggal ini tanggal merah, pengajuan bisa ditolak.
          </p>
        )}
        {info && (
          <p role="status" className="mt-3 text-sm text-steel">
            Perkiraan kamu: <span className="text-[24px] font-semibold tracking-tight text-ink">{info.jam} jam = {rp(info.rupiah)}</span>
          </p>
        )}
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Form lembur" className={cardVariants()}>
        <CardTitle>Ajukan lembur</CardTitle>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Label>
            Tanggal
            <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <Label>
            Mulai
            <Input type="time" value={mulai} onChange={(e) => setMulai(e.target.value)} />
          </Label>
          <Label>
            Selesai
            <Input type="time" value={selesai} onChange={(e) => setSelesai(e.target.value)} />
          </Label>
          <Label className="md:col-span-2">
            Alasan
            <Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: bantu event malam" />
          </Label>
          <label className="flex items-center gap-2 text-sm text-ink md:col-span-2">
            <input type="checkbox" checked={praSetuju} onChange={(e) => setPraSetuju(e.target.checked)} />
            Kepala divisi sudah memberi persetujuan awal
          </label>
        </CardContent>
        {info && (
          <p role="status" className="mt-2 flex items-center gap-2 text-sm text-ink">
            <Clock size={16} aria-hidden />
            {info.jam} jam = {rp(info.rupiah)} + akumulasi off: {info.aktifJam} jam ({info.off} hari off)
          </p>
        )}
        <p className="mt-1 text-xs text-steel">
          Off kedaluwarsa {pengaturan.overtimeLeaveBerlakuBulan} bulan setelah diperoleh; jam lama yang kedaluwarsa tak dihitung.
        </p>
        {tanggalMerah && (
          <div className="mt-2 flex flex-col gap-2">
            <p role="alert" className="w-fit">
              <Badge variant="tolak">Tanggal merah - butuh dispensasi HR.</Badge>
            </p>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={dispensasi} onChange={(e) => setDispensasi(e.target.checked)} />
              HR sudah memberi dispensasi untuk tanggal ini
            </label>
          </div>
        )}
        <div className="mt-3">
          <Button onClick={() => setTerbuka(true)} disabled={!info || galatKirim !== undefined || sibuk}>
            <Eye size={18} aria-hidden />
            Tinjau &amp; kirim
          </Button>
          {galatKirim !== undefined && galatKirim !== '' && (
            <p className="mt-2 text-sm text-steel">{galatKirim}</p>
          )}
        </div>
      </section>

      <section aria-label="Riwayat lembur" className={cardVariants()}>
        <CardTitle>Riwayat saya</CardTitle>
        <StatusAsync
          status={riwayatQ.isPending ? 'memuat' : riwayatQ.isError ? 'gagal' : 'siap'}
          kosong={riwayat.length === 0}
          salah="Gagal memuat riwayat lembur."
          cobaLagi={() => riwayatQ.refetch()}
          offline={!navigator.onLine}
        >
          {() => (
            <ul className="mt-2 flex flex-col gap-2">
              {riwayat.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline-soft bg-card p-4">
                  <span className="text-sm font-medium text-ink">
                    {r.tanggal} · {r.mulai}–{r.selesai} · {r.jam} jam · {rp(r.nominal)}
                  </span>
                  <span className="flex items-center gap-2">
                    {r.dispensasi && <Badge variant="info">Dispensasi tanggal merah</Badge>}
                    <Badge variant="netral">Run {r.bulan}</Badge>
                    <Badge variant={r.status === 'disetujui' ? 'sukses' : r.status === 'ditolak' ? 'tolak' : 'tunggu'}>{LABEL_STATUS[r.status]}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </StatusAsync>
      </section>

      <LembarBawah terbuka={terbuka} tutup={() => setTerbuka(false)} judul="Kirim lembur?" sibuk={sibuk}>
        <p className="text-sm text-ink">
          {tanggal} · {mulai}–{selesai} ({info?.jam ?? 0} jam) = {rp(info?.rupiah ?? 0)}. Ikut run {bulanRunInfo}.
        </p>
        <div className="mt-3 flex gap-2">
          <Button onClick={() => void kirim()} disabled={sibuk}><PaperPlaneTilt size={18} aria-hidden />Kirim</Button>
          <Button variant="outline" onClick={() => setTerbuka(false)} disabled={sibuk}>Batal</Button>
        </div>
      </LembarBawah>
    </div>
  );
}
