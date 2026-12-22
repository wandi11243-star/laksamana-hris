import { InputUang } from '@/komponen/ui/isian-uang';
import { useState } from 'react';
import { Plus } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { labelStatusKerja, rp } from './helpers';
import type { BarisKatalogForm, FormStrukturData, KaryawanProfilRingkas } from './types';

interface FormSuratStrukturProps {
  karyawan: KaryawanProfilRingkas;
  form: FormStrukturData;
  onUbahPokok: (pokok: number) => void;
  onUbahBarisTunjangan: (index: number, patch: Partial<BarisKatalogForm>) => void;
  onUbahTarifMakan: (tarif: number | null) => void;
  pajakAktif: boolean;
  bpjsAktif: boolean;
  hariKerjaSebulan: number;
}

export function FormSuratStruktur({
  karyawan,
  form,
  onUbahPokok,
  onUbahBarisTunjangan,
  onUbahTarifMakan,
  pajakAktif,
  bpjsAktif,
  hariKerjaSebulan,
}: FormSuratStrukturProps) {
  const subtitle = [karyawan.divisi?.nama, karyawan.jabatan?.nama].filter(Boolean).join(' · ') || 'Belum dipetakan';
  const statusKerjaLabel = labelStatusKerja(karyawan.status_kerja || form.status);
  const [komponenTerbuka, setKomponenTerbuka] = useState<Set<number>>(new Set());
  const [bukaPilihan, setBukaPilihan] = useState(false);

  const komponenTerlipat = form.tunjangan
    .map((baris, idx) => ({ baris, idx }))
    .filter(({ baris, idx }) => baris.nominal === 0 && !baris.nonaktif && !komponenTerbuka.has(idx));

  return (
    <div className="flex flex-col gap-5 rounded-panel border border-hairline-soft bg-card shadow-panel p-5 sm:p-6">
      {/* 1. Identitas dan Status Kru */}
      <section aria-label="Identitas karyawan" className="border-b border-hairline pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-ink text-lg font-bold lg:text-xl">{karyawan.nama}</h2>
            <p className="mt-0.5 text-sm text-steel">{subtitle}</p>
          </div>
          <div>
            <Badge variant={form.status === 'probation' ? 'info' : 'sukses'} className="text-xs">
              {statusKerjaLabel}
            </Badge>
          </div>
        </div>
      </section>

      {/* 2. Gaji Pokok */}
      <section aria-label="Gaji pokok" className="rounded-xl border border-hairline-soft bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label htmlFor="input-gaji-pokok" className="text-sm font-bold text-ink">
              Gaji pokok (Rp)
            </label>
            <p className="mt-0.5 text-xs text-steel">Upah pokok per bulan.</p>
          </div>
          <span className="text-xs text-steel">
            Tetap dibayar saat cuti, libur nasional, dan izin berbayar
          </span>
        </div>

        <div className="mt-2.5">
          <InputUang
            id="input-gaji-pokok"
            value={form.pokok}
            onValueChange={(n) => onUbahPokok(n ?? 0)}
            placeholder="0"
            className="max-w-xs font-semibold"
          />
        </div>
      </section>

      {/* 3. Tunjangan dari Katalog Aktif & Baris Lama */}
      <section aria-label="Tunjangan tetap" className="flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-bold text-ink">Tunjangan tetap</h3>
          <p className="text-xs text-steel">Komponen tunjangan bulanan yang disepakati di surat penawaran.</p>
        </div>

        <div className="flex flex-col gap-3">
          {form.tunjangan.map((baris, idx) => {
            const tersembunyi = baris.nominal === 0 && !baris.nonaktif && !komponenTerbuka.has(idx);
            if (tersembunyi) return null;

            return (
              <div
                key={`${baris.kode || 'lama'}-${idx}`}
                className="flex flex-col gap-2 rounded-xl border border-hairline-soft p-3.5 transition-colors hover:border-hairline"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink">{baris.nama}</span>
                    {baris.nonaktif && (
                      <Badge variant="tolak" className="text-[12px]">
                        Nonaktif
                      </Badge>
                    )}
                  </div>
                  {baris.aturanCuti.includes('Hanya') ? (
                    <Badge variant="tunggu" className="text-[12.5px] font-semibold">
                      {baris.aturanCuti}
                    </Badge>
                  ) : (
                    <span className="text-xs text-steel">{baris.aturanCuti}</span>
                  )}
                </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="w-full max-w-xs">
                  <label htmlFor={`tunjangan-${idx}`} className="sr-only">
                    {baris.nama} (Rp)
                  </label>
                  <InputUang
                    id={`tunjangan-${idx}`}
                    value={baris.nominal}
                    onValueChange={(n) => onUbahBarisTunjangan(idx, { nominal: n ?? 0 })}
                    placeholder="0"
                  />
                </div>

                {/* Tax and BPJS checkboxes: displayed ONLY when tax or BPJS is enabled */}
                {(pajakAktif || bpjsAktif) && (
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    {pajakAktif && (
                      <Checkbox
                        isSelected={baris.kenaPajak}
                        onChange={(v) => onUbahBarisTunjangan(idx, { kenaPajak: v })}
                      >
                        Kena pajak
                      </Checkbox>
                    )}
                    {bpjsAktif && (
                      <Checkbox
                        isSelected={baris.kenaBpjs}
                        onChange={(v) => onUbahBarisTunjangan(idx, { kenaBpjs: v })}
                      >
                        Kena BPJS
                      </Checkbox>
                    )}
                  </div>
                )}
              </div>

              {baris.catatan && (
                <p className="text-xs text-coral-dark">
                  {baris.catatan}
                </p>
              )}
            </div>
            );
          })}
        </div>

        {komponenTerlipat.length > 0 && (
          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBukaPilihan((v) => !v)}
              className="self-start gap-1.5 rounded-full"
            >
              <Plus size={16} aria-hidden />
              Tambah komponen
            </Button>
            {bukaPilihan && (
              <div className="flex flex-wrap gap-2 rounded-xl border border-hairline-soft bg-surface p-3">
                {komponenTerlipat.map(({ baris, idx }) => (
                  <Button
                    key={baris.kode ?? idx}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setKomponenTerbuka((s) => new Set(s).add(idx));
                      setBukaPilihan(false);
                    }}
                    className="bg-canvas text-xs rounded-full"
                  >
                    + {baris.nama}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Uang Makan (Tarif Harian) */}
      <section aria-label="Uang makan" className="rounded-xl border border-hairline-soft bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label htmlFor="input-tarif-makan" className="text-sm font-bold text-ink">
              Uang makan (tarif per hari)
            </label>
            <p className="mt-0.5 text-xs text-steel">
              Dihitung berdasarkan jumlah hari hadir. Kosong berarti memakai tarif bawaan divisi.
            </p>
          </div>
          <Badge variant="tunggu" className="text-[12.5px]">
            Hanya per hari hadir
          </Badge>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <div className="max-w-xs">
            <InputUang
              id="input-tarif-makan"
              value={form.tarifMakan}
              onValueChange={onUbahTarifMakan}
              placeholder="Memakai tarif divisi"
            />
          </div>
          <p className="text-xs text-steel">
            {form.tarifMakan !== null
              ? `Perkiraan sebulan: ${rp(form.tarifMakan * hariKerjaSebulan)} (${hariKerjaSebulan} hari kerja).`
              : 'Memakai tarif divisi (tidak ada tarif khusus per orang).'}
          </p>
        </div>
      </section>

      {/* 5. Service Charge Notice */}
      <div className="rounded-xl border border-hairline bg-surface-pricing p-3 text-xs text-blue-pressed">
        <strong>Service charge:</strong> Tidak diisi di sini. Nominal service charge diisi per bulan pada saat Gaji Bulanan.
      </div>
    </div>
  );
}
