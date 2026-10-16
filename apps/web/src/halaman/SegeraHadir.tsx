import { Link } from 'react-router';

export function SegeraHadir({ judul }: { judul: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-xl font-bold">{judul}</h1>
      <p className="text-sm text-bisik">Layar ini segera hadir.</p>
    </div>
  );
}

export function TidakKetemu() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-xl font-bold">Halaman tidak ada.</h1>
      <p className="text-sm text-bisik">
        Kembali ke <Link to="/">Beranda</Link>.
      </p>
    </div>
  );
}
