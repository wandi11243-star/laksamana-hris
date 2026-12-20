import { Suspense } from 'react';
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
import { GantiPin } from './halaman/GantiPin';
import { ProfilDwSaya } from './halaman/dw/ProfilDwSaya';
import { TidakKetemu } from './halaman/SegeraHadir';
import { Absen } from './halaman/Absen';
import { Masuk } from './halaman/Masuk';
import { Pengajuan } from './halaman/Pengajuan';
import { Profil } from './halaman/Profil';
import { Riwayat } from './halaman/Riwayat';
import { PenjagaPayroll } from './halaman/kelola/PenjagaPayroll';
import { Penjaga } from './halaman/Penjaga';
import { BatasMuat, Proses } from './komponen/Proses';
import { LayarVersiBaru } from './komponen/LayarVersiBaru';
import { PenyediaAuth } from './lib/auth';
import { halaman } from './lib/muat-halaman';
import { queryClient } from './lib/query';
import './gaya/token.css';
import './gaya/gerak.css';

// Lazy-loaded public user guide so daily crew attendance loads stay lean.
const PanduanHalaman = halaman(() => import('./halaman/panduan/Panduan').then((m) => m.default));

function PanduanPublik() {
  return (
    <Suspense fallback={null}>
      <PanduanHalaman />
    </Suspense>
  );
}

// Everything else outside the daily crew screens downloads when first opened
// (the service worker still precaches it all).
const PermintaanTenaga = halaman(() => import('./halaman/PermintaanTenaga').then((m) => m.PermintaanTenaga));
const DaftarWajah = halaman(() => import('./halaman/DaftarWajah').then((m) => m.DaftarWajah));
const Direktori = halaman(() => import('./halaman/Direktori').then((m) => m.Direktori));
const Jadwal = halaman(() => import('./halaman/JadwalHalaman').then((m) => m.Jadwal));
const LengkapiWajah = halaman(() => import('./halaman/LengkapiWajah').then((m) => m.LengkapiWajah));
const Kalibrasi = halaman(() => import('./halaman/Kalibrasi').then((m) => m.Kalibrasi));
const Kalender = halaman(() => import('./halaman/Kalender').then((m) => m.Kalender));
const Onboarding = halaman(() => import('./halaman/Onboarding').then((m) => m.Onboarding));
const Inbox = halaman(() => import('./halaman/Inbox').then((m) => m.Inbox));
const Persetujuan = halaman(() => import('./halaman/Persetujuan').then((m) => m.Persetujuan));
const Pengumuman = halaman(() => import('./halaman/Pengumuman').then((m) => m.Pengumuman));
const RosterTim = halaman(() => import('./halaman/RosterTim').then((m) => m.RosterTim));
const Skor = halaman(() => import('./halaman/Skor').then((m) => m.Skor));
const TiketLayar = halaman(() => import('./halaman/Tiket').then((m) => m.TiketLayar));
const AktivitasRoster = halaman(() => import('./halaman/kelola/AktivitasRoster').then((m) => m.AktivitasRoster));
const BerandaKelola = halaman(() => import('./halaman/kelola/Beranda').then((m) => m.BerandaKelola));
const Delegasi = halaman(() => import('./halaman/kelola/Delegasi').then((m) => m.Delegasi));
const Disiplin = halaman(() => import('./halaman/kelola/Disiplin').then((m) => m.Disiplin));
const KotakKeputusan = halaman(() => import('./halaman/kelola/KotakKeputusan').then((m) => m.KotakKeputusan));
const KoreksiAbsenKelola = halaman(() => import('./halaman/kelola/KoreksiAbsenKelola').then((m) => m.KoreksiAbsenKelola));
const PengajuanKelola = halaman(() => import('./halaman/kelola/PengajuanKelola').then((m) => m.PengajuanKelola));
const PerubahanProfilKelola = halaman(() => import('./halaman/kelola/PerubahanProfilKelola').then((m) => m.PerubahanProfilKelola));
const Kpi = halaman(() => import('./halaman/kelola/Kpi').then((m) => m.Kpi));
const OnboardingKelola = halaman(() => import('./halaman/kelola/OnboardingKelola').then((m) => m.OnboardingKelola));
const Penilaian = halaman(() => import('./halaman/kelola/Penilaian').then((m) => m.Penilaian));
const Rekap = halaman(() => import('./halaman/kelola/Rekap').then((m) => m.Rekap));
const DetailLamaranHalaman = halaman(() => import('./halaman/kelola/Rekrutmen').then((m) => m.DetailLamaranHalaman));
const Rekrutmen = halaman(() => import('./halaman/kelola/Rekrutmen').then((m) => m.Rekrutmen));
const Saldo = halaman(() => import('./halaman/kelola/Saldo').then((m) => m.Saldo));
const SkorKelola = halaman(() => import('./halaman/kelola/SkorKelola').then((m) => m.SkorKelola));
const Lembur = halaman(() => import('./halaman/Lembur').then((m) => m.Lembur));
const Klaim = halaman(() => import('./halaman/Klaim').then((m) => m.Klaim));
const SlipGaji = halaman(() => import('./halaman/SlipGaji').then((m) => m.SlipGaji));
const PayrollLembur = halaman(() => import('./halaman/kelola/PayrollLembur').then((m) => m.PayrollLembur));
const PayrollKlaim = halaman(() => import('./halaman/kelola/PayrollKlaim').then((m) => m.PayrollKlaim));
const PayrollLaporan = halaman(() => import('./halaman/kelola/PayrollLaporan').then((m) => m.PayrollLaporan));
const PayrollRun = halaman(() => import('./halaman/kelola/PayrollRun').then((m) => m.PayrollRun));
const PayrollStruktur = halaman(() => import('./halaman/kelola/PayrollStruktur').then((m) => m.PayrollStruktur));
const PayrollStrukturMassal = halaman(() => import('./halaman/kelola/PayrollStrukturMassal').then((m) => m.PayrollStrukturMassal));
const UpahHarian = halaman(() => import('./halaman/kelola/UpahHarian').then((m) => m.UpahHarian));
const DaftarKaryawan = halaman(() => import('./halaman/kelola/karyawan/DaftarKaryawan').then((m) => m.DaftarKaryawan));
const PekerjaHarian = halaman(() => import('./halaman/kelola/dw/PekerjaHarian').then((m) => m.PekerjaHarian));
const ProfilDw = halaman(() => import('./halaman/kelola/karyawan/ProfilDw').then((m) => m.ProfilDw));
const ProfilKaryawan = halaman(() => import('./halaman/kelola/karyawan/ProfilKaryawan').then((m) => m.ProfilKaryawan));
const TambahKaryawan = halaman(() => import('./halaman/kelola/karyawan/TambahKaryawan').then((m) => m.TambahKaryawan));
const Organisasi = halaman(() => import('./halaman/kelola/Organisasi').then((m) => m.Organisasi));
const TimOtomatis = halaman(() => import('./halaman/kelola/TimOtomatis').then((m) => m.TimOtomatis));
const Shift = halaman(() => import('./halaman/kelola/Shift').then((m) => m.Shift));
const Roster = halaman(() => import('./halaman/kelola/Roster').then((m) => m.Roster));
const ImporRosterTalenta = halaman(() => import('./halaman/kelola/ImporRosterTalenta').then((m) => m.ImporRosterTalenta));
const Pengaturan = halaman(() => import('./halaman/kelola/Pengaturan').then((m) => m.Pengaturan));
const TiketKelola = halaman(() => import('./halaman/kelola/TiketKelola').then((m) => m.TiketKelola));
const Siapkan = halaman(() => import('./halaman/Siapkan').then((m) => m.Siapkan));
const KelolaAkses = halaman(() => import('./halaman/kelola/KelolaAkses').then((m) => m.KelolaAkses));
const CatatanAkses = halaman(() => import('./halaman/kelola/CatatanAkses').then((m) => m.CatatanAkses));

// Path routing, never hash: on iOS standalone a hash change can drop
// camera permission.
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PenyediaAuth>
        <BrowserRouter>
          <Proses />
          <LayarVersiBaru />
          <BatasMuat>
            <Suspense fallback={null}>
              <Routes>
                <Route path="/masuk" element={<Masuk />} />
                <Route path="/panduan" element={<PanduanPublik />} />
                <Route path="/panduan/:bab" element={<PanduanPublik />} />
                <Route element={<Penjaga />}>
                  <Route path="siapkan" element={<Siapkan />} />
                  <Route path="ganti-pin" element={<GantiPin sukarela />} />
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
                    <Route path="inbox" element={<Inbox />} />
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
                    <Route path="akses" element={<KelolaAkses />} />
                    <Route path="catatan-akses" element={<CatatanAkses />} />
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
                    <Route path="organisasi/tim-otomatis" element={<PenjagaPayroll><TimOtomatis /></PenjagaPayroll>} />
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
            </Suspense>
          </BatasMuat>
        </BrowserRouter>
      </PenyediaAuth>
    </QueryClientProvider>
  );
}
