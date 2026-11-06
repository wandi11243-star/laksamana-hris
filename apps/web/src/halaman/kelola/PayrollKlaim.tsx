import { useEffect, useRef, useState } from 'react';
import { Check, Receipt, X } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { FotoStruk } from '../../komponen/FotoStruk';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { MS_KELUAR_LEMBAR } from '../../lib/gerak';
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
  const [periksa, setPeriksa] = useState<PengajuanKlaim | null>(null);
  const [tolakPanel, setTolakPanel] = useState(false);
  const [notaPanel, setNotaPanel] = useState('');
  const [plafon, setPlafon] = useState<Record<KategoriKlaim, number> | null>(null);
  const okRef = useRef<HTMLParagraphElement | null>(null);
  const [fokusOk, setFokusOk] = useState(false);
  const daring = useDaring();
  const today = useToday();
  const hr = bolehPayroll(today.data);

  const pengaturanQ = useQueryAman(['payroll-pengaturan-kru'], muatPengaturanKru);
  const daftarQ = useQueryAman(['payroll-klaim', bulan], () => daftarKlaim(bulan));

  useEffect(() => {
    if (!fokusOk || ok === '' || periksa !== null || tolak !== null) return;
    const raf = window.requestAnimationFrame(() => {
      okRef.current?.focus();
    });
    const timer = window.setTimeout(() => {
      okRef.current?.focus();
    }, MS_KELUAR_LEMBAR + 30);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [fokusOk, ok, periksa, tolak, daftarQ.dataUpdatedAt]);

  const bukaPeriksa = (r: PengajuanKlaim) => {
    setSalah('');
    setFokusOk(false);
    setPeriksa(r);
    setTolakPanel(false);
    setNotaPanel('');
  };

  const tutupPeriksa = () => {
    setPeriksa(null);
    setTolakPanel(false);
    setNotaPanel('');
  };

  const putuskan = async (id: string, setuju: boolean, tahap: TahapPutus, nota?: string) => {
    setSalah('');
    setOk('');
    setFokusOk(false);
    setSibuk(true);
    try {
      const hasil = await putuskanKlaim(id, setuju, tahap, nota);
      setFokusOk(true);
      setOk(setuju ? `Klaim ${hasil.oleh} diteruskan.` : `Klaim ${hasil.oleh} ditolak.`);
      setTolak(null);
      tutupPeriksa();
      await daftarQ.refetch();
      okRef.current?.focus();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal memutus klaim.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanPlafon = async () => {
    if (!plafon) return;
    setSalah('');
    setFokusOk(false);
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

  const periksaBisaPutus = periksa !== null && (periksa.status === 'menunggu-kepala' || periksa.status === 'menunggu-hr');
  const tahapPeriksa: TahapPutus = periksa?.status === 'menunggu-kepala' ? 'kepala' : 'hr';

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
      {salah !== '' && periksa === null && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && (
        <p ref={okRef} tabIndex={-1} role="status" className="text-sm font-medium text-moss-dark">
          {ok}
        </p>
      )}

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
                    <div className="flex flex-wrap items-center gap-2 text-sm text-steel">
                      <span>{r.tanggal}</span>
                      {r.adaStruk ? (
                        <Button size="sm" variant="outline" onClick={() => bukaPeriksa(r)} disabled={sibuk}>
                          Periksa struk
                        </Button>
                      ) : (
                        <span className="text-steel">Tanpa foto struk (klaim lama)</span>
                      )}
                    </div>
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
          <ul className="mt-2 flex flex-col gap-2">
            {selesai.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-steel">
                <span>
                  {r.tanggal} · {r.oleh} · {LABEL_KATEGORI[r.kategori]} · {rp(r.nominal)} · {TAHAP[r.status]}
                </span>
                {r.adaStruk ? (
                  <Button size="sm" variant="outline" onClick={() => bukaPeriksa(r)}>
                    Lihat struk
                  </Button>
                ) : (
                  <span className="text-steel">Tanpa foto struk (klaim lama)</span>
                )}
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

      <LembarBawah
        pusat
        ukuran="lebar"
        tutupLuar={false}
        pulihkanFokus={!fokusOk}
        terbuka={periksa !== null}
        tutup={tutupPeriksa}
        judul={periksa ? `Struk · ${periksa.oleh} · ${LABEL_KATEGORI[periksa.kategori]}` : 'Struk'}
        sibuk={sibuk}
      >
        {periksa && (
          <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start md:gap-4">
            <div className="flex flex-col gap-1 md:col-start-2 md:row-start-1">
              <span className="text-[22px] font-semibold tracking-tight text-ink">{rp(periksa.nominal)}</span>
              <span className="text-sm text-steel">
                {periksa.tanggal} · {LABEL_KATEGORI[periksa.kategori]}
              </span>
              <span className="text-xs text-steel">
                Terpakai {LABEL_KATEGORI[periksa.kategori]} bulan ini: {rp(akumulasiKlaim(periksa.kategori, periksa.bulan, daftar.filter((d) => d.oleh === periksa.oleh)))}
              </span>
            </div>

            <div className="min-w-0 md:col-start-1 md:row-span-2 md:row-start-1">
              <FotoStruk klaim={periksa} ringkas={tolakPanel} kelasFoto="md:max-h-[65dvh]" />
            </div>

            {periksaBisaPutus && (
              <div className="flex flex-col gap-3 md:col-start-2 md:row-start-2">
                {tolakPanel ? (
                  <>
                    <Label>
                      Alasan untuk kru
                      <Textarea
                        value={notaPanel}
                        onChange={(e) => setNotaPanel(e.target.value)}
                        placeholder="Contoh: struk tidak terbaca atau nominal tidak sesuai"
                        rows={2}
                      />
                    </Label>
                    {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
                    <div className="flex gap-2">
                      <Button
                        onClick={() => void putuskan(periksa.id, false, tahapPeriksa, notaPanel.trim())}
                        disabled={sibuk || notaPanel.trim() === ''}
                      >
                        Kirim penolakan
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setSalah('');
                          setTolakPanel(false);
                          setNotaPanel('');
                        }}
                        disabled={sibuk}
                      >
                        Batal
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
                    <div className="flex gap-2">
                      <Button onClick={() => void putuskan(periksa.id, true, tahapPeriksa)} disabled={sibuk}>
                        <Check size={16} aria-hidden /> Setuju ({tahapPeriksa === 'kepala' ? 'kepala' : 'HR'})
                      </Button>
                      <Button variant="outline" onClick={() => { setSalah(''); setTolakPanel(true); }} disabled={sibuk}>
                        <X size={16} aria-hidden /> Tolak
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </LembarBawah>
    </div>
  );
}
