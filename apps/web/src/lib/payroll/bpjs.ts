// Employee deductions and employer cost under the versioned BPJS table
// (D2). Pure: rates and wage caps come from PengaturanPayroll via tabel.ts.

import type { TabelBpjsTahun } from '../payroll-store/pengaturan';

export interface PotonganBpjs {
  kesehatan: number;
  jht: number;
  jp: number;
  total: number;
}

export interface BiayaBpjs {
  kesehatan: number;
  jht: number;
  jp: number;
  jkk: number;
  jkm: number;
  total: number;
}

function persen(upah: number, persen: number): number {
  return Math.round((Math.max(0, upah) * persen) / 100);
}

// Employee share: Kesehatan 1% and JP 1% honor their wage caps; JHT 2% does not.
export function hitungBpjsKaryawan(upahBpjs: number, tabel: TabelBpjsTahun): PotonganBpjs {
  const kesehatan = persen(Math.min(upahBpjs, tabel.batasUpahKesehatan), tabel.kesehatanPersenKaryawan);
  const jht = persen(upahBpjs, tabel.jhtPersenKaryawan);
  const jp = persen(Math.min(upahBpjs, tabel.batasUpahJp), tabel.jpPersenKaryawan);
  return { kesehatan, jht, jp, total: kesehatan + jht + jp };
}

// Employer share (cost report + slips): JKK/JKM ride on the full BPJS wage.
export function hitungBpjsPerusahaan(upahBpjs: number, tabel: TabelBpjsTahun): BiayaBpjs {
  const kesehatan = persen(Math.min(upahBpjs, tabel.batasUpahKesehatan), tabel.kesehatanPersenPerusahaan);
  const jht = persen(upahBpjs, tabel.jhtPersenPerusahaan);
  const jp = persen(Math.min(upahBpjs, tabel.batasUpahJp), tabel.jpPersenPerusahaan);
  const jkk = persen(upahBpjs, tabel.jkkPersenPerusahaan);
  const jkm = persen(upahBpjs, tabel.jkmPersenPerusahaan);
  return { kesehatan, jht, jp, jkk, jkm, total: kesehatan + jht + jp + jkk + jkm };
}
