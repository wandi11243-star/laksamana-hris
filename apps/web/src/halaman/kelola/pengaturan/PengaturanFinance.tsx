import { useState } from 'react';
import { FloppyDisk, Plus, ShieldCheck, Trash } from '@phosphor-icons/react';
import type { HrisSettings, PenggunaResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { StatusAsync, useDaring } from '../../../komponen/StatusAsync';

// Manage Finance verification access: saved to HrisSettings via /hris/settings.
// Finance members review and approve drafted payroll runs.
export function PengaturanFinance() {
  const settingsQ = useQueryAman(['hris-settings-finance'], () => klien.get<HrisSettings>('/hris/settings'));
  const orangQ = useQueryAman(['hris-pengguna'], () => klien.get<PenggunaResponse>('/hris/pengguna'));
  const [daftar, setDaftar] = useState<string[] | null>(null);
  const [pilih, setPilih] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const daring = useDaring();

  if (settingsQ.isPending || settingsQ.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-[20px] font-semibold tracking-tight text-ink">Akses Finance</h2>
        <StatusAsync
          status={settingsQ.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat daftar Finance."
          cobaLagi={() => settingsQ.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const mentah = settingsQ.data.finance;
  const tersimpan = Array.isArray(mentah) ? mentah.map((x) => String(x)) : [];
  const aktif = daftar ?? tersimpan;
  const orang = orangQ.data?.pengguna ?? [];
  const nama = (id: string): string => orang.find((o) => o.id === id)?.nama ?? id;
  const sisa = orang.filter((o) => !aktif.includes(o.id));

  const tambah = () => {
    if (pilih === '') return;
    setDaftar([...aktif, pilih]);
    setPilih('');
    setOk('');
  };

  const hapus = (id: string) => {
    setDaftar(aktif.filter((x) => x !== id));
    setOk('');
  };

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await klien.put<HrisSettings>('/hris/settings', { data: { finance: aktif } });
      const balik = hasil && Array.isArray(hasil.finance) ? hasil.finance.map((x) => String(x)) : aktif;
      setDaftar(balik);
      setOk('Daftar Finance tersimpan.');
      void settingsQ.refetch();
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan daftar Finance.');
      setOk('');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6 xl:max-w-none">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-ink">Akses Finance</h2>
        <p className="mt-1 text-sm text-steel">
          Daftar staf Finance yang berhak memeriksa, menyetujui, atau mengembalikan draf penggajian bulanan ke HR.
        </p>
      </div>

      <section aria-label="Akses Finance" className={cardVariants()}>
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-light text-ink"
          >
            <ShieldCheck size={20} weight="duotone" />
          </span>
          <CardTitle>Siapa saja yang memiliki akses verifikasi Finance?</CardTitle>
        </div>
        <p className="mt-1 text-sm text-steel">
          Finance memeriksa draf gaji: menyetujui atau mengembalikannya ke HR dengan catatan. Daftar kosong membuat persetujuan ditolak.
        </p>
        <p className="mt-1 text-xs text-steel">
          Penyusun draf terakhir tidak bisa menyetujui drafnya sendiri demi kepatuhan dual-control.
        </p>

        <CardContent className="mt-4">
          {aktif.length === 0 ? (
            <div className="rounded-xl border border-dashed border-hairline p-4 text-center text-sm text-steel">
              Belum ada staf Finance yang ditunjuk. Persetujuan draf payroll tidak dapat diproses.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {aktif.map((id) => (
                <li
                  key={id}
                  className="flex items-center justify-between rounded-xl border border-hairline bg-surface px-4 py-2.5 text-sm text-ink"
                >
                  <span className="font-medium">
                    {nama(id)} <span className="font-mono text-xs text-steel">({id})</span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => hapus(id)}
                    aria-label={`Hapus Finance ${nama(id)}`}
                    className="text-destructive hover:bg-destructive/10"
                  >
                    <Trash size={16} aria-hidden />
                    Hapus
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex flex-wrap items-end gap-2">
            <Label className="min-w-[220px] flex-1">
              Tambah staf Finance
              <NativeSelect
                value={pilih}
                onChange={(e) => setPilih(e.target.value)}
                aria-label="Pilih orang Finance"
              >
                <option value="">Pilih staf...</option>
                {sisa.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nama}
                    {o.divisi ? ` · ${o.divisi}` : ''}
                  </option>
                ))}
              </NativeSelect>
            </Label>
            <Button
              variant="outline"
              onClick={tambah}
              disabled={pilih === ''}
              className="min-h-[44px] shrink-0 gap-1"
            >
              <Plus size={16} aria-hidden /> Tambah
            </Button>
          </div>

          {orangQ.isError && (
            <p className="mt-2 text-xs text-steel">
              Daftar orang tidak termuat, namun staf yang sudah tersimpan tetap dapat dihapus.
            </p>
          )}

          {salah !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>}
          {ok !== '' && <p role="status" className="mt-2 text-sm font-medium text-moss-dark">{ok}</p>}

          <div className="mt-5 border-t border-hairline-soft pt-4">
            <Button onClick={() => void simpan()} disabled={sibuk} className="min-h-[44px] gap-2">
              <FloppyDisk size={18} aria-hidden />
              {sibuk ? 'Menyimpan…' : 'Simpan daftar Finance'}
            </Button>
          </div>
        </CardContent>
      </section>
    </div>
  );
}
