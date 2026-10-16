import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { TataLetakKelola } from './komponen/TataLetakKelola';
import { TataLetakKru } from './komponen/TataLetakKru';
import { Beranda } from './halaman/Beranda';
import { TidakKetemu } from './halaman/SegeraHadir';
import { Absen } from './halaman/Absen';
import { DaftarWajah } from './halaman/DaftarWajah';
import { Kalibrasi } from './halaman/Kalibrasi';
import { Kalender } from './halaman/Kalender';
import { Masuk } from './halaman/Masuk';
import { Onboarding } from './halaman/Onboarding';
import { Pengajuan } from './halaman/Pengajuan';
import { Profil } from './halaman/Profil';
import { Riwayat } from './halaman/Riwayat';
import { Skor } from './halaman/Skor';
import { TiketLayar } from './halaman/Tiket';
import { Antrean } from './halaman/kelola/Antrean';
import { DasborKelola } from './halaman/kelola/Dasbor';
import { Lokasi } from './halaman/kelola/Lokasi';
import { Pengaturan } from './halaman/kelola/Pengaturan';
import { PengajuanKelola } from './halaman/kelola/PengajuanKelola';
import { TiketKelola } from './halaman/kelola/TiketKelola';
import { Wajah } from './halaman/kelola/Wajah';
import { Penjaga } from './halaman/Penjaga';
import { PenyediaAuth } from './lib/auth';
import { queryClient } from './lib/query';
import './gaya/token.css';

// Path routing, never hash: on iOS standalone a hash change can drop
// camera permission.
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PenyediaAuth>
        <BrowserRouter>
          <Routes>
            <Route path="/masuk" element={<Masuk />} />
            <Route element={<Penjaga />}>
              <Route element={<TataLetakKru />}>
                <Route index element={<Beranda />} />
                <Route path="absen" element={<Absen />} />
                <Route path="daftar-wajah" element={<DaftarWajah />} />
                <Route path="riwayat" element={<Riwayat />} />
                <Route path="kalender" element={<Kalender />} />
                <Route path="pengajuan" element={<Pengajuan />} />
                <Route path="skor" element={<Skor />} />
                <Route path="tiket" element={<TiketLayar />} />
                <Route path="profil" element={<Profil />} />
                <Route path="onboarding" element={<Onboarding />} />
              </Route>
              <Route path="kelola" element={<TataLetakKelola />}>
                <Route index element={<DasborKelola />} />
                <Route path="antrean" element={<Antrean />} />
                <Route path="pengajuan" element={<PengajuanKelola />} />
                <Route path="tiket" element={<TiketKelola />} />
                <Route path="pengaturan" element={<Pengaturan />} />
                <Route path="wajah" element={<Wajah />} />
                <Route path="lokasi" element={<Lokasi />} />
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
