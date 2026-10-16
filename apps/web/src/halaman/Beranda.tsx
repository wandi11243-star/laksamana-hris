import { Link } from 'react-router';
import { useAuth } from '../lib/auth';

// PR3 shell: greeting plus pointers. PR5 builds the full Beranda
// (shift, MASUK/PULANG, Perlu perhatian, saldo).
export function Beranda() {
  const { sesi } = useAuth();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Halo, {sesi?.nama ?? 'kru'}.</h1>
      <p className="text-sm text-bisik">Layar Beranda lengkap (jadwal hari ini dan Perlu perhatian) segera hadir.</p>
      <Link to="/kelola" className="grid min-h-11 place-items-center rounded border border-garis px-3 text-sm font-medium">
        Kelola
      </Link>
    </div>
  );
}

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
