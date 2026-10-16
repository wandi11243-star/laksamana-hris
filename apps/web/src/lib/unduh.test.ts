import { describe, expect, it } from 'vitest';
import { normalkanJalurServer } from './unduh';
import { apiBaseUrl } from './konfig';

describe('normalkanJalurServer', () => {
  it('memangkas awalan /api/v1 milik base agar tidak ganda', () => {
    const dasar = apiBaseUrl();
    if (!dasar.endsWith('/api/v1')) return;
    expect(normalkanJalurServer('/api/v1/hris/punches/abc/photo')).toBe('/hris/punches/abc/photo');
  });

  it('membiarkan jalur relatif-ke-base apa adanya', () => {
    expect(normalkanJalurServer('/hris/faces/u-1/photo')).toBe('/hris/faces/u-1/photo');
  });
});
