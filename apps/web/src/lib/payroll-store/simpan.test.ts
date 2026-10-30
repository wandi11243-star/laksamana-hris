import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ambilStruktur,
  ambilAuditPayroll,
  buatRun,
  daftarRapel,
  hapusAntrean,
  kunciRun,
  simpanStruktur,
  strukturDummy,
  tambahAntrean,
  tambahAuditPayroll,
  tambahRapel,
  totalRapel,
  ulidBaru,
} from './simpan';

beforeEach(() => {
  localStorage.removeItem('hris_payroll_v1');
  localStorage.removeItem('hris_nama');
});

describe('lock', () => {
  it('run terkunci tidak bisa diubah', () => {
    const r = buatRun('2026-11');
    const k = kunciRun('2026-11', 'pemilik-1');
    expect(k.terkunci).toBe(true);
    expect(() => kunciRun('2026-11', 'pemilik-1')).toThrow();
    expect(r.bulan).toBe('2026-11');
  });

  it('kunci ditolak bila antrean bulan itu belum kosong', () => {
    buatRun('2026-11');
    const item = tambahAntrean('2026-11', 'persetujuan-lembur');
    expect(() => kunciRun('2026-11', 'pemilik-1')).toThrow(/antrean/i);
    hapusAntrean(item.id);
    expect(kunciRun('2026-11', 'pemilik-1').terkunci).toBe(true);
  });

  it('kunci butuh run dan pengesah', () => {
    expect(() => kunciRun('2026-12', 'pemilik-1')).toThrow(/belum dibuat/);
    buatRun('2026-12');
    expect(() => kunciRun('2026-12', '  ')).toThrow(/pengesah/i);
  });
});

describe('struktur', () => {
  it('default dummy Rp 3jt, simpan mencatat audit diff', () => {
    expect(ambilStruktur('kru-1').pokok).toBe(3000000);
    const s = { ...ambilStruktur('kru-1'), pokok: 3000000 };
    simpanStruktur('kru-1', s);
    simpanStruktur('kru-1', { ...s, pokok: 3100000 });
    const audit = ambilAuditPayroll();
    expect(audit[audit.length - 1]!.ubah).toContain('pokok: 3000000 → 3100000');
    expect(ambilStruktur('kru-1').pokok).toBe(3100000);
  });

  it('submit ganda dengan kunci sama tidak menduplikasi', () => {
    buatRun('2026-11', { idempotencyKey: 'k-1' });
    const ulang = buatRun('2026-11', { idempotencyKey: 'k-1' });
    expect(ulang.bulan).toBe('2026-11');
    const k1 = kunciRun('2026-11', 'pemilik-1', { idempotencyKey: 'k-2' });
    const k2 = kunciRun('2026-11', 'pemilik-1', { idempotencyKey: 'k-2' });
    expect(k2.runId).toBe(k1.runId);
  });
});

describe('rapel', () => {  it('selisih dibawa ke bulan berikut, riwayat terkunci tak berubah', () => {
    const r = buatRun('2026-11');
    kunciRun('2026-11', 'pemilik-1');
    tambahRapel('2026-12', 150000);
    tambahRapel('2026-12', -50000);
    expect(totalRapel('2026-12')).toBe(100000);
    expect(daftarRapel('2026-12')).toHaveLength(2);
    expect(r.terkunci).toBe(false);
    expect(ambilAuditPayroll().some((a) => a.aksi.includes('kunci run 2026-11'))).toBe(true);
  });

  it('rapel ditolak bila bulan target sudah terkunci', () => {
    buatRun('2026-12');
    kunciRun('2026-12', 'pemilik-1');
    expect(() => tambahRapel('2026-12', 1000)).toThrow(/terkunci/);
  });
});

describe('audit (I4) + quota (I6)', () => {
  it('audit dibatasi 100 entri terakhir', () => {
    for (let i = 0; i < 150; i++) tambahAuditPayroll(`uji ${i}`, []);
    const a = ambilAuditPayroll();
    expect(a).toHaveLength(100);
    expect(a[0]!.aksi).toBe('uji 50');
    expect(a[99]!.aksi).toBe('uji 149');
  });

  it('quota penuh → pesan gagal ramah-UI', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('penuh', 'QuotaExceededError');
    });
    expect(() => simpanStruktur('kru-q', strukturDummy())).toThrow(/penyimpanan lokal penuh/i);
    vi.restoreAllMocks();
  });
});

describe('ulid', () => {
  it('26 char Crockford, tanpa nol tempel di depan', () => {
    const a = ulidBaru();
    const b = ulidBaru();
    for (const u of [a, b]) {
      expect(u).toHaveLength(26);
      expect(u).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
      expect(u.startsWith('000000')).toBe(false);
    }
  });

  it('time-ordered bila timestamp beda (stub waktu, anti-flake)', () => {
    const asli = Date.now;
    try {
      let t = 1761792000000;
      Date.now = () => t++;
      const awal = ulidBaru();
      const akhir = ulidBaru();
      expect(awal < akhir).toBe(true);
      expect(awal.slice(0, 10) < akhir.slice(0, 10)).toBe(true);
    } finally {
      Date.now = asli;
    }
  });
});
