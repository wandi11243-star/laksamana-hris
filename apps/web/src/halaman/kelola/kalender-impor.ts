import type { DataLibur, JenisLibur } from '../../lib/data/libur-2027';

export type BarisImpor = DataLibur & {
  id: number;
  status: 'Baru' | 'Ganti' | 'Dilewati';
  alasan?: string;
  namaLama?: string;
  dipilih: boolean;
};

function tanggalNormal(nilai: unknown): string | null {
  if (typeof nilai !== 'string') return null;
  const teks = nilai.trim();
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks) ?? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(teks);
  if (!cocok) return null;
  const [, a, b, c] = cocok;
  const iso = teks.includes('/') ? `${c}-${b}-${a}` : `${a}-${b}-${c}`;
  const [tahun, bulan, hari] = iso.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(tahun, bulan - 1, hari));
  return t.getUTCFullYear() === tahun && t.getUTCMonth() === bulan - 1 && t.getUTCDate() === hari ? iso : null;
}

export function normalisasiJenis(nilai: unknown): JenisLibur {
  // Same tolerance as the API: case, spaces, underscores and hyphens are ignored ("cuti bersama", "Cuti-Bersama").
  const kunci = typeof nilai === 'string' ? nilai.trim().toUpperCase().replace(/[\s_-]+/g, '') : '';
  if (kunci === 'PERUSAHAAN') return 'PERUSAHAAN';
  if (kunci === 'CUTIBERSAMA') return 'CUTI_BERSAMA';
  return 'NASIONAL';
}

function parseCsv(teks: string): string[][] {
  const baris: string[][] = [];
  let kolom = '';
  let sel: string[] = [];
  let kutip = false;
  for (let i = 0; i < teks.length; i += 1) {
    const c = teks[i] ?? '';
    if (c === '"' && kutip && teks[i + 1] === '"') { kolom += '"'; i += 1; }
    else if (c === '"') kutip = !kutip;
    else if (c === ',' && !kutip) { sel.push(kolom); kolom = ''; }
    else if ((c === '\n' || c === '\r') && !kutip) {
      if (c === '\r' && teks[i + 1] === '\n') i += 1;
      sel.push(kolom); kolom = '';
      if (sel.some((v) => v.trim() !== '')) baris.push(sel);
      sel = [];
    } else kolom += c;
  }
  sel.push(kolom);
  if (sel.some((v) => v.trim() !== '')) baris.push(sel);
  return baris;
}

function namaKolom(nama: string): string {
  return nama.trim().toLowerCase().replace(/[ _-]/g, '');
}

/** Preview label for a row's jenis. */
export function labelJenisLibur(jenis: JenisLibur): string {
  return jenis === 'CUTI_BERSAMA' ? 'Cuti bersama' : jenis === 'PERUSAHAAN' ? 'Perusahaan' : 'Nasional';
}

export function parseSumber(teks: string, format: 'csv' | 'json', existing: DataLibur[] = []): BarisImpor[] {
  let mentah: { tanggal?: unknown; nama?: unknown; jenis?: unknown }[];
  try {
    if (format === 'json') {
      const isi: unknown = JSON.parse(teks);
      const rows = Array.isArray(isi) ? isi : typeof isi === 'object' && isi !== null ? (isi as { libur?: unknown }).libur : null;
      if (!Array.isArray(rows)) return [barisGagal(0, 'JSON harus berupa daftar atau objek {libur:[...]}')];
      mentah = rows.map((r) => typeof r === 'object' && r !== null ? r as typeof mentah[number] : {});
    } else {
      const rows = parseCsv(teks);
      if (rows.length === 0) return [];
      const first = rows[0]!.map(namaKolom);
      const punyaHeader = first.includes('tanggal') || first.includes('nama');
      const data = punyaHeader ? rows.slice(1) : rows;
      const ixT = punyaHeader ? Math.max(0, first.indexOf('tanggal')) : 0;
      const ixN = punyaHeader ? Math.max(1, first.indexOf('nama')) : 1;
      const ixJ = punyaHeader ? first.indexOf('jenis') : 2;
      mentah = data.map((r) => ({ tanggal: r[ixT], nama: r[ixN], jenis: ixJ < 0 ? undefined : r[ixJ] }));
    }
  } catch {
    return [barisGagal(0, format === 'json' ? 'JSON tidak valid' : 'CSV tidak valid')];
  }
  const tanggalAda = new Map(existing.map((r) => [r.tanggal, r.nama]));
  const terlihat = new Set<string>();
  return mentah.map((item, id) => {
    const tanggal = tanggalNormal(item.tanggal);
    const nama = typeof item.nama === 'string' ? item.nama.trim() : '';
    let alasan = '';
    if (!tanggal) alasan = 'Tanggal tidak valid';
    else if (!nama) alasan = 'Nama kosong';
    else if (terlihat.has(tanggal)) alasan = 'Tanggal duplikat di input';
    if (tanggal) terlihat.add(tanggal);
    const namaLama = tanggalAda.get(tanggal ?? '');
    return {
      id, tanggal: tanggal ?? String(item.tanggal ?? ''), nama, jenis: normalisasiJenis(item.jenis),
      status: alasan ? 'Dilewati' : namaLama !== undefined ? 'Ganti' : 'Baru',
      ...(alasan ? { alasan } : {}), ...(namaLama !== undefined ? { namaLama } : {}), dipilih: !alasan,
    };
  });
}

function barisGagal(id: number, alasan: string): BarisImpor {
  return { id, tanggal: '', nama: '', jenis: 'NASIONAL', status: 'Dilewati', alasan, dipilih: false };
}

export function buatPratinjau(rows: DataLibur[], existing: DataLibur[] = []): BarisImpor[] {
  const tanggalAda = new Map(existing.map((r) => [r.tanggal, r.nama]));
  const terlihat = new Set<string>();
  return rows.map((row, id) => {
    const tanggal = tanggalNormal(row.tanggal);
    const nama = row.nama.trim();
    const alasan = !tanggal ? 'Tanggal tidak valid' : !nama ? 'Nama kosong' : terlihat.has(tanggal) ? 'Tanggal duplikat di input' : '';
    if (tanggal) terlihat.add(tanggal);
    const namaLama = tanggalAda.get(tanggal ?? '');
    return { ...row, id, tanggal: tanggal ?? row.tanggal, nama, status: alasan ? 'Dilewati' : namaLama !== undefined ? 'Ganti' : 'Baru', ...(alasan ? { alasan } : {}), ...(namaLama !== undefined ? { namaLama } : {}), dipilih: !alasan };
  });
}
