import { describe, expect, it } from 'vitest';
import type { CocokLowongan, KelompokCv, StatusKriteriaCv } from '@laksamana/api';
import { alasanKelompok } from './AnalisaCv';

const c = (kelompok: KelompokCv, skor: number, ...k: [string, StatusKriteriaCv, boolean?][]): Pick<CocokLowongan, 'kelompok' | 'skor' | 'kriteria'> => ({
  kelompok, skor, kriteria: k.map(([teks, status, wajib]) => ({ teks, status, wajib, kutipan: null })),
});

describe('alasanKelompok', () => {
  it.each([
    ['fails a must-have', c('TIDAK_SYARAT', 50, ['Lulusan IT', 'BERTENTANGAN', true], ['Excel', 'BERTENTANGAN']), 'CV tidak sesuai dengan syarat wajib: Lulusan IT.'],
    ['poor fit', c('KURANG_COCOK', 20, ['Shift malam', 'BERTENTANGAN'], ['Kopi', 'TIDAK_TERLIHAT']), 'Nilainya di bawah 40 dan CV tidak sesuai dengan: Shift malam.'],
    ['good without must-haves', c('POTENSIAL', 100, ['Kopi', 'TERPENUHI']), 'Nilainya 70 ke atas dan tidak ada yang bertentangan.'],
    ['silent CV', c('PERLU_DICEK', 0, ['Kopi', 'TIDAK_TERLIHAT']), 'CV tidak menyebut satu pun kriteria, jadi perlu ditanyakan ke kandidat.'],
    ['high score, silent must-have', c('PERLU_DICEK', 75, ['SIM C', 'TIDAK_TERLIHAT', true], ['Kopi', 'TERPENUHI']), 'Syarat wajib belum disebut di CV: SIM C.'],
    ['middling', c('PERLU_DICEK', 50, ['Kopi', 'TERPENUHI'], ['Kas', 'BERTENTANGAN']), 'CV tidak sesuai dengan: Kas. Nilainya belum sampai 70.'],
  ])('%s', (_, isi, harap) => expect(alasanKelompok(isi)).toBe(harap));
});
