import { describe, expect, it } from 'vitest';
import type { Karyawan } from '@laksamana/api';
import { bacaTalenta, kunciNama, ringkas, susunHasil, susunPermintaan, tanggalIso, type BarisTalenta } from './impor-talenta';

const HARI_INI = '2026-12-07';

const KEPALA = ['Employee ID', 'Full Name', 'Join Date', 'Email', 'Birth Date', 'Residential Address', 'Citizen ID Address', 'NIK (NPWP 16 Digit)', 'Gender', 'Approval Line'];

function lembar(...isi: unknown[][]): unknown[][] {
  return [KEPALA, ...isi];
}

function karyawan(sisa: Partial<Karyawan> & { user_id: string; nama: string }): Karyawan {
  return {
    aktif: true, tim: '', divisi: null, divisi_impor: null, jabatan: null, jabatan_impor: null, atasan_user_id: null,
    shift_bawaan: null, atasan: null, status_kerja: 'KONTRAK', tanggal_gabung: null, akhir_percobaan: null, akhir_kontrak: null,
    tanggal_keluar: null, alasan_keluar: null, catatan_keluar: null, berubah: 3, ...sisa,
  };
}

function baris(sisa: Partial<BarisTalenta>): BarisTalenta {
  return {
    baris: 2, nama: 'Budi Contoh', email: '', tanggalLahir: '', jenisKelamin: '', alamat: '', alamatKtp: '', nik: '', tanggalGabung: '', atasan: '',
    tempatLahir: '', agama: '', statusNikah: '', golonganDarah: '', bpjsTk: '', bpjsKes: '', ...sisa,
  };
}

describe('tanggalIso', () => {
  it('membaca ISO, DD/MM/YYYY, nomor seri Excel, dan Date', () => {
    expect(tanggalIso('1999-05-19')).toBe('1999-05-19');
    expect(tanggalIso('19/05/1999')).toBe('1999-05-19');
    expect(tanggalIso(36_299)).toBe('1999-05-19');
    expect(tanggalIso(new Date(Date.UTC(1999, 4, 19)))).toBe('1999-05-19');
  });

  it('menolak tanggal yang tidak ada di kalender dan teks lain', () => {
    expect(tanggalIso('2027-02-30')).toBe('');
    expect(tanggalIso('kemarin')).toBe('');
    expect(tanggalIso('')).toBe('');
  });
});

describe('bacaTalenta', () => {
  it('memetakan kolom berdasarkan nama header, bukan urutan', () => {
    const hasil = bacaTalenta([
      ['Barcode', 'Gender', 'Full Name', 'Birth Date'],
      ['9', 'Female', 'Siti Contoh', '2000-01-02'],
    ]);
    expect(hasil.galat).toBe('');
    expect(hasil.baris[0]).toMatchObject({ nama: 'Siti Contoh', jenisKelamin: 'Female', tanggalLahir: '2000-01-02', baris: 2 });
  });

  it('melewati baris tanpa nama dan menandai nomor baris sheet', () => {
    const hasil = bacaTalenta(lembar([], ['1', 'Ani Contoh'], ['', '']));
    expect(hasil.baris).toHaveLength(1);
    expect(hasil.baris[0]?.baris).toBe(3);
  });

  it('menolak berkas yang bukan ekspor Talenta', () => {
    expect(bacaTalenta([['Tanggal', 'Jumlah'], ['1', '2']]).galat).toMatch(/Full Name/);
    expect(bacaTalenta([KEPALA]).galat).toMatch(/tidak berisi/);
  });
});

describe('kunciNama', () => {
  it('menyamakan titik, spasi ganda, dan huruf besar', () => {
    expect(kunciNama('M.  Rizki Arfan')).toBe(kunciNama('m rizki arfan'));
  });
});

describe('susunHasil: pencocokan', () => {
  const daftar = [
    karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test' }),
    karyawan({ user_id: 'u2', nama: 'Sari Contoh', email: 'sari@contoh.test' }),
    karyawan({ user_id: 'u3', nama: 'Kembar Contoh', email: '' }),
    karyawan({ user_id: 'u4', nama: 'Kembar Contoh', email: '' }),
  ];

  it('mencocokkan lewat email dulu, walau nama berbeda', () => {
    const [h] = susunHasil([baris({ nama: 'Nama Lain', email: 'BUDI@contoh.test' })], daftar, HARI_INI);
    expect(h).toMatchObject({ status: 'cocok', cara: 'email' });
    expect(h?.karyawan?.user_id).toBe('u1');
  });

  it('jatuh ke nama bila email tidak cocok', () => {
    const [h] = susunHasil([baris({ nama: 'sari  contoh', email: 'lain@contoh.test' })], daftar, HARI_INI);
    expect(h).toMatchObject({ status: 'cocok', cara: 'nama' });
    expect(h?.karyawan?.user_id).toBe('u2');
  });

  it('tidak menebak bila dua orang punya nama sama, dan melaporkan yang tidak ada', () => {
    const [kembar, hilang] = susunHasil([baris({ nama: 'Kembar Contoh' }), baris({ nama: 'Orang Baru' })], daftar, HARI_INI);
    expect(kembar?.status).toBe('ganda');
    expect(hilang?.status).toBe('tidak-ada');
  });
});

describe('susunHasil: usulan isian', () => {
  const budi = karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test', jenis_kelamin: null, tanggal_lahir: null });

  it('mengisi yang kosong dan menandai nilai berbeda sebagai beda', () => {
    const k = karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test', alamat: 'Jl. Lama 1', tanggal_lahir: null });
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', tanggalLahir: '1999-05-19', alamat: 'Jl. Baru 2', jenisKelamin: 'Male' })], [k], HARI_INI);
    const per = Object.fromEntries((h?.usulan ?? []).map((u) => [u.field, u]));
    expect(per.tanggal_lahir).toMatchObject({ jenis: 'isi', baru: '1999-05-19' });
    expect(per.jenis_kelamin).toMatchObject({ jenis: 'isi', baru: 'L', teksBaru: 'Laki-laki' });
    expect(per.alamat).toMatchObject({ jenis: 'beda', teksLama: 'Jl. Lama 1', baru: 'Jl. Baru 2' });
  });

  it('tidak mengusulkan apa pun bila nilainya sudah sama (alamat tidak peka huruf besar dan titik)', () => {
    const k = karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test', alamat: 'jl. mawar no 1', tanggal_lahir: '1999-05-19' });
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', tanggalLahir: '1999-05-19', alamat: 'Jl Mawar No. 1' })], [k], HARI_INI);
    expect(h?.usulan).toEqual([]);
    expect(h?.sama).toBe(2);
  });

  it('memakai alamat KTP hanya bila alamat domisili kosong', () => {
    const [a] = susunHasil([baris({ email: 'budi@contoh.test', alamat: 'Domisili', alamatKtp: 'KTP' })], [budi], HARI_INI);
    const [b] = susunHasil([baris({ email: 'budi@contoh.test', alamat: '', alamatKtp: 'KTP' })], [budi], HARI_INI);
    expect(a?.usulan.find((u) => u.field === 'alamat')?.baru).toBe('Domisili');
    expect(b?.usulan.find((u) => u.field === 'alamat')?.baru).toBe('KTP');
  });

  it('melewati tanggal lahir yang tidak masuk akal, NIK yang bukan 16 angka, dan gender asing', () => {
    const [h] = susunHasil([baris({
      email: 'budi@contoh.test', tanggalLahir: '2025-01-01', tanggalGabung: '2025-02-04', nik: '12345', jenisKelamin: 'Lainnya',
    })], [budi], HARI_INI);
    expect(h?.usulan.map((u) => u.field)).toEqual(['tanggal_gabung']);
    expect(h?.dilewati.map((d) => d.field).sort()).toEqual(['jenis_kelamin', 'nik', 'tanggal_lahir']);
    expect(h?.dilewati.find((d) => d.field === 'nik')?.alasan).toMatch(/16 angka/);
  });

  it('menerima NIK 16 angka dan membuang tanda baca', () => {
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', nik: '1471 0731-0106 0022' })], [budi], HARI_INI);
    expect(h?.usulan.find((u) => u.field === 'nik')?.baru).toBe('1471073101060022');
  });
});

describe('susunHasil: atasan', () => {
  const kepala = karyawan({ user_id: 'u9', nama: 'M. Rizki Contoh', email: 'rizki@contoh.test' });
  const budi = karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test' });

  it('mengganti nama atasan menjadi id lewat daftar karyawan aktif', () => {
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', atasan: 'm rizki contoh' })], [budi, kepala], HARI_INI);
    expect(h?.usulan[0]).toMatchObject({ field: 'atasan_user_id', baru: 'u9', teksBaru: 'M. Rizki Contoh', jenis: 'isi' });
  });

  it('menganggap sama bila atasan otomatis dari divisi sudah orang itu', () => {
    const otomatis = { ...budi, atasan: { user_id: 'u9', nama: 'M. Rizki Contoh', otomatis: true } };
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', atasan: 'M. Rizki Contoh' })], [otomatis, kepala], HARI_INI);
    expect(h?.usulan).toEqual([]);
    expect(h?.sama).toBe(1);
  });

  it('melewati atasan yang tidak ditemukan atau orang itu sendiri', () => {
    const [hilang, sendiri] = susunHasil([
      baris({ email: 'budi@contoh.test', atasan: 'Tidak Ada' }),
      baris({ email: 'budi@contoh.test', atasan: 'Budi Contoh' }),
    ], [budi, kepala], HARI_INI);
    expect(hilang?.dilewati[0]?.alasan).toMatch(/tidak ada di daftar/);
    expect(sendiri?.dilewati[0]?.alasan).toMatch(/orang itu sendiri/);
  });
});

describe('susunPermintaan dan ringkas', () => {
  const budi = karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test', alamat: 'Lama', berubah: 7 });
  const sari = karyawan({ user_id: 'u2', nama: 'Sari Contoh', email: 'sari@contoh.test' });
  const hasil = susunHasil([
    baris({ email: 'budi@contoh.test', tanggalLahir: '1999-05-19', alamat: 'Baru' }),
    baris({ email: 'sari@contoh.test' }),
    baris({ nama: 'Orang Baru', email: 'baru@contoh.test' }),
  ], [budi, sari], HARI_INI);

  it('mengirim hanya field yang dicentang, bersama versi data dan catatan', () => {
    const p = susunPermintaan(hasil, (u) => u.jenis === 'isi');
    expect(p).toHaveLength(1);
    expect(p[0]?.body).toEqual({ berubah: 7, catatan: 'Impor dari Talenta', tanggal_lahir: '1999-05-19' });
    expect(p[0]?.fields).toEqual(['tanggal_lahir']);
  });

  it('melewati orang yang tidak punya centang sama sekali', () => {
    expect(susunPermintaan(hasil, () => false)).toEqual([]);
  });

  it('meringkas jumlah cocok, tidak ditemukan, dan yang berubah', () => {
    expect(ringkas(hasil)).toEqual({ total: 3, cocok: 2, tidakAda: 1, ganda: 0, berubah: 1, sudahSama: 1 });
  });
});

describe('susunHasil: data pribadi tambahan', () => {
  // A server that has the columns sends the keys, null when empty.
  const baru = karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test', tempat_lahir: null, agama: null, status_nikah: null, golongan_darah: null, alamat_ktp: null, bpjs_tk: null, bpjs_kes: null });
  const lama = karyawan({ user_id: 'u1', nama: 'Budi Contoh', email: 'budi@contoh.test' });

  it('mengubah kata Talenta menjadi kode HRIS', () => {
    const [h] = susunHasil([baris({
      email: 'budi@contoh.test', tempatLahir: 'Tanah Putih', agama: 'Catholic', statusNikah: 'Married', golonganDarah: 'AB+', alamatKtp: 'Jl. KTP 1',
      bpjsTk: '1234 5678 901', bpjsKes: '0001234567890',
    })], [baru], HARI_INI);
    const per = Object.fromEntries((h?.usulan ?? []).map((u) => [u.field, u]));
    expect(per.tempat_lahir).toMatchObject({ baru: 'Tanah Putih', jenis: 'isi' });
    expect(per.agama).toMatchObject({ baru: 'KATOLIK', teksBaru: 'Katolik' });
    expect(per.status_nikah).toMatchObject({ baru: 'KAWIN', teksBaru: 'Menikah' });
    expect(per.golongan_darah).toMatchObject({ baru: 'AB', teksBaru: 'AB' });
    expect(per.alamat_ktp).toMatchObject({ baru: 'Jl. KTP 1' });
    expect(per.bpjs_tk).toMatchObject({ baru: '12345678901' });
    expect(per.bpjs_kes).toMatchObject({ baru: '0001234567890' });
  });

  it('memetakan semua agama dan status nikah yang dipakai Talenta', () => {
    const kata = (agama: string, statusNikah: string) => susunHasil([baris({ email: 'budi@contoh.test', agama, statusNikah })], [baru], HARI_INI)[0]?.usulan.map((u) => u.baru);
    expect(kata('Islam', 'Single')).toEqual(['ISLAM', 'BELUM_KAWIN']);
    expect(kata('Christian', 'Divorced')).toEqual(['KRISTEN', 'CERAI_HIDUP']);
    expect(kata('Buddha', 'Widow')).toEqual(['BUDDHA', 'CERAI_MATI']);
    expect(kata('Hindu', 'Married')).toEqual(['HINDU', 'KAWIN']);
  });

  it('melewati agama, golongan darah, dan nomor BPJS yang tidak dikenal', () => {
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', agama: 'Lainnya', golonganDarah: 'X', bpjsKes: '123' })], [baru], HARI_INI);
    expect(h?.usulan).toEqual([]);
    expect(h?.dilewati.map((d) => d.field).sort()).toEqual(['agama', 'bpjs_kes', 'golongan_darah']);
  });

  it('mengisi alamat KTP hanya di kolomnya sendiri dan tidak lagi menjadi alamat', () => {
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', alamat: '', alamatKtp: 'Jl. KTP 1' })], [baru], HARI_INI);
    expect(h?.usulan.map((u) => u.field)).toEqual(['alamat_ktp']);
  });

  it('melewati semua isian baru bila server belum punya kolomnya', () => {
    const [h] = susunHasil([baris({ email: 'budi@contoh.test', tempatLahir: 'Pekanbaru', agama: 'Islam', bpjsTk: '12345678901', alamatKtp: 'Jl. KTP 1' })], [lama], HARI_INI);
    // The ID-card address stands in for Alamat there, so nothing is lost.
    expect(h?.usulan.map((u) => u.field)).toEqual(['alamat']);
  });
});
