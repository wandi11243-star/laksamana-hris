import { Link } from 'react-router';
import { Button } from '@/komponen/ui/button';

export function SegeraHadir({ judul }: { judul: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="judul-halaman text-ink">{judul}</h1>
      <p className="text-base text-steel">Layar ini segera hadir.</p>
    </div>
  );
}

export function TidakKetemu() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="judul-halaman text-ink">Halaman tidak ada.</h1>
      <p className="text-base text-steel">
        Kembali ke{' '}
        <Button asChild variant="link">
          <Link to="/">Beranda</Link>
        </Button>
        .
      </p>
    </div>
  );
}
