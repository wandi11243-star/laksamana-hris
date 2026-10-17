import { Link } from 'react-router';

export function SegeraHadir({ judul }: { judul: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">{judul}</h1>
      <p className="text-sm text-steel">Layar ini segera hadir.</p>
    </div>
  );
}

export function TidakKetemu() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Halaman tidak ada.</h1>
      <p className="text-sm text-steel">
        Kembali ke <Link to="/" className="tautan">Beranda</Link>.
      </p>
    </div>
  );
}
