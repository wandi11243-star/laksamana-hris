import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { LembarBawah } from '../../komponen/LembarBawah';
import { useSaklarNominal } from '../../komponen/SaklarNominal';
import { imporGajiTalenta, type GajiTalentaImpor } from '../../lib/payroll-api';
import { namaBulan } from '../../lib/payroll/persetujuan';

// Last month that was still paid through Talenta; HRIS computes from January 2027.
const BULAN_AKHIR = '2026-12';

const pesan = (e: unknown, cadangan: string) => (e instanceof Error && e.message !== '' ? e.message : cadangan);

/** Upload a Talenta salary report, check its totals, then store it as one past month. */
export function ImporGajiTalenta({ tutup, selesai }: { tutup: () => void; selesai: (hasil: GajiTalentaImpor) => void }) {
  const qc = useQueryClient();
  const { rp, tombol } = useSaklarNominal('total gaji di berkas');
  const [berkas, setBerkas] = useState<File | null>(null);
  const [bulan, setBulan] = useState('');
  const [hasil, setHasil] = useState<GajiTalentaImpor | null>(null);
  const [memeriksa, setMemeriksa] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [salah, setSalah] = useState('');

  const periksa = async (file: File, b: string) => {
    setMemeriksa(true);
    setSalah('');
    setHasil(null);
    try {
      const h = await imporGajiTalenta(file, b, false);
      setHasil(h);
      setBulan(h.bulan);
    } catch (e) {
      setSalah(pesan(e, 'Berkas gagal dibaca.'));
    } finally {
      setMemeriksa(false);
    }
  };

  const simpan = async () => {
    if (!berkas || !hasil) return;
    setMenyimpan(true);
    setSalah('');
    try {
      const h = await imporGajiTalenta(berkas, bulan, true);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['laporan-payroll'] }),
        qc.invalidateQueries({ queryKey: ['payroll-run', h.bulan] }),
      ]);
      selesai(h);
    } catch (e) {
      setSalah(pesan(e, 'Gaji gagal disimpan.'));
    } finally {
      setMenyimpan(false);
    }
  };

  const sibuk = memeriksa || menyimpan;
  const siap = hasil !== null && hasil.bulan === bulan && hasil.tersimpan !== 'sistem';

  return (
    <LembarBawah
      pusat
      terbuka
      tutup={tutup}
      sibuk={menyimpan}
      judul="Impor gaji dari Talenta"
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={menyimpan}>Batal</Button>
          <Button onClick={() => void simpan()} disabled={!siap || sibuk} memproses={menyimpan}>
            {siap ? `Simpan ${namaBulan(bulan)}` : 'Simpan'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Label>
          Laporan gaji Talenta (Salary Report, .xlsx)
          <Input
            type="file"
            accept=".xlsx"
            disabled={sibuk}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setBerkas(file);
              setHasil(null);
              setSalah('');
              setBulan('');
              if (file) void periksa(file, '');
            }}
          />
        </Label>
        {berkas && (
          <Label>
            Simpan sebagai gaji bulan
            <Input
              type="month"
              value={bulan}
              max={BULAN_AKHIR}
              disabled={sibuk}
              onChange={(e) => {
                setBulan(e.target.value);
                if (e.target.value !== '') void periksa(berkas, e.target.value);
              }}
            />
          </Label>
        )}
        {memeriksa && <p role="status" className="text-sm text-steel">Memeriksa berkas…</p>}
        {hasil && (
          <div className="flex flex-col gap-2 text-sm text-ink">
            <p className="flex flex-wrap items-center gap-2">
              <span>{hasil.jumlah_orang} orang, total dibayar <strong>{rp(hasil.total)}</strong></span>
              {tombol}
            </p>
            {hasil.periode_berkas !== hasil.bulan && (
              <p className="font-medium text-coral-dark">
                Judul berkas {namaBulan(hasil.periode_berkas)}, tapi akan disimpan sebagai {namaBulan(hasil.bulan)}.
              </p>
            )}
            {hasil.tersimpan === 'impor' && (
              <p className="font-medium text-coral-dark">{namaBulan(hasil.bulan)} sudah pernah diimpor. Data lamanya akan diganti.</p>
            )}
            {hasil.tersimpan === 'sistem' && (
              <p className="font-medium text-coral-dark">Gaji {namaBulan(hasil.bulan)} sudah disusun di HRIS, jadi tidak bisa ditimpa.</p>
            )}
            <p className="text-steel">Nama di berkas hanya dicatat di laporan. Tidak ada akun karyawan yang dibuat.</p>
          </div>
        )}
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
