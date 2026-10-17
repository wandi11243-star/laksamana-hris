import { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router';
import { pemeriksaanCepat } from '../lib/data';

// Data gate (D2): every crew route below waits for usable face data. A
// complete older revision passes too; /kelola/*, /masuk and /siapkan stay
// outside this guard.
export function PenjagaData() {
  const [siap, setSiap] = useState<boolean | null>(null);

  useEffect(() => {
    let hidup = true;
    void pemeriksaanCepat().then((k) => {
      if (hidup) setSiap(k.siap);
    });
    return () => {
      hidup = false;
    };
  }, []);

  if (siap === null) {
    return (
      <p role="status" className="p-4 text-sm text-steel">
        Memeriksa data…
      </p>
    );
  }
  if (!siap) return <Navigate to="/siapkan" replace />;
  return <Outlet />;
}
