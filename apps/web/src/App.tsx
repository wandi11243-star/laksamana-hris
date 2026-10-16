import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { TataLetakKelola } from './komponen/TataLetakKelola';
import { TataLetakKru } from './komponen/TataLetakKru';
import { Beranda, SegeraHadir, TidakKetemu } from './halaman/Beranda';
import { Kalibrasi } from './halaman/Kalibrasi';
import { Masuk } from './halaman/Masuk';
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
                <Route path="absen" element={<SegeraHadir judul="Absen" />} />
                <Route path="pengajuan" element={<SegeraHadir judul="Pengajuan" />} />
                <Route path="profil" element={<SegeraHadir judul="Profil" />} />
              </Route>
              <Route path="kelola" element={<TataLetakKelola />}>
                <Route index element={<SegeraHadir judul="Kelola" />} />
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
