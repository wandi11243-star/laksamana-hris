// Mass-upload bank file for a locked payroll run. One row per crew with an
// explicit bank column: rows default to the configured bankUtama (single
// main bank) while a per-crew bank keeps multi-bank transfers working in
// the same file. Pure string building only — the screen owns the download.

import type { FormatFileBank } from '../payroll-store/pengaturan';

export interface BarisBank {
  nama: string;
  rekening: string;
  nominal: number;
  bank: string;
}

function selCsv(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Header matches the mass-upload layout; nominal is whole rupiah.
export function eksporBank(baris: BarisBank[]): string {
  const isi = baris.map((b) =>
    [selCsv(b.nama), selCsv(b.rekening), selCsv(b.bank), Math.round(Math.max(0, b.nominal))].join(','),
  );
  return ['nama,rekening,bank,nominal', ...isi].join('\n');
}

export function namaFileBank(bulan: string, terkunci: boolean, format: FormatFileBank = 'csv'): string {
  const ekstensi = format === 'xlsx' ? 'xlsx' : 'csv';
  return `gaji-${bulan}${terkunci ? '' : '-draft'}.${ekstensi}`;
}
