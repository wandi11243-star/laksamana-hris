import { useMemo, useState } from 'react';
import { Check, Clock, X } from '@phosphor-icons/react';
import type { JabatanResponse, KalenderHari } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { daftarLembur, muatPengaturan, muatPengaturanKru, putuskanLembur, simpanPengaturan, type TahapPutus } from '../../lib/payroll-api';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import type { PengajuanLembur } from '../../lib/lembur/aturan';
import { LembarTolak } from './LembarTolak';
import { bolehPayroll } from './PenjagaPayroll';

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const TAHAP: Record<PengajuanLembur['status'], string> = {
  'menunggu-kepala': 'Tahap Kepala Divisi',
  'menunggu-hr': 'Tahap HR',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
};

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// Overtime queue: Kepala Divisi first, then HR. HR also picks which jabatan
// may file; a Kepala Divisi only sees the queue of the divisions they head.
export function PayrollLembur() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tolak, setTolak] = useState<{ id: string; tahap: TahapPutus } | null>(null);
  const [eligible, setEligible] = useState<string[] | null>(null);
  const daring = useDaring();
  const today = useToday();
  const hr = bolehPayroll(today.data);

  const pengaturanQ = useQueryAman(['payroll-pengaturan-kru'], muatPengaturanKru);
  const daftarQ = useQueryAman(['payroll-lembur', bulan], () => daftarLembur(bulan));
  const aturanHrQ = useQueryAman(['payroll-pengaturan'], muatPengaturan, { enabled: hr });
  const jabatanQ = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'), { enabled: hr });
  const kalenderQ = useQueryAman(['lembur-kalender', bulan], async (): Promise<KalenderHari[]> => {
    try {
      const jawab = await klien.get<KalenderHari[]>(`/hris/calendar?dari=${bulan}-01&sampai=${bulan}-31`);
      return Array.isArray(jawab) ? jawab : [];
    } catch {
      return [];
    }
  });
  const merahKalender = useMemo(
    () => new Set((kalenderQ.data ?? []).filter((h) => h.jenis === 'NASIONAL').map((h) => h.tanggal)),
    [kalenderQ.data],
  );

  const putuskan = async (id: string, setuju: boolean, tahap: TahapPutus, nota?: string) => {
    setSalah('');
    setOk('');
    setSibuk(true);
    try {
      const hasil = await putuskanLembur(id, setuju, tahap, nota);
      setOk(setuju ? `Lembur ${hasil.oleh} diteruskan.` : `Lembur ${hasil.oleh} ditolak.`);
      setTolak(null);
      void daftarQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal memutus lembur.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanEligible = async () => {
    if (!eligible) return;
    setSalah('');
    try {
      await simpanPengaturan({ jabatanEligible: eligible });
      setEligible(null);
      setOk('Daftar jabatan boleh lembur tersimpan.');
      void aturanHrQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan daftar jabatan.');
    }
  };

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Lembur</h1>
        <StatusAsync
          status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan lembur."
          cobaLagi={() => pengaturanQ.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }
  const pengaturan = pengaturanQ.data;
  const daftar = daftarQ.data ?? [];
  const antre = daftar.filter((i) => i.status === 'menunggu-kepala' || i.status === 'menunggu-hr');
  const selesai = daftar.filter((i) => i.status === 'disetujui' || i.status === 'ditolak');
  const aktif = eligible ?? aturanHrQ.data?.jabatanEligible ?? [];
  const kandidat = [...new Set([...(jabatanQ.data?.jabatan ?? []).map((j) => j.nama), ...aktif])];

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Lembur" className={cardVariants({ variant: 'coral' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Clock size={18} aria-hidden /> {antre.length > 0 ? `${antre.length} menunggu putusan` : 'Antrean kosong'}
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Lembur</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Tarif {rp(pengaturan.tarifLemburJam)}/jam · maks {pengaturan.maksLemburJamHari} jam/hari.
        </p>
        <div className="mt-3">
          <Label className="max-w-48">
            Bulan run
            <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
          </Label>
        </div>
      </section>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Antrean lembur" className={cardVariants()}>
        <CardTitle>Antrean ({antre.length})</CardTitle>
        <StatusAsync
          status={daftarQ.isPending ? 'memuat' : daftarQ.isError ? 'gagal' : 'siap'}
          kosong={antre.length === 0}
          salah="Gagal memuat antrean lembur."
          cobaLagi={() => daftarQ.refetch()}
          offline={!daring}
        >
          {() => (
            <ul className="mt-2 flex flex-col gap-2 lg:grid lg:grid-cols-2">
              {antre.map((r) => {
                const tahap: TahapPutus = r.status === 'menunggu-kepala' ? 'kepala' : 'hr';
                return (
                  <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-hairline-soft bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">{r.oleh}</span>
                      <Badge variant="netral">{TAHAP[r.status]}</Badge>
                    </div>
                    <span className="text-[22px] font-semibold tracking-tight text-ink">
                      {r.jam} jam = {rp(r.nominal)}
                    </span>
                    <span className="text-sm text-steel">
                      {r.tanggal} · {r.mulai}–{r.selesai}
                    </span>
                    <span className="text-sm text-steel">"{r.alasan}"</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {merahKalender.has(r.tanggal) && <Badge variant="tolak">Tanggal merah, dengan dispensasi</Badge>}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void putuskan(r.id, true, tahap)} disabled={sibuk}>
                        <Check size={16} aria-hidden /> Setuju ({tahap === 'kepala' ? 'kepala' : 'HR'})
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setTolak({ id: r.id, tahap })} disabled={sibuk}>
                        <X size={16} aria-hidden /> Tolak
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </StatusAsync>
      </section>

      {selesai.length > 0 && (
        <section aria-label="Sudah diputus" className={cardVariants()}>
          <CardTitle>Sudah diputus ({selesai.length})</CardTitle>
          <ul className="mt-2 flex flex-col gap-1">
            {selesai.map((r) => (
              <li key={r.id} className="text-sm text-steel">
                {r.tanggal} · {r.oleh} · {r.jam} jam · {TAHAP[r.status]}
              </li>
            ))}
          </ul>
        </section>
      )}

      {hr && (
        <section aria-label="Jabatan boleh lembur" className={cardVariants()}>
          <CardTitle>Jabatan boleh lembur</CardTitle>
          <p className="mt-1 text-sm text-steel">Tidak ada yang dicentang berarti semua jabatan boleh lembur.</p>
          <CardContent className="mt-2 flex flex-col gap-2">
            {kandidat.map((j) => (
              <Checkbox
                key={j}
                isSelected={aktif.includes(j)}
                onChange={() => setEligible(aktif.includes(j) ? aktif.filter((x) => x !== j) : [...aktif, j])}
              >
                {j}
              </Checkbox>
            ))}
            <div>
              <Button size="sm" onClick={() => void simpanEligible()} disabled={eligible === null}>
                Simpan jabatan
              </Button>
            </div>
          </CardContent>
        </section>
      )}

      <LembarTolak
        terbuka={tolak !== null}
        judul="Tolak lembur?"
        sibuk={sibuk}
        tutup={() => setTolak(null)}
        kirim={(nota) => { if (tolak) void putuskan(tolak.id, false, tolak.tahap, nota); }}
      />
    </div>
  );
}
