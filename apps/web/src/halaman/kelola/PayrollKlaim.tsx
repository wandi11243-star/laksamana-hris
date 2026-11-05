import { useState } from 'react';
import { Check, Receipt, X } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { daftarKlaim, muatPengaturanKru, putuskanKlaim, simpanPengaturan, type TahapPutus } from '../../lib/payroll-api';
import type { KategoriKlaim } from '../../lib/payroll/pengaturan';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { akumulasiKlaim, KATEGORI_KLAIM, LABEL_KATEGORI, type PengajuanKlaim } from '../../lib/klaim/aturan';
import { LembarTolak } from './LembarTolak';
import { bolehPayroll } from './PenjagaPayroll';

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

// Claim queue: Kepala Divisi first, then HR. HR also edits the monthly plafon
// per kategori; a Kepala Divisi only sees the queue of the divisions they head.
export function PayrollKlaim() {
  const [bulan, setBulan] = useState(bulanBerjalan());
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tolak, setTolak] = useState<{ id: string; tahap: TahapPutus } | null>(null);
  const [plafon, setPlafon] = useState<Record<KategoriKlaim, number> | null>(null);
  const daring = useDaring();
  const today = useToday();
  const hr = bolehPayroll(today.data);

  const pengaturanQ = useQueryAman(['payroll-pengaturan-kru'], muatPengaturanKru);
  const daftarQ = useQueryAman(['payroll-klaim', bulan], () => daftarKlaim(bulan));

  const putuskan = async (id: string, setuju: boolean, tahap: TahapPutus, nota?: string) => {
    setSalah('');
    setOk('');
    setSibuk(true);
    try {
      const hasil = await putuskanKlaim(id, setuju, tahap, nota);
      setOk(setuju ? `Klaim ${hasil.oleh} diteruskan.` : `Klaim ${hasil.oleh} ditolak.`);
      setTolak(null);
      void daftarQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal memutus klaim.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanPlafon = async () => {
    if (!plafon) return;
    setSalah('');
    try {
      await simpanPengaturan({ plafonKlaim: plafon });
      setPlafon(null);
      setOk('Plafon klaim tersimpan.');
      void pengaturanQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan plafon.');
    }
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
  const daftar = daftarQ.data ?? [];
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
          Struk foto wajib. Klaim ikut run bulan tanggal struknya, dibayar bareng gaji.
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
        <StatusAsync
          status={daftarQ.isPending ? 'memuat' : daftarQ.isError ? 'gagal' : 'siap'}
          kosong={antre.length === 0}
          salah="Gagal memuat antrean klaim."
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
                      <span className="text-sm font-semibold text-ink">{r.oleh} · {LABEL_KATEGORI[r.kategori]}</span>
                      <Badge variant="netral">{TAHAP[r.status]}</Badge>
                    </div>
                    <span className="text-[22px] font-semibold tracking-tight text-ink">{rp(r.nominal)}</span>
                    <span className="text-sm text-steel">{r.tanggal} · struk: {r.strukNama}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-steel">
                        Terpakai {LABEL_KATEGORI[r.kategori]} run ini: {rp(akumulasiKlaim(r.kategori, r.bulan, daftar.filter((d) => d.oleh === r.oleh)))}
                      </span>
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
                {r.tanggal} · {r.oleh} · {LABEL_KATEGORI[r.kategori]} · {rp(r.nominal)} · {TAHAP[r.status]}
              </li>
            ))}
          </ul>
        </section>
      )}

      {hr && (
        <section aria-label="Plafon klaim" className={cardVariants()}>
          <CardTitle>Plafon per bulan</CardTitle>
          <CardContent className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
            {KATEGORI_KLAIM.map((k) => (
              <Label key={k}>
                {LABEL_KATEGORI[k]} (Rp/bulan)
                <Input
                  inputMode="numeric"
                  value={String(plafonAktif[k])}
                  onChange={(e) => setPlafon({ ...plafonAktif, [k]: Number(e.target.value.replace(/[^0-9]/g, '') || 0) })}
                />
              </Label>
            ))}
          </CardContent>
          <div className="mt-2">
            <Button size="sm" onClick={() => void simpanPlafon()} disabled={plafon === null}>
              Simpan plafon
            </Button>
            <p className="mt-2 text-sm text-steel">Plafon 0 berarti belum ditetapkan: klaim kategori itu ditolak sampai HR mengisinya.</p>
          </div>
        </section>
      )}

      <LembarTolak
        terbuka={tolak !== null}
        judul="Tolak klaim?"
        sibuk={sibuk}
        tutup={() => setTolak(null)}
        kirim={(nota) => { if (tolak) void putuskan(tolak.id, false, tolak.tahap, nota); }}
      />
    </div>
  );
}
