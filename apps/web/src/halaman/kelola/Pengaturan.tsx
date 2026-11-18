import { useEffect, useRef } from 'react';
import { NavLink, useParams } from 'react-router';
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
  // Bring the current topic pill into view on phones (later topics start off-screen).
  useEffect(() => {
    pil.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [topikAktif]);

  return (
    <div className="flex flex-col gap-6">
      {/* Each topic renders its own title, so the page header stays generic. */}
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-ink">Pengaturan</h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Aturan kedai dan venue per topik. Tekan &ldquo;Ubah&rdquo; pada kartu untuk mengganti setelan.
        </p>
      </div>

      <nav ref={pil} aria-label="Topik pengaturan" className="-mx-4 flex max-w-[100vw] gap-2 overflow-x-auto px-4 pb-1 md:hidden">
        {DAFTAR_TOPIK.map((t) => {
          const aktif = t.kunci === topikAktif;
          const Ikon = t.Ikon;
          return (
            <NavLink
              key={t.kunci}
              to={`/kelola/pengaturan/${t.kunci}`}
              aria-current={aktif ? 'page' : false}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-medium',
                aktif ? 'bg-brand-yellow font-semibold text-ink' : 'border border-hairline bg-canvas text-slate',
              )}
            >
              <Ikon size={18} weight={aktif ? 'bold' : 'regular'} aria-hidden />
              {t.label}
            </NavLink>
          );
        })}
      </nav>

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
