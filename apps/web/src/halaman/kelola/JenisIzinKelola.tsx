import { useState } from 'react';
import { FloppyDisk, Plus } from '@phosphor-icons/react';
import { pesanError, type JenisIzin } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { StatusAsync } from '../../komponen/StatusAsync';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';

type IsiJenis = Pick<JenisIzin, 'nama' | 'dibayar' | 'wajib_bukti' | 'aktif'>;

const KOSONG: IsiJenis = { nama: '', dibayar: false, wajib_bukti: true, aktif: true };

function pesan(e: unknown, cadangan: string): string {
  return e instanceof ApiError ? pesanError(e.code, e.message) : cadangan;
}

function BarisJenis({ jenis, simpan, sibuk }: { jenis: JenisIzin; simpan: (id: string, isi: IsiJenis) => Promise<boolean>; sibuk: boolean }) {
  const [draf, setDraf] = useState<IsiJenis | null>(null);
  const isi = draf ?? jenis;
  const ubah = (patch: Partial<IsiJenis>) => setDraf({ nama: isi.nama, dibayar: isi.dibayar, wajib_bukti: isi.wajib_bukti, aktif: isi.aktif, ...patch });
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-hairline-soft bg-card p-4 md:flex-row md:flex-wrap md:items-end">
      <Label className="md:min-w-56 md:flex-1">
        Nama izin
        <Input value={isi.nama} onChange={(e) => ubah({ nama: e.target.value })} />
      </Label>
      <div className="flex flex-wrap gap-x-4 gap-y-1 md:pb-2">
        <Checkbox isSelected={isi.dibayar} onChange={(v) => ubah({ dibayar: v })}>Dibayar</Checkbox>
        <Checkbox isSelected={isi.wajib_bukti} onChange={(v) => ubah({ wajib_bukti: v })}>Wajib bukti</Checkbox>
        <Checkbox isSelected={isi.aktif} onChange={(v) => ubah({ aktif: v })}>Aktif</Checkbox>
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={draf === null || sibuk || isi.nama.trim() === ''}
        onClick={() => { void simpan(jenis.id, isi).then((ok) => { if (ok) setDraf(null); }); }}
      >
        <FloppyDisk size={16} aria-hidden /> Simpan
      </Button>
    </li>
  );
}

// HR decides per izin kind whether it is paid and whether proof is required.
// A change only reaches izin approved afterwards: approved ones keep their
// paid-or-not, so past pay never moves.
export function JenisIzinKelola() {
  const daftar = useQueryAman(['izin-jenis-semua'], () => klien.get<JenisIzin[]>('/hris/izin-jenis?semua=1'));
  const [baru, setBaru] = useState<IsiJenis>(KOSONG);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const simpan = async (id: string, isi: IsiJenis): Promise<boolean> => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const body = { nama: isi.nama.trim(), dibayar: isi.dibayar, wajib_bukti: isi.wajib_bukti, aktif: isi.aktif };
      if (id === '') await klien.post('/hris/izin-jenis', body);
      else await klien.put(`/hris/izin-jenis/${encodeURIComponent(id)}`, body);
      setOk(`Jenis izin ${body.nama} tersimpan.`);
      void daftar.refetch();
      return true;
    } catch (e) {
      setSalah(pesan(e, 'Gagal menyimpan jenis izin.'));
      return false;
    } finally {
      setSibuk(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Jenis izin</CardTitle>
        <CardDescription>
          Atur izin mana yang dibayar dan mana yang memotong gaji. Perubahan berlaku untuk izin yang disetujui setelahnya.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
        <StatusAsync
          status={daftar.isPending ? 'memuat' : daftar.isError ? 'gagal' : 'siap'}
          kosong={false}
          salah="Gagal memuat jenis izin."
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >
          {() => (
            <ul className="flex flex-col gap-2">
              {(daftar.data ?? []).map((j) => (
                <BarisJenis key={`${j.id}-${j.berubah}`} jenis={j} simpan={simpan} sibuk={sibuk} />
              ))}
            </ul>
          )}
        </StatusAsync>
        <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-hairline p-4 md:flex-row md:flex-wrap md:items-end">
          <Label className="md:min-w-56 md:flex-1">
            Jenis izin baru
            <Input value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value })} placeholder="Contoh: Duka" />
          </Label>
          <div className="flex flex-wrap gap-x-4 gap-y-1 md:pb-2">
            <Checkbox isSelected={baru.dibayar} onChange={(v) => setBaru({ ...baru, dibayar: v })}>Dibayar</Checkbox>
            <Checkbox isSelected={baru.wajib_bukti} onChange={(v) => setBaru({ ...baru, wajib_bukti: v })}>Wajib bukti</Checkbox>
          </div>
          <Button
            size="sm"
            disabled={sibuk || baru.nama.trim() === ''}
            onClick={() => { void simpan('', baru).then((berhasil) => { if (berhasil) setBaru(KOSONG); }); }}
          >
            <Plus size={16} aria-hidden /> Tambah
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
