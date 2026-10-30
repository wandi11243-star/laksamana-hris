import { useState } from 'react';
import { Check, Receipt, X } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { getPengaturan, simpanPengaturan, type KategoriKlaim } from '../../lib/payroll-store/pengaturan';
import { putuskanKlaimServer, idDariServer } from '../../lib/payroll-api';
import { useQueryAman } from '../../lib/query-aman';
import {
  akumulasiKlaim,
  daftarKlaim,
  KATEGORI_KLAIM,
  LABEL_KATEGORI,
  lewatCutOff,
  putuskanKlaim,
  type PengajuanKlaim,
} from '../../lib/klaim/aturan';

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const TAHAP: Record<PengajuanKlaim['status'], string> = {
  'menunggu-kepala': 'Tahap Kepala Divisi',
  'menunggu-hr': 'Tahap HR',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
};

function bulanBerjalan(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

// HR claim queue: head-then-HR approval, editable monthly plafon per
// kategori, cut-off badge (tgl >cutoff joins next month, paid with salary).
export function PayrollKlaim() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const [items, setItems] = useState<PengajuanKlaim[]>(() => {
    try {
      return daftarKlaim();
    } catch {
      return [];
    }
  });
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [plafon, setPlafon] = useState<Record<KategoriKlaim, number> | null>(null);
  const daring = useDaring();

  const pengaturanQ = useQueryAman(['payroll-pengaturan'], async () => getPengaturan());

  const segarkan = () => {
    try {
      setItems(daftarKlaim());
    } catch {
      // Local store unreadable: keep the list as is.
    }
  };

  const putuskan = async (id: string, setuju: boolean, tahap: 'kepala' | 'hr') => {
    setSalah('');
    setOk('');
    // Server mode sends the verdict to the backend and swaps in the mapped
    // row, keeping client-only fields (catatan text) intact. Only
    // session-server ids may go out — local-store ids would 404.
    if (pengaturanQ.data?.sumberData === 'server') {
      if (!idDariServer(id)) {
        setSalah('Item ini dari penyimpanan lokal - putusan server hanya untuk kiriman sesi ini.');
        return;
      }
      try {
        const hasil = await putuskanKlaimServer(id, setuju, tahap);
        setItems((semua) =>
          semua.map((r) =>
            r.id === id ? { ...hasil, catatan: r.catatan, antreanId: r.antreanId, dibuat: r.dibuat } : r,
          ),
        );
        setOk(setuju ? `Klaim ${hasil.oleh} diteruskan.` : `Klaim ${hasil.oleh} ditolak.`);
      } catch (e) {
        setSalah(e instanceof Error ? e.message : 'Gagal memutus klaim.');
      }
      return;
    }
    try {
      const item = putuskanKlaim(id, setuju, tahap);
      setOk(setuju ? `Klaim ${item.oleh} diteruskan.` : `Klaim ${item.oleh} ditolak.`);
      segarkan();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal memutus klaim.');
    }
  };

  const simpanPlafon = () => {
    const p = pengaturanQ.data;
    if (!p || !plafon) return;
    setSalah('');
    const bersih = { ...p.plafonKlaim };
    for (const k of KATEGORI_KLAIM) {
      const v = plafon[k];
      if (!Number.isFinite(v) || v < 0) {
        setSalah(`Plafon ${LABEL_KATEGORI[k]} tidak boleh negatif.`);
        return;
      }
      bersih[k] = Math.round(v);
    }
    simpanPengaturan({ ...p, plafonKlaim: bersih });
    setPlafon(null);
    setOk('Plafon klaim tersimpan.');
    void pengaturanQ.refetch();
  };

  if (pengaturanQ.isPending || pengaturanQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Klaim</h1>
        <StatusAsync
          status={pengaturanQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan klaim."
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
  const plafonAktif = plafon ?? pengaturan.plafonKlaim;

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Klaim" className={cardVariants({ variant: 'rose' })}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-steel">
          <Receipt size={18} aria-hidden /> {antre.length > 0 ? `${antre.length} menunggu putusan` : 'Antrean kosong'}
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Klaim</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Struk foto wajib · cut-off tgl {pengaturan.cutOffTanggal} (tgl &gt;cut-off ikut bulan depan, dibayar bareng gaji).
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

      <section aria-label="Antrean klaim" className={cardVariants()}>
        <CardTitle>Antrean ({antre.length})</CardTitle>
        {antre.length === 0 ? (
          <p className="mt-2 text-sm text-steel">{server ? 'Backend belum sediakan daftar antrean - persetujuan di sini hanya untuk kiriman sesi ini.' : 'Belum ada data - mulai dari pengajuan klaim kru bulan ini.'}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2 lg:grid lg:grid-cols-2">
            {antre.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-hairline-soft bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">{r.oleh} · {LABEL_KATEGORI[r.kategori]}</span>
                  <Badge variant="netral">{TAHAP[r.status]}</Badge>
                </div>
                <span className="text-[22px] font-semibold tracking-tight text-ink">
                  {rp(r.nominal)}
                </span>
                <span className="text-sm text-steel">
                  {r.tanggal} · struk: {r.strukNama}
                </span>
                {r.catatan !== '' && <span className="text-sm text-steel">"{r.catatan}"</span>}
                <div className="flex flex-wrap items-center gap-2">
                  {lewatCutOff(r.tanggal, pengaturan.cutOffTanggal) && (
                    <Badge variant="netral">Ikut bulan depan</Badge>
                  )}
                  <span className="text-xs text-steel">
                    Terpakai {LABEL_KATEGORI[r.kategori]} run ini: {rp(akumulasiKlaim(r.kategori, r.bulan, items))}
                  </span>
                </div>
                <div className="flex gap-2">
                  {r.status === 'menunggu-kepala' ? (
                    <>
                      <Button size="sm" onClick={() => void putuskan(r.id, true, 'kepala')} disabled={server && !idDariServer(r.id)}>
                        <Check size={16} aria-hidden /> Setuju (kepala)
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void putuskan(r.id, false, 'kepala')} disabled={server && !idDariServer(r.id)}>
                        <X size={16} aria-hidden /> Tolak
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => void putuskan(r.id, true, 'hr')} disabled={server && !idDariServer(r.id)}>
                        <Check size={16} aria-hidden /> Setuju (HR)
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void putuskan(r.id, false, 'hr')} disabled={server && !idDariServer(r.id)}>
                        <X size={16} aria-hidden /> Tolak
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selesai.length > 0 && (
        <section aria-label="Sudah diputus" className={cardVariants()}>
          <CardTitle>Sudah diputus ({selesai.length})</CardTitle>
          <ul className="mt-2 flex flex-col gap-1">
            {selesai.map((r) => (
              <li key={r.id} className="text-sm text-steel">
                {r.tanggal} · {r.oleh} · {LABEL_KATEGORI[r.kategori]} · {rp(r.nominal)} · {TAHAP[r.status]}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Plafon klaim" className={cardVariants()}>
        <CardTitle>Plafon per bulan</CardTitle>
        <CardContent className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
          {KATEGORI_KLAIM.map((k) => (
            <Label key={k}>
              {LABEL_KATEGORI[k]} (Rp/bulan)
              <Input
                inputMode="numeric"
                value={String(plafonAktif[k])}
                onChange={(e) => {
                  const v = Number(e.target.value.replace(/[^0-9]/g, '') || 0);
                  setPlafon({ ...plafonAktif, [k]: v });
                }}
              />
            </Label>
          ))}
        </CardContent>
        <div className="mt-2">
          <Button size="sm" onClick={simpanPlafon} disabled={plafon === null}>
            Simpan plafon
          </Button>
          {plafonAktif.parkir === 0 && (
            <p className="mt-2 text-sm text-steel">Plafon 0 berarti belum ditetapkan - klaim kategori itu ditolak sampai HR mengisinya.</p>
          )}
        </div>
      </section>
    </div>
  );
}
