// Confirmation modal when navigating away from dirty form.

import { Button } from '@/komponen/ui/button';
import { Dialog } from '@/komponen/ui/dialog';

interface DialogKonfirmasiDirtyProps {
  terbuka: boolean;
  onBatal: () => void;
  onLanjut: () => void;
  namaKaryawan?: string;
}

export function DialogKonfirmasiDirty({
  terbuka,
  onBatal,
  onLanjut,
  namaKaryawan,
}: DialogKonfirmasiDirtyProps) {
  return (
    <Dialog
      isOpen={terbuka}
      onOpenChange={(open) => {
        if (!open) onBatal();
      }}
      aria-label="Konfirmasi buang perubahan"
      className="max-w-md"
    >
      <div className="flex flex-col gap-3">
        <h2 className="text-ink text-lg font-bold lg:text-xl">Perubahan belum disimpan</h2>
        <p className="text-sm text-steel">
          Ada isian struktur gaji {namaKaryawan ? `untuk ${namaKaryawan} ` : ''}yang belum disimpan.
          Jika berpindah sekarang, perubahan yang sudah Anda ketik akan dibuang.
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onBatal}>
            Batal
          </Button>
          <Button variant="bahaya" onClick={onLanjut}>
            Buang &amp; Pindah
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
