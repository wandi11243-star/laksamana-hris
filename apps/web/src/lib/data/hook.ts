import { useCallback, useEffect, useRef, useState } from 'react';
import { depStandar, type DepData } from './dep';
import { bacaLolos, muatManifes, simpanLolos } from './manifes';
import { gantiVersi, salinDariWorkboxLama, siapkanPenyimpanan } from './migrasi';
import { periksaKesiapan } from './siap';
import { GalatData, type JenisGalatData, type ManifesData, type StatusData } from './tipe';
import { unduhSemua } from './unduh';
import { verifikasiPenuh } from './verifikasi';

export interface DataAplikasi {
  status: StatusData;
  manifes: ManifesData | null;
  rev: string | null;
  revAktif: string | null;
  pembaruan: boolean;
  totalByte: number;
  selesaiByte: number;
  urlAktif: string;
  selesaiBerkas: string[];
  galat: string;
  jenisGalat: JenisGalatData | null;
  peringatanRuang: string;
  unduh: () => Promise<void>;
  periksaUlang: () => Promise<void>;
}

// Screen state machine for the app data (models + ORT wasm): check on
// mount (with one Workbox migration attempt), download on demand, full
// verify on recheck. Never downloads without the user pressing the button.
export function useDataAplikasi(depLuar?: DepData): DataAplikasi {
  const depRef = useRef<DepData | null>(depLuar ?? null);
  if (!depRef.current) depRef.current = depStandar();
  const dep = depRef.current;
  const hidup = useRef(true);
  const sibuk = useRef(false);
  useEffect(
    () => () => {
      hidup.current = false;
    },
    [],
  );

  const [status, setStatus] = useState<StatusData>('memeriksa');
  const [manifes, setManifes] = useState<ManifesData | null>(null);
  const [rev, setRev] = useState<string | null>(null);
  const [revAktif, setRevAktif] = useState<string | null>(null);
  const [pembaruan, setPembaruan] = useState(false);
  const [totalByte, setTotalByte] = useState(0);
  const [selesaiByte, setSelesaiByte] = useState(0);
  const [urlAktif, setUrlAktif] = useState('');
  const [selesaiBerkas, setSelesaiBerkas] = useState<string[]>([]);
  const [galat, setGalat] = useState('');
  const [jenisGalat, setJenisGalat] = useState<JenisGalatData | null>(null);
  const [peringatanRuang, setPeringatanRuang] = useState('');

  const atur = (s: Partial<DataAplikasi>) => {
    if (!hidup.current) return;
    if (s.status !== undefined) setStatus(s.status);
    if (s.manifes !== undefined) setManifes(s.manifes);
    if (s.rev !== undefined) setRev(s.rev);
    if (s.revAktif !== undefined) setRevAktif(s.revAktif);
    if (s.pembaruan !== undefined) setPembaruan(s.pembaruan);
    if (s.totalByte !== undefined) setTotalByte(s.totalByte);
    if (s.selesaiByte !== undefined) setSelesaiByte(s.selesaiByte);
    if (s.urlAktif !== undefined) setUrlAktif(s.urlAktif);
    if (s.selesaiBerkas !== undefined) setSelesaiBerkas(s.selesaiBerkas);
    if (s.galat !== undefined) setGalat(s.galat);
    if (s.jenisGalat !== undefined) setJenisGalat(s.jenisGalat);
    if (s.peringatanRuang !== undefined) setPeringatanRuang(s.peringatanRuang);
  };

  const gagal = (e: unknown) => {
    if (e instanceof GalatData) atur({ status: 'gagal', galat: e.message, jenisGalat: e.jenis });
    else atur({ status: 'gagal', galat: e instanceof Error ? e.message : 'Gagal memuat data.', jenisGalat: null });
  };

  const periksaAwal = useCallback(async () => {
    if (sibuk.current) return;
    sibuk.current = true;
    atur({ status: 'memeriksa', galat: '', jenisGalat: null, selesaiBerkas: [], selesaiByte: 0, urlAktif: '' });
    try {
      const m = await muatManifes(dep);
      atur({ manifes: m, rev: m.rev, totalByte: m.berkas.reduce((a, b) => a + b.ukuran, 0) });
      const siap = await periksaKesiapan(m, dep);
      if (siap.siap) {
        atur({ status: 'siap', revAktif: siap.revAktif, pembaruan: siap.pembaruan });
        return;
      }
      await salinDariWorkboxLama(m, dep);
      if ((await verifikasiPenuh(m, dep)).lolos) {
        simpanLolos(m, dep);
        await gantiVersi(m, dep);
        atur({ status: 'siap', revAktif: m.rev, pembaruan: false });
        return;
      }
      const lama = bacaLolos(dep);
      if (lama && lama.rev !== m.rev) {
        const cek = await periksaKesiapan(lama, dep);
        if (cek.siap) {
          atur({ status: 'siap', revAktif: cek.revAktif, pembaruan: true });
          return;
        }
      }
      atur({ status: 'perlu-unduh' });
    } catch (e) {
      gagal(e);
    } finally {
      sibuk.current = false;
    }
  }, []);

  useEffect(() => {
    void periksaAwal();
  }, [periksaAwal]);

  const unduh = useCallback(async () => {
    if (sibuk.current) return;
    sibuk.current = true;
    atur({ status: 'mengunduh', galat: '', jenisGalat: null, selesaiBerkas: [], selesaiByte: 0, urlAktif: '' });
    try {
      const m = await muatManifes(dep);
      atur({ manifes: m, rev: m.rev, totalByte: m.berkas.reduce((a, b) => a + b.ukuran, 0) });
      const ruang = await siapkanPenyimpanan(dep);
      if (ruang.sempit && ruang.sisaByte !== null) {
        atur({ peringatanRuang: `Sisa ruang tinggal ${(ruang.sisaByte / 1_000_000).toFixed(0)} MB. Unduh tetap jalan, tapi bisa gagal di tengah.` });
      }
      await unduhSemua(m, (p) => {
        if (!hidup.current) return;
        setSelesaiByte(p.selesaiByte);
        setTotalByte(p.totalByte);
        setUrlAktif(p.urlAktif);
        setSelesaiBerkas(p.selesaiBerkas);
      }, dep);
      simpanLolos(m, dep);
      await gantiVersi(m, dep);
      atur({ status: 'siap', revAktif: m.rev, pembaruan: false });
    } catch (e) {
      gagal(e);
    } finally {
      sibuk.current = false;
    }
  }, []);

  const periksaUlang = useCallback(async () => {
    if (sibuk.current) return;
    sibuk.current = true;
    atur({ status: 'memeriksa', galat: '', jenisGalat: null });
    try {
      const m = await muatManifes(dep);
      atur({ manifes: m, rev: m.rev, totalByte: m.berkas.reduce((a, b) => a + b.ukuran, 0) });
      if ((await verifikasiPenuh(m, dep)).lolos) {
        simpanLolos(m, dep);
        await gantiVersi(m, dep);
        atur({ status: 'siap', revAktif: m.rev, pembaruan: false });
        return;
      }
    } catch (e) {
      gagal(e);
      return;
    } finally {
      sibuk.current = false;
    }
    await unduh();
  }, [unduh]);

  return {
    status,
    manifes,
    rev,
    revAktif,
    pembaruan,
    totalByte,
    selesaiByte,
    urlAktif,
    selesaiBerkas,
    galat,
    jenisGalat,
    peringatanRuang,
    unduh,
    periksaUlang,
  };
}
