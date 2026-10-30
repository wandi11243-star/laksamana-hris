import { useEffect, useMemo, useState } from 'react';
import { Clock } from '@phosphor-icons/react';
import type { KalenderHari } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { overtimeLeave, tarifLemburFlat } from '../lib/payroll/hitung';
import { getPengaturan } from '../lib/payroll-store/pengaturan';
import { kirimLemburServer } from '../lib/payroll-api';
import { kunciIdempotenBaru } from '../lib/payroll-store/simpan';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import {
  ajukanLembur,
  akumulasiJamLembur,
  bulanRunLembur,
  daftarLembur,
  hitungJamLembur,
  jamLemburAktif,
  lewatCutOff,
  validasiLembur,
  type PengajuanLembur,
} from '../lib/lembur/aturan';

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
// idempotent submit into the payroll queue. Pre-approval happens in person
// with the head; the form records that it exists (checkbox).
export function Lembur() {
  const [tanggal, setTanggal] = useState(hariIni());
  const [mulai, setMulai] = useState('18:00');
  const [selesai, setSelesai] = useState('20:00');
  const [jabatan, setJabatan] = useState('');
  const [alasan, setAlasan] = useState('');
  const [praSetuju, setPraSetuju] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  const [riwayat, setRiwayat] = useState<PengajuanLembur[]>([]);
  // One key per filled form: a retried submit reuses it so the store
  // dedupes instead of queueing twice.
  const [kunci, setKunci] = useState(() => kunciIdempotenBaru());

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());
  // National holidays for the red-date gate: the crew submit checks the
  // calendar before sending, so a red date is rejected up front (HR can
  // still grant the dispensation on the HR screen). Offline the lookup
  // yields an empty set and only the manual HR flag path remains.
  const kalenderQ = useQueryAman(['lembur-kalender-kru', tanggal.slice(0, 7)], async (): Promise<KalenderHari[]> => {
    try {
      const jawab = await klien.get<KalenderHari[]>(`/hris/calendar?dari=${tanggal.slice(0, 7)}-01&sampai=${tanggal.slice(0, 7)}-31`);
      return Array.isArray(jawab) ? jawab : [];
    } catch {
      return [];
    }
  });

  const merahKalender = useMemo(
    () => new Set((kalenderQ.data ?? []).filter((h) => h.jenis === 'NASIONAL').map((h) => h.tanggal)),
    [kalenderQ.data],
  );
  const tanggalMerah = tanggal !== '' && merahKalender.has(tanggal);

  const info = useMemo(() => {
    const pengaturan = pengaturanQ.data;
    if (!pengaturan) return null;
    const jam = hitungJamLembur(mulai, selesai);
    const rupiah = tarifLemburFlat(jam, pengaturan.tarifLemburJam);
    const semuaJam = akumulasiJamLembur() + jam;
    const aktifJam = jamLemburAktif(daftarLembur(), pengaturan.overtimeLeaveBerlakuBulan, hariIni().slice(0, 7)) + jam;
    const off = overtimeLeave(aktifJam, pengaturan.overtimeLeaveJam);
    const valid = validasiLembur(
      { mulai, selesai, tanggal, jabatan, praSetuju, tanggalMerah },
      pengaturan,
    );
    return { jam, rupiah, akumulasi: semuaJam, aktifJam, off, galat: alasan.trim() === '' ? 'Isi alasan lembur.' : valid.ditolakAlasan, tanggalMerah };
  }, [pengaturanQ.data, mulai, selesai, tanggal, jabatan, praSetuju, alasan, tanggalMerah]);

  const serverAwal = pengaturanQ.data?.sumberData === 'server';

  // Local list loads once the mode is known; server mode lists only this
  // session's mapped responses (the backend has no list endpoint yet).
  // Hooks stay above the loading early-return (Rules of Hooks).
  useEffect(() => {
    if (!serverAwal) {
      setRiwayat(daftarLembur());
    } else {
      setRiwayat([]);
    }
  }, [serverAwal]);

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
  // Server mode writes through payrollApi and lists this session's mapped
  // responses (the backend has no list endpoint yet); local mode keeps the
  // exact legacy store behavior.
  const server = serverAwal;
  // Client gate: full local rules in local mode; server mode only checks
  // the basics (jam + alasan) and lets the backend validate the rest (422
  // jawaban tampil sebagai teks galat).
  const galatKirim =
    server
      ? (!info || info.jam <= 0 || alasan.trim() === '' ? 'Lengkapi tanggal, jam, dan alasan.' : undefined)
      : info?.galat;
  const bulanRunInfo = tanggal !== '' ? bulanRunLembur(tanggal, pengaturan.cutOffTanggal) : '–';
  const ikutBulanDepan = tanggal !== '' && lewatCutOff(tanggal, pengaturan.cutOffTanggal);

  const segarkan = () => {
    if (!server) setRiwayat(daftarLembur());
  };

  const kirim = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      if (server) {
        const item = await kirimLemburServer({
          tanggal,
          mulai,
          selesai,
          alasan: alasan.trim(),
          pra_setuju: praSetuju,
          idempotency_key: kunci,
        });
        setOk(`Lembur ${item.jam} jam terkirim, menunggu kepala. Ikut run ${item.bulan}.`);
        setRiwayat((s) => [...s, item]);
        setKunci(kunciIdempotenBaru());
        setAlasan('');
        setPraSetuju(false);
        setTerbuka(false);
        return;
      }
      const item = ajukanLembur(
        { tanggal, mulai, selesai, jabatan, alasan, praSetuju, tanggalMerah },
        pengaturan,
        { idempotencyKey: kunci },
      );
      setOk(`Lembur ${item.jam} jam terkirim, menunggu kepala. Ikut run ${bulanRunLembur(tanggal, pengaturan.cutOffTanggal)}.`);
      setKunci(kunciIdempotenBaru());
      setAlasan('');
      setPraSetuju(false);
      setTerbuka(false);
      segarkan();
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
            Jabatan
            <Input value={jabatan} onChange={(e) => setJabatan(e.target.value)} placeholder="Contoh: kru" />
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
        {info?.tanggalMerah && (
          <p role="alert" className="mt-2 w-fit">
            <Badge variant="tolak">Tanggal merah - butuh persetujuan khusus HR setelah diajukan.</Badge>
          </p>
        )}
        {ikutBulanDepan && (
          <p className="mt-2 w-fit">
            <Badge variant="netral">Ikut bulan depan (lewat cut-off {pengaturan.cutOffTanggal})</Badge>
          </p>
        )}
        <div className="mt-3">
          <Button onClick={() => setTerbuka(true)} disabled={!info || galatKirim !== undefined || sibuk}>
            Tinjau &amp; kirim
          </Button>
          {galatKirim !== undefined && galatKirim !== '' && (
            <p className="mt-2 text-sm text-steel">{galatKirim}</p>
          )}
        </div>
      </section>

      <section aria-label="Riwayat lembur" className={cardVariants()}>
        <CardTitle>Riwayat saya</CardTitle>
        {riwayat.length === 0 ? (
          <p className="mt-2 text-sm text-steel">{server ? 'Belum ada pengajuan sesi ini - kiriman server tampil di sini.' : 'Belum ada pengajuan lembur.'}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {[...riwayat].reverse().map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline-soft bg-card p-4">
                <span className="text-sm font-medium text-ink">
                  {r.tanggal} · {r.mulai}–{r.selesai} · {r.jam} jam{server ? '' : ` · ${rp(tarifLemburFlat(r.jam, pengaturan.tarifLemburJam))}`}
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

      <LembarBawah terbuka={terbuka} tutup={() => setTerbuka(false)} judul="Kirim lembur?" sibuk={sibuk}>
        <p className="text-sm text-ink">
          {tanggal} · {mulai}–{selesai} ({info?.jam ?? 0} jam) = {rp(info?.rupiah ?? 0)}. Ikut run {bulanRunInfo}.
        </p>
        <div className="mt-3 flex gap-2">
          <Button onClick={() => void kirim()} disabled={sibuk}>Kirim</Button>
          <Button variant="outline" onClick={() => setTerbuka(false)} disabled={sibuk}>Batal</Button>
        </div>
      </LembarBawah>
    </div>
  );
}
