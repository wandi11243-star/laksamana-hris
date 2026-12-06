// Bank details, tax identification (NPWP/PTKP), and employment status panel.

import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { kategoriTerDariPtkp } from '@/lib/payroll/hitung';
import { labelStatusKerja } from './helpers';
import type { FormStrukturData } from './types';

const PTKP_OPSI = ['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'];

interface RekeningStatusPanelProps {
  form: FormStrukturData;
  onUbahForm: (patch: Partial<FormStrukturData>) => void;
  daftarBank: string[];
  pajakAktif: boolean;
  statusKerjaKaryawan?: string | null;
}

export function RekeningStatusPanel({
  form,
  onUbahForm,
  daftarBank,
  pajakAktif,
  statusKerjaKaryawan,
}: RekeningStatusPanelProps) {
  const opsiBank = [...new Set([...daftarBank, form.bank])].filter(Boolean);
  const kategoriTer = kategoriTerDariPtkp(form.ptkp);
  const hasStatusKaryawan = Boolean(statusKerjaKaryawan && statusKerjaKaryawan.trim() !== '');

  return (
    <section
      aria-label="Status dan bank"
      className="flex flex-col gap-4 rounded-panel border border-hairline-soft bg-card shadow-panel p-5 sm:p-6"
    >
      <div>
        <h3 className="text-base font-bold text-ink">Rekening &amp; Status</h3>
        <p className="text-xs text-steel">Ketentuan transfer gaji, status pajak, dan kepesertaan denda.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Status Karyawan */}
        {hasStatusKaryawan ? (
          <div className="flex flex-col justify-center rounded-xl border border-hairline-soft bg-surface p-3">
            <span className="text-xs font-semibold text-steel">Status karyawan</span>
            <span className="text-sm font-bold text-ink mt-0.5">
              {labelStatusKerja(statusKerjaKaryawan)}
            </span>
            <span className="mt-1 text-[12.5px] text-steel">
              Mengikuti data karyawan. Denda telat dan alpa hanya untuk probation.
            </span>
          </div>
        ) : (
          <Label>
            Status karyawan
            <NativeSelect
              value={form.status}
              onChange={(e) => onUbahForm({ status: e.target.value as 'probation' | 'tetap' })}
              aria-label="Status karyawan"
            >
              <option value="probation">Training (probation)</option>
              <option value="tetap">Lulus (tetap)</option>
            </NativeSelect>
            <span className="text-[12.5px] font-normal text-steel">
              Denda telat/alpa hanya untuk probation.
            </span>
          </Label>
        )}

        {/* Bank */}
        <Label>
          Bank
          <NativeSelect
            value={form.bank}
            onChange={(e) => onUbahForm({ bank: e.target.value })}
            aria-label="Bank rekening"
          >
            {opsiBank.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </NativeSelect>
        </Label>

        {/* Nomor Rekening */}
        <Label>
          Nomor rekening
          <Input
            value={form.rekening}
            onChange={(e) => onUbahForm({ rekening: e.target.value })}
            placeholder="Nomor rekening"
          />
        </Label>

        {/* NPWP & PTKP (if tax is active) */}
        {pajakAktif && (
          <>
            <Label>
              NPWP
              <Input
                value={form.npwp}
                onChange={(e) => onUbahForm({ npwp: e.target.value })}
                placeholder="16 digit NPWP"
              />
            </Label>

            <Label>
              PTKP
              <NativeSelect
                value={form.ptkp}
                onChange={(e) => onUbahForm({ ptkp: e.target.value })}
                aria-label="PTKP"
              >
                {PTKP_OPSI.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </NativeSelect>
              <span className="text-[12.5px] font-normal text-steel">
                Kategori TER mengikuti PTKP: {kategoriTer}.
              </span>
            </Label>
          </>
        )}
      </div>
    </section>
  );
}
