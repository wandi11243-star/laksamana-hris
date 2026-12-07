import type { Karyawan } from '@laksamana/api';

// Extra personal fields of a Karyawan (birth place, religion, marital status,
// blood group, ID-card address, BPJS numbers). The server only sends the keys
// once its database has the columns, so every screen asks `dukungProfilTambahan`
// before it shows, edits or imports them.

export const KOLOM_TAMBAHAN = ['tempat_lahir', 'agama', 'status_nikah', 'golongan_darah', 'alamat_ktp', 'bpjs_tk', 'bpjs_kes'] as const;
export type KolomTambahan = (typeof KOLOM_TAMBAHAN)[number];

export type Opsi = readonly (readonly [kode: string, label: string])[];

export const OPSI_AGAMA: Opsi = [
  ['ISLAM', 'Islam'], ['KRISTEN', 'Kristen'], ['KATOLIK', 'Katolik'], ['HINDU', 'Hindu'], ['BUDDHA', 'Buddha'], ['KONGHUCU', 'Konghucu'],
];

export const OPSI_STATUS_NIKAH: Opsi = [
  ['BELUM_KAWIN', 'Belum menikah'], ['KAWIN', 'Menikah'], ['CERAI_HIDUP', 'Cerai hidup'], ['CERAI_MATI', 'Cerai mati'],
];

export const OPSI_GOLONGAN_DARAH: Opsi = [['A', 'A'], ['B', 'B'], ['AB', 'AB'], ['O', 'O']];

/** The label of a code, or the code itself when it is not in the list. */
export function labelOpsi(opsi: Opsi, kode: string | null | undefined): string {
  if (!kode) return '';
  return opsi.find(([k]) => k === kode)?.[1] ?? kode;
}

export function dukungProfilTambahan(k: Pick<Karyawan, 'tempat_lahir'>): boolean {
  return k.tempat_lahir !== undefined;
}

export function nilaiAwalTambahan(k: Karyawan): Record<KolomTambahan, string> {
  return {
    tempat_lahir: k.tempat_lahir ?? '', agama: k.agama ?? '', status_nikah: k.status_nikah ?? '', golongan_darah: k.golongan_darah ?? '',
    alamat_ktp: k.alamat_ktp ?? '', bpjs_tk: k.bpjs_tk ?? '', bpjs_kes: k.bpjs_kes ?? '',
  };
}
