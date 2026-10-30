import { useMemo, useState } from 'react';
import { Check, Clock, X } from '@phosphor-icons/react';
import type { KalenderHari } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { tarifLemburFlat } from '../../lib/payroll/hitung';
import { getPengaturan, simpanPengaturan } from '../../lib/payroll-store/pengaturan';
import { putuskanLemburServer, idDariServer } from '../../lib/payroll-api';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import {
  daftarLembur,
  lewatCutOff,
  putuskanLembur,
  tandaiMerah,
  type PengajuanLembur,
} from '../../lib/lembur/aturan';

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const TAHAP: Record<PengajuanLembur['status'], string> = {
  'menunggu-kepala': 'Tahap Kepala Divisi',
  'menunggu-hr': 'Tahap HR',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
};

// Suggestions only: HR ticks what applies, then saves into pengaturan.
const SARAN_JABATAN = ['kru', 'barista', 'kasir', 'dapur', 'keamanan', 'kapten'];

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// HR overtime queue: head-then-HR approval, editable eligible roles, red-date
// flag (calendar when reachable, manual toggle otherwise), cut-off badge.
export function PayrollLembur() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const [items, setItems] = useState<PengajuanLembur[]>(() => daftarLembur());
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [eligible, setEligible] = useState<string[] | null>(null);
  const daring = useDaring();

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());
  // National holidays for the red-date flag; a dead network leaves the
  // manual toggle as the only source (documented below the list).
  const kalenderQ = useQueryAman(['lembur-kalender', bulan], async (): Promise<KalenderHari[]> => {
    try {
      const jawab = await klien.get<KalenderHari[]>(`/hris/calendar?dari=${bulan}-01&sampai=${bulan}-31`);
      return Array.isArray(jawab) ? jawab : [];
    } catch {
      return [];
    }
  });

  const segarkan = () => setItems(daftarLembur());

  const putuskan = async (id: string, setuju: boolean, tahap: 'kepala' | 'hr') => {
    setSalah('');
    setOk('');
    // Server mode sends the verdict to the backend and swaps in the mapped
    // row, keeping client-only flags (jabatan label, red-date marks) intact.
    // Only session-server ids may go out — local-store ids would 404.
    if (pengaturanQ.data?.sumberData === 'server') {
      if (!idDariServer(id)) {
        setSalah('Item ini dari penyimpanan lokal - putusan server hanya untuk kiriman sesi ini.');
        return;
      }
      try {
        const hasil = await putuskanLemburServer(id, setuju, tahap);
        setItems((semua) =>
          semua.map((r) =>
            r.id === id
              ? { ...hasil, jabatan: r.jabatan, tanggalMerah: r.tanggalMerah, merahDisetujui: r.merahDisetujui, antreanId: r.antreanId, dibuat: r.dibuat }
              : r,
          ),
        );
        setOk(setuju ? `Lembur ${hasil.oleh} diteruskan.` : `Lembur ${hasil.oleh} ditolak.`);
      } catch (e) {
        setSalah(e instanceof Error ? e.message : 'Gagal memutus lembur.');
      }
      return;
    }
    try {
      const item = putuskanLembur(id, setuju, tahap);
      setOk(setuju ? `Lembur ${item.oleh} diteruskan.` : `Lembur ${item.oleh} ditolak.`);
      segarkan();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal memutus lembur.');
    }
  };

  const ubahMerah = (id: string, merah: boolean, disetujui?: boolean) => {
    setSalah('');
    try {
      tandaiMerah(id, merah, disetujui);
      segarkan();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menandai tanggal merah.');
    }
  };

  const simpanEligible = () => {
    const p = pengaturanQ.data;
    if (!p || !eligible) return;
    setSalah('');
    try {
      simpanPengaturan({ ...p, jabatanEligible: eligible });
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan daftar jabatan.');
      return;
    }
    setEligible(null);
    setOk('Daftar jabatan eligible tersimpan.');
    void pengaturanQ.refetch();
  };

  const merahKalender = useMemo(
    () => new Set((kalenderQ.data ?? []).filter((h) => h.jenis === 'NASIONAL').map((h) => h.tanggal)),
    [kalenderQ.data],
  );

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
  const server = pengaturan.sumberData === 'server';
  const daftar = items.filter((i) => i.bulan === bulan);
  const antre = daftar.filter((i) => i.status === 'menunggu-kepala' || i.status === 'menunggu-hr');
  const selesai = daftar.filter((i) => i.status === 'disetujui' || i.status === 'ditolak');
  const kandidat = [...new Set([...(eligible ?? pengaturan.jabatanEligible), ...SARAN_JABATAN])];

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Lembur" className={cardVariants({ variant: 'coral' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Clock size={18} aria-hidden /> {antre.length > 0 ? `${antre.length} menunggu putusan` : 'Antrean kosong'}
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Lembur</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Tarif {rp(pengaturan.tarifLemburJam)}/jam · maks {pengaturan.maksLemburJamHari} jam/hari · cut-off tgl {pengaturan.cutOffTanggal}.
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
        {antre.length === 0 ? (
          <p className="mt-2 text-sm text-steel">{server ? 'Backend belum sediakan daftar antrean - persetujuan di sini hanya untuk kiriman sesi ini.' : 'Belum ada data - mulai dari pengajuan lembur kru bulan ini.'}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2 lg:grid lg:grid-cols-2">
            {antre.map((r) => {
              const merah = r.tanggalMerah || merahKalender.has(r.tanggal);
              // Server mode decides only session-server ids; local ids would 404.
              const bisaPutus = !server || idDariServer(r.id);
              return (
                <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-hairline-soft bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{r.oleh} · {r.jabatan}</span>
                    <Badge variant="netral">{TAHAP[r.status]}</Badge>
                  </div>
                  <span className="text-[22px] font-semibold tracking-tight text-ink">
                    {r.jam} jam = {rp(tarifLemburFlat(r.jam, pengaturan.tarifLemburJam))}
                  </span>
                  <span className="text-sm text-steel">
                    {r.tanggal} · {r.mulai}–{r.selesai}
                  </span>
                  <span className="text-sm text-steel">"{r.alasan}"</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {lewatCutOff(r.tanggal, pengaturan.cutOffTanggal) && (
                      <Badge variant="netral">Ikut bulan depan</Badge>
                    )}
                    {merah && (
                      <Badge variant="tolak">Tanggal merah</Badge>
                    )}
                    <label className="flex items-center gap-1 text-xs text-steel">
                      <input type="checkbox" checked={r.tanggalMerah} onChange={(e) => ubahMerah(r.id, e.target.checked)} />
                      Flag merah manual
                    </label>
                    {merah && (
                      <label className="flex items-center gap-1 text-xs text-steel">
                        <input
                          type="checkbox"
                          checked={r.merahDisetujui}
                          onChange={(e) => ubahMerah(r.id, true, e.target.checked)}
                        />
                        HR setujui tanggal merah
                      </label>
                    )}
                  </div>
                  {!merahKalender.has(r.tanggal) && r.tanggalMerah && (
                    <span className="text-xs text-steel">Kalender tak terjangkau: memakai flag manual.</span>
                  )}
                  <div className="flex gap-2">
                    {r.status === 'menunggu-kepala' ? (
                      <>
                        <Button size="sm" onClick={() => void putuskan(r.id, true, 'kepala')} disabled={!bisaPutus}>
                          <Check size={16} aria-hidden /> Setuju (kepala)
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void putuskan(r.id, false, 'kepala')} disabled={!bisaPutus}>
                          <X size={16} aria-hidden /> Tolak
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button size="sm" onClick={() => void putuskan(r.id, true, 'hr')} disabled={!bisaPutus}>
                          <Check size={16} aria-hidden /> Setuju (HR)
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void putuskan(r.id, false, 'hr')} disabled={!bisaPutus}>
                          <X size={16} aria-hidden /> Tolak
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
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

      <section aria-label="Jabatan eligible" className={cardVariants()}>
        <CardTitle>Jabatan boleh lembur</CardTitle>
        <CardContent className="mt-2 flex flex-col gap-2">
          {kandidat.map((j) => {
            const aktif = eligible ?? pengaturan.jabatanEligible;
            return (
              <label key={j} className="flex items-center gap-2 text-sm text-ink">
                <Checkbox
                  aria-label={`Jabatan ${j} boleh lembur`}
                  isSelected={aktif.includes(j)}
                  onChange={() => {
                    const dasar = eligible ?? pengaturan.jabatanEligible;
                    setEligible(dasar.includes(j) ? dasar.filter((x) => x !== j) : [...dasar, j]);
                  }}
                />
                {j}
              </label>
            );
          })}
          <div>
            <Button size="sm" onClick={simpanEligible} disabled={eligible === null}>
              Simpan eligible
            </Button>
          </div>
        </CardContent>
      </section>
    </div>
  );
}
