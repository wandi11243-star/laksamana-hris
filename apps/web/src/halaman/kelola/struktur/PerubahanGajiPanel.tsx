// Scheduled salary change management panel.
// Allows scheduling future salary revisions and canceling pending ones.

import { useState } from 'react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import {
  batalPerubahanGaji,
  jadwalkanPerubahanGaji,
  muatPengaturan,
  type PerubahanGaji,
} from '@/lib/payroll-api';
import { useQueryAman } from '@/lib/query-aman';
import { hariIniWib, labelTanggalPanjang, mulaiBerlakuPerubahan } from '@/lib/tanggal-wib';
import { rp, susunTunjanganSimpan } from './helpers';
import type { FormStrukturData } from './types';

interface PerubahanGajiPanelProps {
  userId: string;
  form: FormStrukturData;
  daftarPerubahan: PerubahanGaji[];
  onSukses: (pesan: string) => void;
  onGalat: (pesan: string) => void;
  onRefresh: () => void;
}

export function PerubahanGajiPanel({
  userId,
  form,
  daftarPerubahan,
  onSukses,
  onGalat,
  onRefresh,
}: PerubahanGajiPanelProps) {
  // The server's rule decides the form: by date when a month is split, by month otherwise.
  // Until the setting is known the month picker is safe: it always pays from the 1st.
  const pengaturanQ = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const mode = pengaturanQ.data?.pergantianGaji ?? 'bulan_berikutnya';
  const perTanggal = mode === 'prorata' && pengaturanQ.data !== undefined;
  const [ubahBulan, setUbahBulan] = useState('');
  const [ubahTanggal, setUbahTanggal] = useState('');
  const [pokokBaru, setPokokBaru] = useState(form.pokok);
  const [ubahAlasan, setUbahAlasan] = useState('');
  const [sedangJadwal, setSedangJadwal] = useState(false);

  const jadwalkan = async () => {
    if (!userId) return;
    const awal = perTanggal ? ubahTanggal : ubahBulan;
    if (awal === '') {
      onGalat(perTanggal ? 'Pilih tanggal mulai berlakunya perubahan gaji.' : 'Pilih bulan mulai berlakunya perubahan gaji.');
      return;
    }
    setSedangJadwal(true);
    try {
      const payloadTunjangan = susunTunjanganSimpan(form.tunjangan, form.tarifMakan, []);
      await jadwalkanPerubahanGaji(
        userId,
        perTanggal ? ubahTanggal.slice(0, 7) : ubahBulan,
        {
          pokok: pokokBaru,
          tunjangan: payloadTunjangan,
        },
        ubahAlasan.trim(),
        perTanggal ? ubahTanggal : null,
      );
      setUbahBulan('');
      setUbahTanggal('');
      setUbahAlasan('');
      onSukses(`Perubahan gaji mulai ${perTanggal ? labelTanggalPanjang(ubahTanggal) : ubahBulan} berhasil dijadwalkan.`);
      onRefresh();
    } catch (e) {
      onGalat(e instanceof Error ? e.message : 'Gagal menyimpan perubahan gaji.');
    } finally {
      setSedangJadwal(false);
    }
  };

  const batalkan = async (id: string, bulan: string) => {
    if (!userId) return;
    try {
      await batalPerubahanGaji(userId, id);
      onSukses(`Perubahan gaji mulai ${bulan} dibatalkan.`);
      onRefresh();
    } catch (e) {
      onGalat(e instanceof Error ? e.message : 'Gagal membatalkan perubahan gaji.');
    }
  };

  const hariIni = hariIniWib();

  return (
    <section
      aria-label="Perubahan gaji"
      className="flex flex-col gap-4 rounded-panel border border-hairline-soft bg-card shadow-panel p-5 sm:p-6"
    >
      <div>
        <h3 className="text-base font-bold text-ink">Perubahan Gaji Terjadwal</h3>
        <p className="text-xs text-steel">
          {perTanggal
            ? 'Gaji bulan itu dibagi per tanggal: gaji lama sampai sehari sebelum tanggal ini, gaji baru mulai tanggal ini.'
            : 'Berlaku mulai tanggal 1 bulan yang dipilih. Bulan sebelumnya tetap memakai gaji lama.'}
        </p>
      </div>

      {/* List of existing changes */}
      {daftarPerubahan.length > 0 && (
        <ul className="flex flex-col gap-2 border-y border-hairline-soft py-3">
          {daftarPerubahan.map((u) => {
            const mulai = mulaiBerlakuPerubahan(u.berlakuBulan, u.berlakuTanggal, mode);
            const isBerlaku = mulai <= hariIni;
            const label = u.berlakuTanggal === null ? u.berlakuBulan : labelTanggalPanjang(mulai);
            return (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface p-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={isBerlaku ? 'sukses' : 'tunggu'}>
                    {isBerlaku ? 'Berlaku' : 'Terjadwal'}
                  </Badge>
                  <span className="font-semibold text-ink">Mulai {label}</span>
                  <span className="text-steel">
                    Pokok: {rp(u.pokok)} · Tunjangan: {rp(u.totalTunjangan)}
                  </span>
                  {u.alasan && <span className="text-stone">({u.alasan})</span>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Batalkan perubahan mulai ${label}`}
                  onClick={() => void batalkan(u.id, label)}
                >
                  Batalkan
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Form to schedule a new change */}
      <div className="flex flex-col gap-3 rounded-xl border border-hairline-soft bg-surface p-4">
        <span className="text-xs font-bold text-ink">Jadwalkan Perubahan Baru</span>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Label>
            {perTanggal ? 'Berlaku mulai tanggal' : 'Berlaku mulai'}
            {perTanggal ? (
              <Input
                type="date"
                value={ubahTanggal}
                onChange={(e) => setUbahTanggal(e.target.value)}
                className="mt-1"
              />
            ) : (
              <Input
                type="month"
                value={ubahBulan}
                onChange={(e) => setUbahBulan(e.target.value)}
                className="mt-1"
              />
            )}
          </Label>

          <Label>
            Gaji pokok baru (Rp)
            <Input
              type="number"
              min={0}
              step={50000}
              value={pokokBaru}
              onChange={(e) => setPokokBaru(Math.max(0, Number(e.target.value)))}
              className="mt-1"
            />
          </Label>

          <Label className="sm:col-span-2 lg:col-span-1">
            Alasan perubahan
            <Input
              value={ubahAlasan}
              maxLength={255}
              onChange={(e) => setUbahAlasan(e.target.value)}
              placeholder="Contoh: Kenaikan tahunan / Lulus probation"
              className="mt-1"
            />
          </Label>
        </div>

        <div>
          <Button
            type="button"
            variant="outline"
            disabled={sedangJadwal}
            onClick={() => void jadwalkan()}
          >
            {sedangJadwal ? 'Menyimpan…' : 'Simpan perubahan gaji'}
          </Button>
        </div>
      </div>
    </section>
  );
}
