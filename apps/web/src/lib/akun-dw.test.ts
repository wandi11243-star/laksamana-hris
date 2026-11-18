import { describe, expect, it } from 'vitest';
import { kelompokkanJadwal, labelAkunDw, pesanWaAkunDw, ruteBolehDw, tautanWaAkunDw } from './akun-dw';

describe('akun DW', () => {
  it('pesan WhatsApp memuat login, PIN, dan alamat HRIS', () => {
    const p = pesanWaAkunDw('Rina', '081211122233', '048213');
    expect(p).toContain('Login: 081211122233');
    expect(p).toContain('PIN: 048213');
    expect(p).toContain('https://hris.laksamanamuda.id');
  });

  it('tautan WhatsApp mengubah 08 menjadi 62 dan mengosongkan nomor tak valid', () => {
    const t = tautanWaAkunDw('081211122233', 'Rina', 'dw.x', '123456');
    expect(t.startsWith('https://wa.me/6281211122233?text=')).toBe(true);
    expect(decodeURIComponent(t.split('?text=')[1] ?? '')).toContain('PIN: 123456');
    expect(tautanWaAkunDw('', 'Rina', 'x', '1')).toBe('');
  });

  it('label status akun', () => {
    expect(labelAkunDw('AKTIF')).toBe('Akun aktif');
    expect(labelAkunDw('NONAKTIF')).toBe('Akun nonaktif');
    expect(labelAkunDw('BELUM_ADA')).toBe('Belum ada akun');
  });

  it('DW hanya boleh membuka rute DW dan pendaftaran wajah', () => {
    for (const r of ['/', '/absen', '/jadwal-saya', '/riwayat', '/upah-saya', '/profil', '/daftar-wajah', '/lengkapi-wajah', '/profil/']) expect(ruteBolehDw(r)).toBe(true);
    for (const r of ['/pengajuan/cuti', '/slip', '/direktori', '/roster', '/kelola']) expect(ruteBolehDw(r)).toBe(false);
  });

  it('jadwal dikelompokkan per tanggal naik, shift sehari urut jam mulai', () => {
    const b = (id: string, tgl: string, mulai: string) => ({ id, tgl, mulai, selesai: '23:00', divisi: 'bar', posisi: 'Bar Helper', status: 'DISETUJUI', catatan: '' });
    const h = kelompokkanJadwal([b('3', '2026-11-20', '18:00'), b('1', '2026-11-19', '18:00'), b('2', '2026-11-19', '10:00')]);
    expect(h.map((x) => x.tgl)).toEqual(['2026-11-19', '2026-11-20']);
    expect(h[0]?.baris.map((x) => x.id)).toEqual(['2', '1']);
  });
});
