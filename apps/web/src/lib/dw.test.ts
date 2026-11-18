import { describe, expect, it } from 'vitest';
import type { DwAjuan, DwOverview, DwPekerja, DwPeran } from '@laksamana/api';
import { ApiError } from './api';
import {
  badanDw, barisDwDivisi, batasBulanDw, cocokChip, hariMingguDw, kelompokkanAjuan, kodeShiftDw, ringkasAjuan, seninWib, bentrokDari, bentrokOrangJam, biayaListDw, biayaSatuOrangDw, bolehKonfirmasiDw, catatanWajibDw, hitungDwPerDivisi,
  isianDariPekerja, kandidatDw, menungguDw, pilihanPosisiDw, saringDw, tautanWa,
  jamAbsenDw, keadaanAbsenDw, labelHadirDw, labelSumberHadir, pesanAbsenDw,
} from './dw';

const dasar: DwPekerja = {
  id: 'DW1', nama: 'Rina', gender: 'Wanita', area: 'Rumbai', divisi: 'bar,floor', posisi: 'Bar Helper', skill: '',
  status: 'AKTIF', dibuatAt: 1, terakhirKerja: '', kerjaBulanIni: 0, hp: '0812111', bank: 'BCA lama',
  bayarJenis: 'GOPAY', bayarBank: '', bayarNomor: '0812111', bayarNama: 'Rina S', catatan: '',
};
const budi: DwPekerja = { ...dasar, id: 'DW2', nama: 'Budi', divisi: 'kitchen', hp: '0813222', status: 'NONAKTIF' };
const divisi = [
  { id: 1, kode: 'bar', nama: 'Bar' },
  { id: 2, kode: 'kitchen', nama: 'Kitchen' },
  { id: 3, kode: 'office', nama: 'Office' },
];

describe('saringDw', () => {
  it('Aktif, Sudah keluar dan Semua memetakan ke AKTIF dan NONAKTIF', () => {
    const semua = [dasar, budi];
    expect(saringDw(semua, { lingkup: 'aktif', q: '' }).map((p) => p.id)).toEqual(['DW1']);
    expect(saringDw(semua, { lingkup: 'keluar', q: '' }).map((p) => p.id)).toEqual(['DW2']);
    expect(saringDw(semua, { lingkup: 'semua', q: '' })).toHaveLength(2);
  });
  it('divisi cocok lewat salah satu divisi DW, tanpa peduli huruf besar', () => {
    expect(saringDw([dasar, budi], { lingkup: 'semua', divisi: { kode: 'FLOOR', nama: 'Floor' }, q: '' }).map((p) => p.id)).toEqual(['DW1']);
  });
  it('cari menurut nama atau HP', () => {
    expect(saringDw([dasar, budi], { lingkup: 'semua', q: 'bud' }).map((p) => p.id)).toEqual(['DW2']);
    expect(saringDw([dasar, budi], { lingkup: 'semua', q: '0812' }).map((p) => p.id)).toEqual(['DW1']);
  });
});

describe('hitungDwPerDivisi', () => {
  it('menghitung DW aktif di tiap divisinya dan melewatkan divisi tanpa DW', () => {
    const hasil = hitungDwPerDivisi([dasar, budi, { ...dasar, id: 'DW3', divisi: 'bar' }], divisi);
    expect(hasil.get(1)).toBe(2);
    expect(hasil.has(2)).toBe(false);
    expect(hasil.has(3)).toBe(false);
  });
});

describe('badanDw', () => {
  it('mengirim ulang bank lama dan atas nama yang tersimpan, dan membuang nama bank bila bukan BANK', () => {
    const b = badanDw({ ...isianDariPekerja(dasar), bayarBank: 'BCA' }, dasar.bank);
    expect(b).toMatchObject({ bank: 'BCA lama', bayarNama: 'Rina S', bayarBank: '', divisi: ['bar', 'floor'], posisi: ['Bar Helper'] });
  });
});

describe('pilihanPosisiDw', () => {
  it('mengikuti divisi terpilih, setelan server didahulukan', () => {
    expect(pilihanPosisiDw(null, ['bar', 'floor'])).toEqual(['Bar Helper', 'Dishwasher', 'Waiter/Waitress', 'Host', 'Cleaning']);
    expect(pilihanPosisiDw({ posisiDivisi: { bar: ['Barista'] } }, ['bar'])).toEqual(['Barista']);
  });
});

const peran = (p: Partial<DwPeran>): DwPeran => ({ hrd: 0, head: 0, lihat: 0, admin: 0, nama: '', divisi: [], ...p });
const aj = (x: Partial<DwAjuan>): DwAjuan => ({
  id: 'A', dwId: 'DW1', tgl: '2099-01-03', m: '10:00', s: '18:00', divisi: 'bar', posisi: 'Bar Helper', catatan: '', status: 'DISETUJUI',
  dibuatAt: 1, dibuatOleh: '', hadir: '', hadirNota: '', hadirOleh: '', hadirAt: 0, putusAt: 0, putusOleh: '', putusNota: '', permintaanId: '', ...x,
});

describe('aturan DW', () => {
  it('keterangan wajib untuk semua kecuali HRD', () => {
    expect(catatanWajibDw(peran({ hrd: 1 }))).toBe(false);
    expect(catatanWajibDw(peran({ head: 1, divisi: ['bar'] }))).toBe(true);
  });
  it('kehadiran: baris disetujui, oleh HRD atau kepala divisi baris itu', () => {
    expect(bolehKonfirmasiDw(aj({}), peran({ hrd: 1 }))).toBe(true);
    expect(bolehKonfirmasiDw(aj({}), peran({ head: 1, divisi: ['bar'] }))).toBe(true);
    expect(bolehKonfirmasiDw(aj({}), peran({ head: 1, divisi: ['kitchen'] }))).toBe(false);
    expect(bolehKonfirmasiDw(aj({ status: 'MENUNGGU' }), peran({ hrd: 1 }))).toBe(false);
  });
  it('bentrok jam termasuk shift lewat tengah malam dari hari sebelumnya, dan mengabaikan baris yang sedang diubah', () => {
    const semalam = aj({ id: 'S', tgl: '2099-01-02', m: '20:00', s: '02:00' });
    expect(bentrokOrangJam([semalam], 'DW1', '2099-01-03', '01:00', '05:00')?.id).toBe('S');
    expect(bentrokOrangJam([semalam], 'DW1', '2099-01-03', '03:00', '05:00')).toBeNull();
    expect(bentrokOrangJam([semalam], 'DW1', '2099-01-03', '01:00', '05:00', 'S')).toBeNull();
    expect(bentrokOrangJam([aj({ status: 'DITOLAK' })], 'DW1', '2099-01-03', '10:00', '12:00')).toBeNull();
  });
  it('biaya: tarif posisi ditambah bonus shift panjang, hanya ALFA yang tidak dibayar', () => {
    const set = { tarif: { 'Bar Helper': 100000 }, jamDasar: 6, tambahanPanjang: 20000 };
    expect(biayaSatuOrangDw(set, 'Bar Helper', '10:00', '16:00')).toBe(100000);
    expect(biayaSatuOrangDw(set, 'Bar Helper', '10:00', '18:00')).toBe(120000);
    expect(biayaListDw(set, [aj({}), aj({ hadir: 'ALFA' }), aj({ hadir: 'TELAT', m: '10:00', s: '14:00' })])).toBe(220000);
  });
  it('kandidat: DW aktif di divisi dan posisi itu, yang paling lama tidak kerja dulu', () => {
    const a = { ...dasar, id: 'A', nama: 'A', terakhirKerja: '2026-01-05' };
    const b = { ...dasar, id: 'B', nama: 'B', terakhirKerja: '2026-01-01' };
    const c = { ...dasar, id: 'C', nama: 'C', status: 'NONAKTIF' };
    const d = { ...dasar, id: 'D', nama: 'D', divisi: 'kitchen', posisi: 'Kitchen Helper' };
    expect(kandidatDw([a, b, c, d], 'bar', 'Bar Helper').map((p) => p.id)).toEqual(['B', 'A']);
  });
  it('tautan WhatsApp: 08 jadi 62, nomor tak layak kosong', () => {
    expect(tautanWa('0812-1112-223')).toBe('https://wa.me/628121112223');
    expect(tautanWa('+62 812 1112 223')).toBe('https://wa.me/628121112223');
    expect(tautanWa('0812')).toBe('');
    expect(tautanWa(undefined)).toBe('');
  });
  it('409 overlap membawa bentrok; galat lain tidak', () => {
    const e = new ApiError(409, { code: 'overlap', message: 'x', details: { saved: false, bentrok: { nama: 'Rina', m: '10:00' } } });
    expect(bentrokDari(e)).toEqual({ nama: 'Rina', m: '10:00' });
    expect(bentrokDari(new ApiError(422, { code: 'rejected', message: 'x' }))).toBeNull();
  });
  it('yang menunggu HRD dihitung hanya untuk HRD', () => {
    const data = { setting: null, pekerja: [], permintaan: [{ status: 'MENUNGGU' }, { status: 'DISETUJUI' }], ajuan: [aj({ status: 'MENUNGGU' }), aj({})], peran: peran({ hrd: 1 }) } as unknown as DwOverview;
    expect(menungguDw(data).permintaan).toHaveLength(1);
    expect(menungguDw(data).ajuan).toHaveLength(1);
    expect(menungguDw({ ...data, peran: peran({ head: 1 }) })).toEqual({ permintaan: [], ajuan: [] });
    expect(menungguDw(null)).toEqual({ permintaan: [], ajuan: [] });
  });
  it('roster: baris DW dipilih menurut kode atau nama divisi tanpa peduli huruf besar', () => {
    const baris = [{ id: '1', dwId: 'DW1', nama: 'Rina', divisi: 'bar', posisi: '', tgl: '2099-01-03', m: '10:00', s: '18:00' }];
    expect(barisDwDivisi(baris, [undefined, 'BAR'])).toHaveLength(1);
    expect(barisDwDivisi(baris, ['Kitchen'])).toHaveLength(0);
    expect(barisDwDivisi(baris, [undefined])).toHaveLength(0);
  });
});

describe('minggu, ringkasan, pengelompokan', () => {
  it('Senin dan tujuh hari minggunya, Minggu masuk minggu sebelumnya', () => {
    expect(seninWib('2099-01-07')).toBe('2099-01-05');
    expect(seninWib('2099-01-11')).toBe('2099-01-05');
    expect(seninWib('2099-01-05')).toBe('2099-01-05');
    expect(hariMingguDw('2099-01-05')).toHaveLength(7);
    expect(hariMingguDw('2099-01-05')[6]).toBe('2099-01-11');
    expect(batasBulanDw('2099-02')).toEqual({ dari: '2099-02-01', sampai: '2099-02-28' });
  });
  it('chip: Hadir berarti Hadir atau Telat pada shift disetujui, Alfa hanya yang tidak hadir', () => {
    expect(cocokChip(aj({ hadir: 'TELAT' }), 'HADIR')).toBe(true);
    expect(cocokChip(aj({ hadir: '' }), 'HADIR')).toBe(false);
    expect(cocokChip(aj({ hadir: 'ALFA' }), 'ALFA')).toBe(true);
    expect(cocokChip(aj({ status: 'MENUNGGU', hadir: 'ALFA' }), 'ALFA')).toBe(false);
    const r = ringkasAjuan([aj({ hadir: 'HADIR' }), aj({ hadir: 'ALFA' }), aj({ status: 'MENUNGGU' })], { tarif: { 'Bar Helper': 100000 }, jamDasar: 6, tambahanPanjang: 20000 });
    expect(r).toEqual({ menunggu: 1, disetujui: 2, hadir: 1, alfa: 1, biaya: 120000 });
  });
  it('pengelompokan per tanggal lalu per permintaan, dengan hitungan terisi', () => {
    const pm = { id: 'PM1', divisi: 'bar', tgl: '2099-01-03', m: '18:30', s: '23:00', posisi: 'Bar Helper', jumlah: 4, catatan: '', status: 'DISETUJUI', dibuatAt: 1, dibuatOleh: '', diubahAt: 0, diubahOleh: '', putusAt: 0, putusOleh: '', putusNota: '', usulan: [] };
    const rows = [aj({ id: 'a', permintaanId: 'PM1' }), aj({ id: 'b', permintaanId: 'PM1', dwId: 'DW2' }), aj({ id: 'c', tgl: '2099-01-04' }), aj({ id: 'd', dwId: 'DW3' })];
    const hari = kelompokkanAjuan(rows, [pm], rows);
    expect(hari.map((h) => h.tgl)).toEqual(['2099-01-03', '2099-01-04']);
    expect(hari[0]!.kelompok.map((k) => k.judul)).toEqual(['Bar 18:30 · 2/4 terisi', 'Bar · diajukan langsung']);
    expect(hari[0]!.kelompok[0]!.rows.map((r) => r.id)).toEqual(['a', 'b']);
  });
  it('shift DW memakai palet pagi, siang, malam menurut jam mulai', () => {
    expect([kodeShiftDw('08:00'), kodeShiftDw('13:00'), kodeShiftDw('18:30')]).toEqual(['pagi', 'siang', 'malam']);
  });
});

describe('absen DW', () => {
  it('labelHadirDw: kosong dibaca Belum', () => {
    expect(labelHadirDw('HADIR')).toBe('Hadir');
    expect(labelHadirDw('TELAT')).toBe('Telat');
    expect(labelHadirDw('ALFA')).toBe('Tidak hadir');
    expect(labelHadirDw('')).toBe('Belum');
    expect(labelHadirDw(undefined)).toBe('Belum');
  });

  it('labelSumberHadir membedakan absen, diubah manual dan diisi manual', () => {
    const absen = { masuk: '08:00', pulang: null, lupa_pulang: false, masuk_status: 'VALID' };
    expect(labelSumberHadir('ABSEN', absen)).toBe('dari absen');
    expect(labelSumberHadir('MANUAL', absen)).toBe('diubah manual');
    expect(labelSumberHadir('MANUAL', null)).toBe('diisi manual');
    expect(labelSumberHadir('', null)).toBe('');
    expect(labelSumberHadir(undefined, undefined)).toBe('');
  });

  it('jamAbsenDw dan keadaanAbsenDw', () => {
    expect(jamAbsenDw(null)).toBe('');
    expect(jamAbsenDw({ masuk: '08:10', pulang: null, lupa_pulang: false, masuk_status: 'VALID' })).toBe('Masuk 08:10');
    expect(jamAbsenDw({ masuk: '08:10', pulang: '17:00', lupa_pulang: false, masuk_status: 'VALID' })).toBe('Masuk 08:10 · Pulang 17:00');
    expect(keadaanAbsenDw(null)).toBe('belum_masuk');
    expect(keadaanAbsenDw({ masuk: '08:10', pulang: null, lupa_pulang: true, masuk_status: 'VALID' })).toBe('sudah_masuk');
    expect(keadaanAbsenDw({ masuk: '08:10', pulang: '17:00', lupa_pulang: false, masuk_status: 'VALID' })).toBe('sudah_pulang');
  });

  it('pesanAbsenDw: kosong saat aktif, pesan sesuai alasan saat tertutup', () => {
    expect(pesanAbsenDw({ aktif: true, alasan: '', mulai: '2026-12-01' })).toBe('');
    expect(pesanAbsenDw(undefined)).toBe('');
    expect(pesanAbsenDw({ aktif: false, alasan: 'divisi', mulai: '2026-12-01' })).toBe('Absen DW belum dibuka untuk divisimu.');
    expect(pesanAbsenDw({ aktif: false, alasan: 'belum_aktif', mulai: '2026-12-01' })).toBe('Absen DW mulai 1 Desember 2026.');
    expect(pesanAbsenDw({ aktif: false, alasan: 'belum_aktif', mulai: '' })).toBe('Absen DW belum dibuka.');
  });
});
