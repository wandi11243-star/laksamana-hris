import { useEffect, useRef } from 'react';
import { NavLink, useParams } from 'react-router';
import { kelasJalurHalaman, kelasTabHalaman } from '@/komponen/ui/tabs';
import { cn } from '@/lib/utils';
import { PenjagaPayroll } from './PenjagaPayroll';
import { Lokasi } from './Lokasi';
import { KalenderKelola } from './KalenderKelola';
import { PengaturanAbsenDw } from './pengaturan/PengaturanAbsenDw';
import { PengaturanAbsensi } from './pengaturan/PengaturanAbsensi';
import { PengaturanCuti } from './pengaturan/PengaturanCuti';
import { PengaturanGaji } from './pengaturan/PengaturanGaji';
import { PengaturanLemburKlaim } from './pengaturan/PengaturanLemburKlaim';
import { PengaturanFinance } from './pengaturan/PengaturanFinance';
import { PengaturanRekrutmen } from './pengaturan/PengaturanRekrutmen';
import { DAFTAR_TOPIK, topikDari, type KunciTopik } from './pengaturan/topik';

export { DAFTAR_TOPIK, type KunciTopik } from './pengaturan/topik';

// One settings page per topic. On desktop the topics live in the Kelola
// sidebar (sub-items of Pengaturan), so the page carries no second nav;
// phones get a compact pill row because the sidebar is behind "Menu".
export function Pengaturan() {
  const { topik: topikParam } = useParams<{ topik?: string }>();
  const topikAktif: KunciTopik = topikDari(topikParam).kunci;
  const pil = useRef<HTMLElement | null>(null);
  // Bring the current topic tab into view on phones (later topics start off-screen).
  useEffect(() => {
    pil.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [topikAktif]);

  return (
    <div className="flex flex-col gap-6">
      <nav ref={pil} aria-label="Topik pengaturan" className="max-w-full overflow-x-auto pb-1">
        <div className={cn(kelasJalurHalaman, 'md:w-auto md:flex-wrap')}>
          {DAFTAR_TOPIK.map((t) => {
            const aktif = t.kunci === topikAktif;
            const Ikon = t.Ikon;
            return (
              <NavLink key={t.kunci} to={`/kelola/pengaturan/${t.kunci}`} aria-current={aktif ? 'page' : false} className={kelasTabHalaman(aktif)}>
                <Ikon size={16} aria-hidden />
                {t.label}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Each topic renders its own title, so the page header stays generic. */}
      <div>
        <h1 className="judul-halaman text-ink">Pengaturan</h1>
        <p className="mt-1 max-w-prose text-base text-steel">
          Aturan kedai dan venue per topik. Tekan &ldquo;Ubah&rdquo; pada kartu untuk mengganti setelan.
        </p>
      </div>

      <div className="min-w-0">
        {topikAktif === 'absensi' && (
          <div className="flex flex-col gap-4">
            <PengaturanAbsensi />
            <PengaturanAbsenDw />
          </div>
        )}
        {topikAktif === 'cuti' && <PengaturanCuti />}
        {topikAktif === 'gaji' && (
          <PenjagaPayroll>
            <PengaturanGaji />
          </PenjagaPayroll>
        )}
        {topikAktif === 'lembur-klaim' && (
          <PenjagaPayroll>
            <PengaturanLemburKlaim />
          </PenjagaPayroll>
        )}
        {topikAktif === 'finance' && (
          <PenjagaPayroll>
            <PengaturanFinance />
          </PenjagaPayroll>
        )}
        {topikAktif === 'lokasi' && <Lokasi />}
        {topikAktif === 'libur' && <KalenderKelola />}
        {topikAktif === 'rekrutmen' && <PengaturanRekrutmen />}
      </div>
    </div>
  );
}

export default Pengaturan;
