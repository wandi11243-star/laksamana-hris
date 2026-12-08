// Typed photo errors shared by the pipeline runners and the HTTP layer,
// so a corrupt JPEG maps to foto_tidak_valid (422) and an over-resolution
// one to terlalu_besar (413) instead of a generic 500.

export type KodeFoto = 'foto_tidak_valid' | 'terlalu_besar' | 'wajah_palsu';

const STATUS: Record<KodeFoto, number> = { foto_tidak_valid: 422, terlalu_besar: 413, wajah_palsu: 422 };

export class GalatFoto extends Error {
  readonly kode: KodeFoto;
  readonly status: number;

  constructor(kode: KodeFoto, pesan: string) {
    super(pesan);
    this.name = 'GalatFoto';
    this.kode = kode;
    this.status = STATUS[kode];
  }
}
