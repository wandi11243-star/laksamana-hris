export interface BerkasData {
  url: string;
  ukuran: number;
  sha256: string;
  label: string;
}

export interface ManifesData {
  rev: string;
  berkas: BerkasData[];
}

export type StatusData = 'memeriksa' | 'perlu-unduh' | 'mengunduh' | 'siap' | 'gagal';

export type JenisGalatData = 'offline' | 'penuh' | 'rusak';

export class GalatData extends Error {
  readonly jenis: JenisGalatData;
  constructor(jenis: JenisGalatData, pesan: string) {
    super(pesan);
    this.name = 'GalatData';
    this.jenis = jenis;
  }
}

export interface ProgresUnduh {
  selesaiByte: number;
  totalByte: number;
  urlAktif: string;
  selesaiBerkas: string[];
}
