import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, FloppyDisk, Plus, Trash } from '@phosphor-icons/react';
import { pesanError, type JenisPengajuan, type ProfilResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { cn } from '@/lib/utils';
import { AlurSaya } from '../../komponen/AlurSaya';
import { JenisIzinKelola } from './JenisIzinKelola';
import { Pilih } from '../../komponen/Pilih';
import { StatusAsync } from '../../komponen/StatusAsync';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import {
  ATURAN_OPSI,
  JENIS_OPSI,
  PERAN_OPSI,
  badanSimpan,
  pratinjauLokal,
  queryPratinjau,
  rentangHari,
  type AturanTahap,
  type PeranTahap,
  type PratinjauJawab,
  type TahapIzin,
} from './aturan-izin';

// Manage screen for leave approval policy per (division x kind): an ordered
// stage builder plus a live path preview from GET .../preview. Saving sends
// PUT /hris/izin-policy {policies:[...]}.
// Motion dial (docs/rencana-animasi.md, mode Operate): ENERGY rendah,
// RHYTHM tenang, MOTION hanya umpan-balik tekan dan transisi status.
function idAcak(): string {
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

type BarisTahap = TahapIzin & { kunci: string };

function dariPratinjau(daftar: TahapIzin[]): BarisTahap[] {
  return daftar.map((t) => ({ ...t, kunci: idAcak() }));
}

function tanggalISO(tambahHari: number): string {
  const h = new Date();
  h.setDate(h.getDate() + tambahHari);
  const b = String(h.getMonth() + 1).padStart(2, '0');
  const t = String(h.getDate()).padStart(2, '0');
  return `${h.getFullYear()}-${b}-${t}`;
}

export function AturanIzin() {
  const [jenis, setJenis] = useState<JenisPengajuan>('CUTI');
  const [dariUji, setDariUji] = useState(() => tanggalISO(0));
  const [sampaiUji, setSampaiUji] = useState(() => tanggalISO(3));
  const [baris, setBaris] = useState<BarisTahap[]>(() => dariPratinjau(pratinjauLokal('CUTI', 4)));
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  // Division scope for preview and save; empty string when the profile has
  // no division yet (server then applies the global default).
  const profil = useQueryAman(['profil'], () => klien.get<ProfilResponse>('/hris/me/profile'));
  const divisiId = profil.data?.divisi?.id ?? '';

  const hariUji = rentangHari(dariUji, sampaiUji);
  const pratinjau = useQueryAman(['aturan-izin-pratinjau', divisiId, jenis, dariUji, sampaiUji], async (): Promise<TahapIzin[]> => {
    try {
      const jawab = await klien.get<PratinjauJawab>(queryPratinjau(divisiId, jenis, dariUji, sampaiUji));
      if (Array.isArray(jawab.tahapan) && jawab.tahapan.length > 0) return jawab.tahapan;
    } catch {
      // Network error: fall back to the local default.
    }
    return pratinjauLokal(jenis, hariUji);
  }, { enabled: dariUji !== '' });

  // Reseed the draft when the kind changes so the builder always starts
  // from the default for that kind.
  useEffect(() => {
    setBaris(dariPratinjau(pratinjauLokal(jenis, hariUji)));
    setSalah('');
    setOk('');
  }, [jenis]);

  const ubahBaris = (kunci: string, patch: Partial<BarisTahap>) => {
    setBaris((lama) => lama.map((b) => (b.kunci === kunci ? { ...b, ...patch } : b)));
  };

  const geser = (kunci: string, arah: -1 | 1) => {
    setBaris((lama) => {
      const i = lama.findIndex((b) => b.kunci === kunci);
      const j = i + arah;
      if (i < 0 || j < 0 || j >= lama.length) return lama;
      const salin = [...lama];
      const pindah = salin.splice(i, 1)[0];
      if (!pindah) return lama;
      salin.splice(j, 0, pindah);
      return salin.map((b, n) => ({ ...b, urutan: n + 1 }));
    });
  };

  const tambah = () => {
    setBaris((lama) => [
      ...lama,
      { kunci: idAcak(), urutan: lama.length + 1, peran: 'HR' as PeranTahap, aturan: 'SATU_CUKUP' as AturanTahap, min_hari: null },
    ]);
  };

  const hapus = (kunci: string) => {
    setBaris((lama) => lama.filter((b) => b.kunci !== kunci).map((b, n) => ({ ...b, urutan: n + 1 })));
  };

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const nama = `Aturan ${JENIS_OPSI.find((o) => o.kunci === jenis)?.label ?? jenis}`;
      await klien.put('/hris/izin-policy', badanSimpan(divisiId, jenis, nama, baris));
      setOk('Aturan tersimpan.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan aturan.');
    } finally {
      setSibuk(false);
    }
  };

  const jalur = pratinjau.data ?? pratinjauLokal(jenis, hariUji);
  const daring = typeof navigator === 'undefined' || navigator.onLine;
  const statusPratinjau = pratinjau.isPending ? 'memuat' : pratinjau.isError ? 'gagal' : 'siap';
  const judulJenis = JENIS_OPSI.find((o) => o.kunci === jenis)?.label ?? jenis;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[28px] font-medium tracking-tight text-ink">Aturan izin</h1>
        <p className="mt-1 text-sm text-steel">
          Susun tahap persetujuan per jenis pengajuan. Pengajuan yang sudah berjalan memakai aturan lama.
        </p>
      </div>

      <JenisIzinKelola />

      <Card>
        <CardHeader>
          <CardTitle>Jenis dan tanggal uji</CardTitle>
          <CardDescription>Pratinjau jalur di bawah mengikuti jenis dan rentang tanggal ini.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Pilih
              ukuran="form"
              label="Jenis"
              nilai={jenis}
              ubah={(v) => setJenis(v as JenisPengajuan)}
              opsi={JENIS_OPSI.map((o) => ({ kunci: o.kunci, label: o.label }))}
            />
            <Label>
              Uji dari
              <Input type="date" value={dariUji} onChange={(e) => setDariUji(e.target.value)} />
            </Label>
            <Label>
              Uji sampai
              <Input type="date" value={sampaiUji} min={dariUji} onChange={(e) => setSampaiUji(e.target.value)} />
            </Label>
          </div>
        </CardContent>
      </Card>

      <section aria-label="Pratinjau jalur" className={cardVariants()}>
        <h2 className="text-base font-semibold text-ink">Pratinjau jalur</h2>
        <p className="mt-0.5 text-sm text-steel">
          {judulJenis} · {hariUji} hari · {jalur.length} tahap
        </p>
        <div className="mt-3">
          <StatusAsync
            status={statusPratinjau}
            kosong={jalur.length === 0}
            salah="Gagal memuat pratinjau jalur."
            cobaLagi={() => void pratinjau.refetch()}
            offline={!daring}
          >
            {() => <AlurSaya tahapan={jalur} />}
          </StatusAsync>
        </div>
      </section>

      <section aria-label="Tahap persetujuan" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">
            Tahap persetujuan <span className="font-normal text-steel">· {baris.length} tahap</span>
          </h2>
          <Button variant="outline" size="sm" onClick={tambah}>
            <Plus size={16} aria-hidden />
            Tambah tahap
          </Button>
        </div>

        <StatusAsync
          status="siap"
          kosong={baris.length === 0}
          salah=""
          cobaLagi={() => void pratinjau.refetch()}
          offline={false}
        >
          {() => (
            <ol className="flex list-none flex-col gap-3 p-0">
              {baris.map((b) => (
                <li key={b.kunci} className={cn(cardVariants(), 'p-4 sm:p-5')}>
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-on-dark"
                    >
                      {b.urutan}
                    </span>
                    <p className="text-sm font-semibold text-ink">Tahap {b.urutan}</p>
                    <div className="ml-auto flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon" onClick={() => geser(b.kunci, -1)} disabled={b.urutan <= 1} aria-label={`Naikkan tahap ${b.urutan}`}>
                        <ArrowUp size={18} aria-hidden />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => geser(b.kunci, 1)} disabled={b.urutan >= baris.length} aria-label={`Turunkan tahap ${b.urutan}`}>
                        <ArrowDown size={18} aria-hidden />
                      </Button>
                      <Button variant="bahaya" size="icon" onClick={() => hapus(b.kunci)} aria-label={`Hapus tahap ${b.urutan}`}>
                        <Trash size={18} aria-hidden />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Label>
                      Peran pemutus
                      <NativeSelect
                        value={b.peran}
                        onChange={(e) => ubahBaris(b.kunci, { peran: e.target.value as PeranTahap })}
                      >
                        {PERAN_OPSI.map((o) => (
                          <option key={o.kunci} value={o.kunci}>{o.label}</option>
                        ))}
                      </NativeSelect>
                    </Label>
                    <Label>
                      Aturan
                      <NativeSelect
                        value={b.aturan}
                        onChange={(e) => ubahBaris(b.kunci, { aturan: e.target.value as AturanTahap })}
                      >
                        {ATURAN_OPSI.map((o) => (
                          <option key={o.kunci} value={o.kunci}>{o.label}</option>
                        ))}
                      </NativeSelect>
                    </Label>
                    <Label>
                      Berlaku dari (hari)
                      <Input
                        type="number"
                        min={1}
                        value={b.min_hari ?? ''}
                        placeholder="Selalu"
                        onChange={(e) => ubahBaris(b.kunci, {
                          min_hari: e.target.value === '' ? null : Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        })}
                      />
                    </Label>
                  </div>
                  <p className="mt-2 text-xs text-steel">
                    {b.min_hari == null
                      ? 'Berlaku untuk semua durasi pengajuan.'
                      : `Hanya berlaku untuk pengajuan ${b.min_hari} hari atau lebih.`}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </StatusAsync>
      </section>

      <Card variant="teal" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void simpan()} disabled={sibuk || baris.length === 0}>
            <FloppyDisk size={18} aria-hidden />
            {sibuk ? 'Menyimpan…' : 'Simpan aturan'}
          </Button>
          <p className="text-sm text-steel">{baris.length} tahap akan disimpan untuk {judulJenis}.</p>
        </div>
        {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
        {ok !== '' && <p role="status" className="mt-2 text-sm font-medium text-ink">{ok}</p>}
      </Card>
    </div>
  );
}
