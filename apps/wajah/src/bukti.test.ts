import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GalatBukti, tandaTangani, verifikasiBukti, type PayloadBukti } from './bukti.js';

// Shared vector (S3): the same payload + secret + token must verify in the
// PHP verifier too. Kept as a repo fixture so CI runs without /tmp.
const VEKTOR = JSON.parse(
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), './__fixtures__/vektor-bukti.json'), 'utf8'),
) as { secret: string; payload: PayloadBukti; token: string };

describe('buktiWajah', () => {
  it('token byte-sama dengan vektor bersama untuk input yang sama', () => {
    expect(tandaTangani(VEKTOR.payload, VEKTOR.secret)).toBe(VEKTOR.token);
  });

  it('token vektor lolos verifikasi', () => {
    const hasil = verifikasiBukti(VEKTOR.token, VEKTOR.secret, { sekarangDetik: VEKTOR.payload.iat + 60 });
    expect(hasil.model).toBe('sface-2021dec-int8');
    expect(hasil.descriptor).toHaveLength(128);
  });

  it('token rusak ditolak', () => {
    const [badan] = VEKTOR.token.split('.');
    const rusak = `${badan}x.invalidsignature`;
    expect(() => verifikasiBukti(rusak, VEKTOR.secret, { sekarangDetik: VEKTOR.payload.iat + 60 })).toThrow(GalatBukti);
    const tanpaTitik = 'tidakadagaris';
    expect(() => verifikasiBukti(tanpaTitik, VEKTOR.secret, { sekarangDetik: VEKTOR.payload.iat + 60 })).toThrow(GalatBukti);
  });

  it('tanda tangan salah ditolak', () => {
    expect(() => verifikasiBukti(VEKTOR.token, 'rahasia-yang-salah', { sekarangDetik: VEKTOR.payload.iat + 60 })).toThrow(GalatBukti);
  });

  it('token kedaluwarsa ditolak', () => {
    const basi = tandaTangani({ ...VEKTOR.payload, iat: 1_000_000 }, VEKTOR.secret);
    expect(() => verifikasiBukti(basi, VEKTOR.secret, { sekarangDetik: 2_000_000 })).toThrow(GalatBukti);
  });

  it('token dari masa depan jauh ditolak, selisih jam kecil ditoleransi', () => {
    const depan = tandaTangani({ ...VEKTOR.payload, iat: 2_000_000 }, VEKTOR.secret);
    expect(() => verifikasiBukti(depan, VEKTOR.secret, { sekarangDetik: 1_000_000 })).toThrow(GalatBukti);
    const sedikitDepan = tandaTangani({ ...VEKTOR.payload, iat: 1_000_010 }, VEKTOR.secret);
    expect(verifikasiBukti(sedikitDepan, VEKTOR.secret, { sekarangDetik: 1_000_000 }).iat).toBe(1_000_010);
  });
});
