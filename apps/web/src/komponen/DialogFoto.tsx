import { Dialog, DialogClose } from '@/komponen/ui/dialog';

export interface FotoTerbuka {
  url: string;
  nama: string;
}

// Full-screen photo viewer for HR (Antrean, Wajah). Its own dialog, so it
// stacks above an open decision sheet with its own focus scope; Escape, a
// tap on the dim or the button closes it. The caller owns the object URL.
export function DialogFoto({
  foto,
  alt,
  tutup,
}: {
  foto: FotoTerbuka | null;
  /** Image text prefix and dialog name, e.g. "Foto absen". */
  alt: string;
  tutup: () => void;
}) {
  return (
    <Dialog
      isOpen={foto !== null}
      onOpenChange={(buka) => {
        if (!buka) tutup();
      }}
      aria-label={foto ? `Foto ${foto.nama}` : alt}
      kelasLuar="bg-black/70"
      tombolTutup={false}
      className="grid w-fit max-w-[calc(100vw-2rem)] place-items-center gap-3 bg-transparent p-0 shadow-none"
    >
      {foto && <img src={foto.url} alt={`${alt} ${foto.nama}`} className="max-h-[80dvh] max-w-full rounded" />}
      <DialogClose variant="putih">Tutup foto</DialogClose>
    </Dialog>
  );
}
