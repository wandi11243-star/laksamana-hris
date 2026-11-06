import { useState } from 'react';
import { FloppyDisk, WarningCircle } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/komponen/ui/dialog';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { muatPengaturan, simpanPergantianGaji, type PergantianGaji } from '../../lib/payroll-api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';

// How a salary change dated inside a month is paid. Same rights and the same
// warning as the component catalog: only an HRIS module admin saves it, and
// every save is a new settings version that voids an approved draft.

const PILIHAN: Record<PergantianGaji, { label: string; penjelasan: string }> = {
  prorata: {
    label: 'Dibagi per tanggal',
    penjelasan:
      'Gaji bulan itu dibagi per tanggal: gaji lama sampai sehari sebelum tanggal berlaku, gaji baru mulai tanggal itu.',
  },
  bulan_berikutnya: {
    label: 'Mulai bulan berikutnya',
    penjelasan: 'Gaji baru mulai tanggal 1 bulan berikutnya. Bulan perubahan tetap memakai gaji lama.',
  },
};

const PERINGATAN =
  'Mengubah aturan ini akan menggugurkan persetujuan draf yang berjalan. Draf perlu disetujui ulang oleh Finance.';

export function PengaturanPergantianGaji() {
  const q = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const today = useToday();
  const bolehUbah = today.data?.bolehAturKomponen === true;

  const [pilihan, setPilihan] = useState<PergantianGaji | null>(null);
  const [dialogBuka, setDialogBuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [ok, setOk] = useState('');

  const tersimpan: PergantianGaji = q.data?.pergantianGaji ?? 'bulan_berikutnya';
  const dipilih = pilihan ?? tersimpan;
  const berubah = dipilih !== tersimpan;

  const simpan = async () => {
    setSibuk(true);
    setGalat('');
    try {
      const hasil = await simpanPergantianGaji(dipilih);
      setPilihan(null);
      setOk(`Aturan pergantian gaji tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan aturan pergantian gaji.');
    } finally {
      setDialogBuka(false);
      setSibuk(false);
    }
  };

  return (
    <section aria-label="Pergantian gaji" className={cardVariants({ variant: 'fitur' })}>
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3.5 text-sm text-ink"
      >
        <WarningCircle size={20} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
        <p className="leading-snug">{PERINGATAN}</p>
      </div>

      <div className="mt-4">
        <CardTitle>Pergantian gaji di tengah bulan</CardTitle>
        <p className="mt-1 text-sm text-steel">
          Contoh: training berakhir tanggal 21 dan kontrak mulai tanggal 22. Aturan ini menentukan bagaimana bulan itu dibayar.
        </p>
        {!bolehUbah && (
          <p className="mt-1 text-xs font-medium text-steel">
            Mode hanya baca: Hanya Admin HRIS yang dapat mengubah aturan pergantian gaji.
          </p>
        )}
      </div>

      <div className="mt-3 max-w-md">
        <Label>
          Perubahan gaji di tengah bulan
          <NativeSelect
            value={dipilih}
            disabled={!bolehUbah || q.data === undefined}
            onChange={(e) => {
              setPilihan(e.target.value === 'bulan_berikutnya' ? 'bulan_berikutnya' : 'prorata');
              setOk('');
            }}
          >
            {(Object.keys(PILIHAN) as PergantianGaji[]).map((k) => (
              <option key={k} value={k}>{PILIHAN[k].label}</option>
            ))}
          </NativeSelect>
          <span className="text-xs font-normal text-steel">{PILIHAN[dipilih].penjelasan}</span>
        </Label>
      </div>

      {galat !== '' && <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{galat}</p>}
      {ok !== '' && <p role="status" className="mt-2 text-sm font-medium text-moss-dark">{ok}</p>}

      {bolehUbah && (
        <div className="mt-4">
          <Button onClick={() => setDialogBuka(true)} disabled={!berubah || sibuk}>
            <FloppyDisk size={18} aria-hidden /> Simpan aturan pergantian gaji
          </Button>
        </div>
      )}

      <Dialog isOpen={dialogBuka} onOpenChange={setDialogBuka}>
        <DialogHeader>
          <DialogTitle>Konfirmasi aturan pergantian gaji</DialogTitle>
          <DialogDescription>
            Aturan berubah dari “{PILIHAN[tersimpan].label}” menjadi “{PILIHAN[dipilih].label}”.
          </DialogDescription>
        </DialogHeader>
        <div
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
        >
          <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
          <p className="leading-snug">{PERINGATAN}</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDialogBuka(false)} disabled={sibuk}>
            Batal
          </Button>
          <Button variant="default" onClick={() => void simpan()} disabled={sibuk}>
            {sibuk ? 'Menyimpan...' : 'Ya, simpan aturan'}
          </Button>
        </DialogFooter>
      </Dialog>
    </section>
  );
}
