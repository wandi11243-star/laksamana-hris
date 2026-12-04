import { lazy, Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { TataLetakKelola } from './komponen/TataLetakKelola';
import { TataLetakKru } from './komponen/TataLetakKru';
import { Beranda } from './halaman/Beranda';
import { AbsenDw } from './halaman/dw/AbsenDw';
import { JadwalSaya } from './halaman/dw/JadwalSaya';
import { RiwayatDw } from './halaman/dw/RiwayatDw';
import { UpahDw } from './halaman/dw/UpahDw';
import { PilihBeranda, PilihLayar } from './halaman/dw/PilihLayar';
import { ProfilDwSaya } from './halaman/dw/ProfilDwSaya';
import { PermintaanTenaga } from './halaman/PermintaanTenaga';
import { TidakKetemu } from './halaman/SegeraHadir';
import { Absen } from './halaman/Absen';
import { DaftarWajah } from './halaman/DaftarWajah';
import { Direktori } from './halaman/Direktori';
import { Jadwal } from './halaman/JadwalHalaman';
import { LengkapiWajah } from './halaman/LengkapiWajah';
import { Kalibrasi } from './halaman/Kalibrasi';
import { Kalender } from './halaman/Kalender';
import { Masuk } from './halaman/Masuk';
import { Onboarding } from './halaman/Onboarding';
import { Pengajuan } from './halaman/Pengajuan';
import { Persetujuan } from './halaman/Persetujuan';
import { Pengumuman } from './halaman/Pengumuman';
import { Profil } from './halaman/Profil';
import { Riwayat } from './halaman/Riwayat';
import { RosterTim } from './halaman/RosterTim';
import { Skor } from './halaman/Skor';
import { TiketLayar } from './halaman/Tiket';
import { AktivitasRoster } from './halaman/kelola/AktivitasRoster';
import { BerandaKelola } from './halaman/kelola/Beranda';
import { Delegasi } from './halaman/kelola/Delegasi';
import { Disiplin } from './halaman/kelola/Disiplin';
import { KotakKeputusan } from './halaman/kelola/KotakKeputusan';
import { KoreksiAbsenKelola } from './halaman/kelola/KoreksiAbsenKelola';
import { PengajuanKelola } from './halaman/kelola/PengajuanKelola';
import { PerubahanProfilKelola } from './halaman/kelola/PerubahanProfilKelola';
import { Kpi } from './halaman/kelola/Kpi';
import { OnboardingKelola } from './halaman/kelola/OnboardingKelola';
import { Penilaian } from './halaman/kelola/Penilaian';
import { Rekap } from './halaman/kelola/Rekap';
import { DetailLamaranHalaman, Rekrutmen } from './halaman/kelola/Rekrutmen';
import { Saldo } from './halaman/kelola/Saldo';
import { SkorKelola } from './halaman/kelola/SkorKelola';
import { Lembur } from './halaman/Lembur';
import { Klaim } from './halaman/Klaim';
import { SlipGaji } from './halaman/SlipGaji';
import { PayrollLembur } from './halaman/kelola/PayrollLembur';
import { PayrollKlaim } from './halaman/kelola/PayrollKlaim';
import { PayrollLaporan } from './halaman/kelola/PayrollLaporan';
import { PayrollRun } from './halaman/kelola/PayrollRun';
import { PayrollStruktur } from './halaman/kelola/PayrollStruktur';
import { PayrollStrukturMassal } from './halaman/kelola/PayrollStrukturMassal';
import { UpahHarian } from './halaman/kelola/UpahHarian';
import { PenjagaPayroll } from './halaman/kelola/PenjagaPayroll';
import { DaftarKaryawan } from './halaman/kelola/karyawan/DaftarKaryawan';
import { PekerjaHarian } from './halaman/kelola/dw/PekerjaHarian';
import { ProfilDw } from './halaman/kelola/karyawan/ProfilDw';
import { ProfilKaryawan } from './halaman/kelola/karyawan/ProfilKaryawan';
import { TambahKaryawan } from './halaman/kelola/karyawan/TambahKaryawan';
import { Organisasi } from './halaman/kelola/Organisasi';
import { Shift } from './halaman/kelola/Shift';
import { Roster } from './halaman/kelola/Roster';
import { ImporRosterTalenta } from './halaman/kelola/ImporRosterTalenta';
import { Pengaturan } from './halaman/kelola/Pengaturan';
import { TiketKelola } from './halaman/kelola/TiketKelola';
import { Penjaga } from './halaman/Penjaga';
import { Siapkan } from './halaman/Siapkan';
import { PenyediaAuth } from './lib/auth';
import { queryClient } from './lib/query';
import './gaya/token.css';
import './gaya/gerak.css';

// Lazy-loaded public user guide so daily crew attendance loads stay lean.
const PanduanHalaman = lazy(() => import('./halaman/panduan/Panduan'));

function PanduanPublik() {
  return (
    <Suspense fallback={<p role="status" className="p-6 text-sm text-steel">Memuat panduan…</p>}>
      <PanduanHalaman />
    </Suspense>
  );
}

// Path routing, never hash: on iOS standalone a hash change can drop
// camera permission.
const AksesDemo = lazy(() => import('./halaman/kelola/AksesDemo').then((m) => ({ default: m.AksesDemo })));

const TeamsDemo = lazy(() => import('./halaman/kelola/AksesDemo').then((m) => ({ default: m.TeamsDemo })));

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PenyediaAuth>
        <BrowserRouter>
          <Routes>
            <Route path="/masuk" element={<Masuk />} />
            <Route path="/panduan" element={<PanduanPublik />} />
            <Route path="/panduan/:bab" element={<PanduanPublik />} />
            <Route element={<Penjaga />}>
              {import.meta.env.DEV && import.meta.env.VITE_AKSES_DEMO === '1' && (
                <Route path="demo/teams" element={<Suspense fallback={<p role="status">Memuat Teams?</p>}><TeamsDemo /></Suspense>} />
              )}
              <Route path="siapkan" element={<Siapkan />} />
              <Route element={<TataLetakKru />}>
                <Route index element={<PilihBeranda kru={<Beranda />} />} />
                <Route path="absen" element={<PilihLayar kru={<Absen />} dw={<AbsenDw />} />} />
                <Route path="jadwal-saya" element={<JadwalSaya />} />
                <Route path="daftar-wajah" element={<DaftarWajah />} />
                <Route path="lengkapi-wajah" element={<LengkapiWajah />} />
                <Route path="riwayat" element={<PilihLayar kru={<Riwayat />} dw={<RiwayatDw />} />} />
                <Route path="upah-saya" element={<PilihLayar kru={<Navigate to="/" replace />} dw={<UpahDw />} />} />
                <Route path="jadwal" element={<Jadwal />} />
                <Route path="kalender" element={<Kalender />} />
                <Route path="pengajuan/*" element={<Pengajuan />} />
                <Route path="roster" element={<RosterTim />} />
                <Route path="direktori" element={<Direktori />} />
                <Route path="persetujuan" element={<Persetujuan />} />
                <Route path="permintaan-tenaga" element={<PermintaanTenaga />} />
                <Route path="skor" element={<Skor />} />
                <Route path="tiket" element={<TiketLayar />} />
                <Route path="profil" element={<PilihLayar kru={<Profil />} dw={<ProfilDwSaya />} />} />
                <Route path="onboarding" element={<Onboarding />} />
                <Route path="pengumuman" element={<Pengumuman />} />
                <Route path="lembur" element={<Lembur />} />
                <Route path="klaim" element={<Klaim />} />
                <Route path="slip" element={<SlipGaji />} />
                <Route path="slip/:kruId" element={<SlipGaji />} />
              </Route>
              <Route path="kelola" element={<TataLetakKelola />}>
                <Route index element={<BerandaKelola />} />
                {import.meta.env.DEV && import.meta.env.VITE_AKSES_DEMO === '1' && <Route path="akses" element={<Suspense fallback={<p role="status">Memuat akses?</p>}><AksesDemo /></Suspense>} />}
                <Route path="keputusan" element={<KotakKeputusan />} />
                {/* The five old decision screens live in the inbox now. */}
                <Route path="antrean" element={<Navigate to="/kelola/keputusan?jenis=absen" replace />} />
                <Route path="pengajuan" element={<Navigate to="/kelola/keputusan?jenis=pengajuan" replace />} />
                <Route path="koreksi-absen" element={<Navigate to="/kelola/keputusan?jenis=koreksi" replace />} />
                {/* Decision history per kind, linked from the inbox. */}
                <Route path="riwayat/pengajuan" element={<PengajuanKelola />} />
                <Route path="riwayat/koreksi-absen" element={<KoreksiAbsenKelola />} />
                <Route path="riwayat/perubahan-profil" element={<PerubahanProfilKelola />} />
                <Route path="tiket" element={<TiketKelola />} />
                <Route path="pengaturan" element={<Navigate to="/kelola/pengaturan/absensi" replace />} />
                <Route path="pengaturan/:topik" element={<Pengaturan />} />
                {/* Legacy route redirects to unified Pengaturan topics */}
                <Route path="aturan-izin" element={<Navigate to="/kelola/pengaturan/cuti" replace />} />
                <Route path="lokasi" element={<Navigate to="/kelola/pengaturan/lokasi" replace />} />
                <Route path="disiplin" element={<Disiplin />} />
                {/* HR-only (F12): same full-scope gate as the payroll screens. */}
                <Route path="delegasi" element={<PenjagaPayroll><Delegasi /></PenjagaPayroll>} />
                <Route path="kalender" element={<Navigate to="/kelola/pengaturan/libur" replace />} />
                <Route path="kpi" element={<Kpi />} />
                <Route path="onboarding" element={<OnboardingKelola />} />
                <Route path="penilaian" element={<Penilaian />} />
                <Route path="rekap" element={<Rekap />} />
                <Route path="rekrutmen/*" element={<Rekrutmen />} />
                <Route path="rekrutmen/lamaran/:id" element={<DetailLamaranHalaman />} />
                <Route path="saldo" element={<Saldo />} />
                <Route path="skor" element={<SkorKelola />} />
                <Route path="roster/impor" element={<ImporRosterTalenta />} />
                <Route path="uang-makan" element={<Navigate to="/kelola/rekap" replace />} />
                <Route path="payroll/pengaturan" element={<Navigate to="/kelola/pengaturan/gaji" replace />} />
                <Route path="payroll/struktur" element={<PenjagaPayroll><PayrollStruktur /></PenjagaPayroll>} />
                <Route path="payroll/struktur/massal" element={<PenjagaPayroll><PayrollStrukturMassal /></PenjagaPayroll>} />
                <Route path="payroll/lembur" element={<PenjagaPayroll kepalaBoleh><PayrollLembur /></PenjagaPayroll>} />
                <Route path="payroll/klaim" element={<PenjagaPayroll kepalaBoleh><PayrollKlaim /></PenjagaPayroll>} />
                <Route path="payroll/run" element={<PenjagaPayroll financeBoleh><PayrollRun /></PenjagaPayroll>} />
                <Route path="payroll/upah-harian" element={<PenjagaPayroll><UpahHarian /></PenjagaPayroll>} />
                <Route path="payroll/slip/:userId" element={<PenjagaPayroll financeBoleh><SlipGaji kelola /></PenjagaPayroll>} />
                <Route path="payroll/laporan" element={<PenjagaPayroll financeBoleh><PayrollLaporan /></PenjagaPayroll>} />
                {/* ADR-0012 placeholders (issue #23): replaced by issues
                    #24–#28 with the real screens. */}
                <Route path="karyawan" element={<DaftarKaryawan />} />
                <Route path="karyawan/baru" element={<TambahKaryawan />} />
                <Route path="karyawan/dw/:dwId" element={<ProfilDw />} />
                <Route path="karyawan/:userId" element={<ProfilKaryawan />} />
                <Route path="perubahan-profil" element={<Navigate to="/kelola/keputusan?jenis=profil" replace />} />
                <Route path="dw" element={<PekerjaHarian />} />
                <Route path="organisasi" element={<Organisasi />} />
                <Route path="struktur" element={<Navigate to="/kelola/organisasi" replace />} />
                <Route path="divisi" element={<Navigate to="/kelola/organisasi" replace />} />
                <Route path="jabatan" element={<Navigate to="/kelola/organisasi" replace />} />
                <Route path="roster" element={<Roster />} />
                <Route path="roster/aktivitas" element={<AktivitasRoster />} />
                <Route path="shift" element={<Shift />} />
              </Route>
              <Route path="dev/kalibrasi" element={<Kalibrasi />} />
            </Route>
            <Route path="*" element={<TidakKetemu />} />
          </Routes>
        </BrowserRouter>
      </PenyediaAuth>
    </QueryClientProvider>
  );
}
