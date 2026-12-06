// Live salary simulator panel.
// Calls server /hris/payroll/struktur/simulasi with debounce and race condition prevention.

import { useEffect, useRef, useState } from 'react';
import { ArrowClockwise } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import {
  simulasiStruktur,
  type HasilSimulasiStruktur,
  type MasukSimulasiStruktur,
} from '@/lib/payroll-api';
import { rp, susunTunjanganSimpan } from './helpers';
import type { FormStrukturData, PresensiSimulasi } from './types';

interface PanelSimulasiProps {
  userId: string;
  form: FormStrukturData;
  hariKerjaSebulanBawaan: number;
}

export function PanelSimulasi({
  userId,
  form,
  hariKerjaSebulanBawaan,
}: PanelSimulasiProps) {
  const [presensi, setPresensi] = useState<PresensiSimulasi>({
    hariKerja: hariKerjaSebulanBawaan || 26,
    hadir: hariKerjaSebulanBawaan || 26,
    cuti: 0,
    ph: 0,
    izinDibayar: 0,
    izinTakDibayar: 0,
    alpa: 0,
  });

  const [hasil, setHasil] = useState<HasilSimulasiStruktur | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState('');
  const [versiPanggilan, setVersiPanggilan] = useState(0);

  const reqIdRef = useRef(0);

  // Trigger debounced simulation whenever form fields, presensi, or userId change
  useEffect(() => {
    const curId = ++reqIdRef.current;
    setMemuat(true);
    setGalat('');

    const timer = setTimeout(async () => {
      try {
        const payloadTunjangan = susunTunjanganSimpan(form.tunjangan, form.tarifMakan, []);

        const masuk: MasukSimulasiStruktur = {
          user_id: userId,
          ptkp: form.ptkp,
          status: form.status,
          pokok: form.pokok,
          tunjangan: payloadTunjangan,
          tarif_harian: form.tarifMakan,
          hari_kerja: Math.max(1, presensi.hariKerja),
          hadir: Math.max(0, presensi.hadir),
          cuti: Math.max(0, presensi.cuti),
          ph: Math.max(0, presensi.ph),
          izin_dibayar: Math.max(0, presensi.izinDibayar),
          izin_tak_dibayar: Math.max(0, presensi.izinTakDibayar),
          alpa: Math.max(0, presensi.alpa),
        };

        const res = await simulasiStruktur(masuk);

        // Guard against late arriving responses overwriting newer data
        if (curId === reqIdRef.current) {
          setHasil(res);
          setGalat('');
          setMemuat(false);
        }
      } catch (e) {
        if (curId === reqIdRef.current) {
          setGalat(e instanceof Error ? e.message : 'Gagal menjalankan simulasi perhitungan gaji.');
          setMemuat(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [
    userId,
    form.pokok,
    form.tunjangan,
    form.tarifMakan,
    form.ptkp,
    form.status,
    presensi,
    versiPanggilan,
  ]);

  const ubahPresensi = (field: keyof PresensiSimulasi, nilai: number) => {
    setPresensi((prev) => ({ ...prev, [field]: Math.max(0, nilai) }));
  };

  const totalHariSah = presensi.hadir + presensi.cuti + presensi.ph + presensi.izinDibayar;

  return (
    <aside
      aria-label="Simulasi Gaji"
      className="flex flex-col gap-4 rounded-2xl border border-hairline-soft bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <h2 className="text-ink text-lg font-bold lg:text-xl">Simulasi Slip Gaji</h2>
          <p className="text-xs text-steel">Cek perkiraan THP dengan skenario kehadiran.</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setVersiPanggilan((v) => v + 1)}
          aria-label="Hitung ulang simulasi"
          disabled={memuat}
        >
          <ArrowClockwise size={16} className={memuat ? 'animate-spin' : ''} aria-hidden />
          <span className="text-xs">Hitung ulang</span>
        </Button>
      </div>

      {/* Inputs Kehadiran */}
      <div className="rounded-xl border border-hairline-soft bg-card p-3.5">
        <span className="block text-xs font-bold text-steel uppercase tracking-wider">
          Skenario Presensi Bulan Ini
        </span>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div>
            <label htmlFor="sim-hk" className="block text-[12.5px] font-semibold text-steel">
              Hari Kerja
            </label>
            <Input
              id="sim-hk"
              type="number"
              min={1}
              max={31}
              value={presensi.hariKerja}
              onChange={(e) => ubahPresensi('hariKerja', Number(e.target.value))}
              className="mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label htmlFor="sim-hadir" className="block text-[12.5px] font-semibold text-steel">
              Hadir
            </label>
            <Input
              id="sim-hadir"
              type="number"
              min={0}
              max={31}
              value={presensi.hadir}
              onChange={(e) => ubahPresensi('hadir', Number(e.target.value))}
              className="mt-1 h-9 text-xs font-semibold"
            />
          </div>

          <div>
            <label htmlFor="sim-cuti" className="block text-[12.5px] font-semibold text-steel">
              Cuti (Hari)
            </label>
            <Input
              id="sim-cuti"
              type="number"
              min={0}
              max={31}
              value={presensi.cuti}
              onChange={(e) => ubahPresensi('cuti', Number(e.target.value))}
              className="mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label htmlFor="sim-ph" className="block text-[12.5px] font-semibold text-steel">
              PH (hari)
            </label>
            <Input
              id="sim-ph"
              type="number"
              min={0}
              max={31}
              value={presensi.ph}
              onChange={(e) => ubahPresensi('ph', Number(e.target.value))}
              className="mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label htmlFor="sim-izin-dibayar" className="block text-[12.5px] font-semibold text-steel">
              Izin Dibayar
            </label>
            <Input
              id="sim-izin-dibayar"
              type="number"
              min={0}
              max={31}
              value={presensi.izinDibayar}
              onChange={(e) => ubahPresensi('izinDibayar', Number(e.target.value))}
              className="mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label htmlFor="sim-izin-tak-dibayar" className="block text-[12.5px] font-semibold text-steel">
              Izin Tak Dibayar
            </label>
            <Input
              id="sim-izin-tak-dibayar"
              type="number"
              min={0}
              max={31}
              value={presensi.izinTakDibayar}
              onChange={(e) => ubahPresensi('izinTakDibayar', Number(e.target.value))}
              className="mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label htmlFor="sim-alpa" className="block text-[12.5px] font-semibold text-coral-dark">
              Alpa (Hari)
            </label>
            <Input
              id="sim-alpa"
              type="number"
              min={0}
              max={31}
              value={presensi.alpa}
              onChange={(e) => ubahPresensi('alpa', Number(e.target.value))}
              className="mt-1 h-9 text-xs border-coral-light"
            />
          </div>
        </div>

        <p className="mt-2.5 text-[12.5px] text-stone">
          Total hari sah dibayar: {presensi.hadir} hadir + {presensi.cuti} cuti + {presensi.ph} PH +{' '}
          {presensi.izinDibayar} izin = <strong>{totalHariSah} hari</strong>.
        </p>
      </div>

      {/* Loading or Error State */}
      {memuat && (
        <div className="py-2 text-center text-xs text-steel" role="status">
          Menghitung simulasi server…
        </div>
      )}

      {galat !== '' && (
        <div
          role="alert"
          className="rounded-xl border border-coral-dark/20 bg-coral-light/20 p-3 text-xs text-coral-dark"
        >
          {galat}
        </div>
      )}

      {/* Hasil Perhitungan THP */}
      {hasil && (
        <div className="flex flex-col gap-3 rounded-xl border border-hairline-soft bg-card p-4">
          <div>
            <span className="block text-xs font-medium text-steel">Perkiraan THP (Bersih)</span>
            <span
              data-testid="preview-thp"
              className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
            >
              {rp(hasil.thp)}
            </span>
          </div>

          {/* Rincian Komponen */}
          <div className="border-t border-hairline-soft pt-3">
            <span className="block text-[12.5px] font-bold text-steel uppercase">
              Pendapatan Efektif
            </span>
            <ul className="mt-1.5 flex flex-col gap-1 text-xs text-ink">
              {hasil.komponen.map((k, i) => (
                <li key={`${k.kode || 'komp'}-${i}`} className="flex justify-between">
                  <span>{k.nama}</span>
                  <span className="font-medium">{rp(k.nilai)}</span>
                </li>
              ))}
              <li className="flex justify-between">
                <span>Uang makan ({presensi.hadir} hari hadir)</span>
                <span className="font-medium">{rp(hasil.uang_makan)}</span>
              </li>
            </ul>
          </div>

          {/* Potongan */}
          <div className="border-t border-hairline-soft pt-3">
            <span className="block text-[12.5px] font-bold text-steel uppercase">Potongan</span>
            <ul className="mt-1.5 flex flex-col gap-1 text-xs text-ink">
              {hasil.potongan.bpjs_karyawan.total > 0 && (
                <li className="flex justify-between text-steel">
                  <span>BPJS Karyawan</span>
                  <span>−{rp(hasil.potongan.bpjs_karyawan.total)}</span>
                </li>
              )}
              {hasil.potongan.pph_ter > 0 && (
                <li className="flex justify-between text-steel">
                  <span>PPh 21 (TER)</span>
                  <span>−{rp(hasil.potongan.pph_ter)}</span>
                </li>
              )}
              {hasil.potongan.denda_alpa > 0 && (
                <li className="flex justify-between text-coral-dark">
                  <span>Denda Alpa</span>
                  <span>−{rp(hasil.potongan.denda_alpa)}</span>
                </li>
              )}
              {hasil.potongan.denda_telat > 0 && (
                <li className="flex justify-between text-coral-dark">
                  <span>Denda Telat</span>
                  <span>−{rp(hasil.potongan.denda_telat)}</span>
                </li>
              )}
              <li className="flex justify-between font-semibold border-t border-hairline-soft pt-1">
                <span>Total Potongan</span>
                <span>−{rp(hasil.total_potongan)}</span>
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Notice */}
      <p className="text-[12.5px] text-stone">
        Simulasi ini hanya perkiraan hitungan dan tidak menyimpan data apa pun.
      </p>
      <p className="text-[12.5px] text-stone">
        Simulasi menghitung satu paket gaji saja. Perubahan gaji di tengah bulan tidak dibagi per tanggal di sini.
      </p>
    </aside>
  );
}
