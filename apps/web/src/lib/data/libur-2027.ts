export type JenisLibur = 'NASIONAL' | 'PERUSAHAAN' | 'CUTI_BERSAMA';

export type DataLibur = {
  tanggal: string;
  nama: string;
  jenis: JenisLibur;
};

// Source: SKB 3 Menteri (15 Sep 2026) as published by Setneg:
// https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027
// Dates cross-checked against Easter 2027 (28 Mar) and Imlek (6 Feb).
export const liburNasional2027: DataLibur[] = [
  { tanggal: '2027-01-01', nama: 'Tahun Baru 2027 Masehi', jenis: 'NASIONAL' },
  { tanggal: '2027-01-05', nama: 'Isra Mikraj Nabi Muhammad SAW', jenis: 'NASIONAL' },
  { tanggal: '2027-02-06', nama: 'Tahun Baru Imlek 2578 Kongzili', jenis: 'NASIONAL' },
  { tanggal: '2027-03-08', nama: 'Hari Suci Nyepi Tahun Baru Saka 1949', jenis: 'NASIONAL' },
  { tanggal: '2027-03-10', nama: 'Idulfitri 1448 H', jenis: 'NASIONAL' },
  { tanggal: '2027-03-11', nama: 'Idulfitri 1448 H (hari kedua)', jenis: 'NASIONAL' },
  { tanggal: '2027-03-26', nama: 'Wafat Yesus Kristus', jenis: 'NASIONAL' },
  { tanggal: '2027-03-28', nama: 'Kebangkitan Yesus Kristus (Paskah)', jenis: 'NASIONAL' },
  { tanggal: '2027-05-01', nama: 'Hari Buruh Internasional', jenis: 'NASIONAL' },
  { tanggal: '2027-05-06', nama: 'Kenaikan Yesus Kristus', jenis: 'NASIONAL' },
  { tanggal: '2027-05-17', nama: 'Iduladha 1448 H', jenis: 'NASIONAL' },
  { tanggal: '2027-05-20', nama: 'Hari Raya Waisak 2571 BE', jenis: 'NASIONAL' },
  { tanggal: '2027-06-01', nama: 'Hari Lahir Pancasila', jenis: 'NASIONAL' },
  { tanggal: '2027-06-06', nama: 'Tahun Baru Islam 1449 H', jenis: 'NASIONAL' },
  { tanggal: '2027-08-15', nama: 'Maulid Nabi Muhammad SAW', jenis: 'NASIONAL' },
  { tanggal: '2027-08-17', nama: 'Proklamasi Kemerdekaan', jenis: 'NASIONAL' },
  { tanggal: '2027-12-25', nama: 'Kelahiran Yesus Kristus (Natal)', jenis: 'NASIONAL' },
  { tanggal: '2027-12-26', nama: 'Isra Mikraj Nabi Muhammad SAW', jenis: 'NASIONAL' },
];

export const cutiBersama2027: DataLibur[] = [
  { tanggal: '2027-02-05', nama: 'Cuti bersama Tahun Baru Imlek', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-03-09', nama: 'Cuti bersama Idulfitri', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-03-12', nama: 'Cuti bersama Idulfitri', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-03-15', nama: 'Cuti bersama Idulfitri', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-03-25', nama: 'Cuti bersama Wafat Yesus Kristus', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-05-18', nama: 'Cuti bersama Iduladha', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-05-19', nama: 'Cuti bersama Waisak', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-12-24', nama: 'Cuti bersama Natal', jenis: 'CUTI_BERSAMA' },
];
