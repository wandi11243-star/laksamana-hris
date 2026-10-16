import { describe, expect, it } from 'vitest';
import { pesanError } from '@laksamana/api';
import { pesanFitur } from './fitur';
import { perambanAplikasi } from './peramban';

describe('perambanAplikasi', () => {
  it('flags in-app browsers', () => {
    expect(perambanAplikasi('Mozilla/5.0 WhatsApp/2.24')).toBe(true);
    expect(perambanAplikasi('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Instagram')).toBe(true);
    expect(perambanAplikasi('Mozilla/5.0 [FBAN/FBIOS;FBAV/400]')).toBe(true);
    expect(perambanAplikasi('Mozilla/5.0 Line/14.0')).toBe(true);
    expect(perambanAplikasi('Mozilla/5.0 TikTok/32.0 Bytedance')).toBe(true);
  });

  it('passes real browsers', () => {
    expect(
      perambanAplikasi('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36'),
    ).toBe(false);
    expect(
      perambanAplikasi('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'),
    ).toBe(false);
  });
});

describe('pesanFitur', () => {
  it('is silent when everything exists', () => {
    expect(pesanFitur({ kamera: true, wasm: true, lokasi: true })).toEqual([]);
  });

  it('names each missing capability', () => {
    const pesan = pesanFitur({ kamera: false, wasm: false, lokasi: false });
    expect(pesan).toHaveLength(3);
    expect(pesan.join(' ')).toMatch(/kamera|WebAssembly|lokasi/);
  });
});

describe('pesanError', () => {
  it('maps codes to Indonesian', () => {
    expect(pesanError('unauthenticated')).toMatch(/masuk/i);
    expect(pesanError('tidak_ada', 'Jatuh kembali.')).toBe('Jatuh kembali.');
  });
});
