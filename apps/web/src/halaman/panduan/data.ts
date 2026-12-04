import { BAB_1_4 } from './bab-1-4';
import { BAB_5_9 } from './bab-5-9';
import type { BabPanduan, FilterPeran, PeranPanduan, SeksiPanduan } from './tipe';

export const DAFTAR_BAB: BabPanduan[] = [...BAB_1_4, ...BAB_5_9];

export const PILIHAN_PERAN: { kunci: FilterPeran; label: string; ringkas: string }[] = [
  { kunci: 'semua', label: 'Semua peran', ringkas: 'Seluruh modul HRIS' },
  { kunci: 'kru', label: 'Kru', ringkas: 'Absen, jadwal, pengajuan, slip' },
  { kunci: 'dw', label: 'Pekerja Harian (DW)', ringkas: 'Login HP, absen, jadwal, upah' },
  { kunci: 'kepala', label: 'Kepala Divisi', ringkas: 'Persetujuan, roster, DW, rekrutmen' },
  { kunci: 'hr', label: 'HR & Finance', ringkas: 'Kelola, payroll, rekrutmen, aturan' },
];

export const LABEL_PERAN: Record<PeranPanduan, string> = {
  kru: 'Kru',
  dw: 'Pekerja Harian (DW)',
  kepala: 'Kepala Divisi',
  hr: 'HR & Finance',
};

export function cariBab(slug: string | undefined): BabPanduan | undefined {
  if (!slug) return undefined;
  return DAFTAR_BAB.find((b) => b.slug === slug);
}

export function cocokPeran(daftar: PeranPanduan[], filter: FilterPeran): boolean {
  if (filter === 'semua') return true;
  return daftar.includes(filter);
}

export interface HasilCariPanduan {
  bab: BabPanduan;
  seksi: SeksiPanduan;
  cuplikan: string;
}

function gabungTeksSeksi(s: SeksiPanduan): string {
  const bagian: string[] = [s.judul, s.ringkas];
  if (s.rute) bagian.push(...s.rute);
  if (s.paragraf) bagian.push(...s.paragraf);
  if (s.langkah) bagian.push(...s.langkah);
  if (s.alur) {
    bagian.push(s.alur.judul, s.alur.ringkas ?? '');
    for (const l of s.alur.langkah) bagian.push(l.judul, l.keterangan, l.peran ?? '', l.hasil ?? '');
  }
  if (s.tabel) {
    bagian.push(s.tabel.judul ?? '', ...s.tabel.kolom);
    for (const b of s.tabel.baris) bagian.push(...b);
  }
  if (s.catatan) {
    for (const c of s.catatan) bagian.push(c.judul, c.isi);
  }
  if (s.faq) {
    for (const f of s.faq) bagian.push(f.tanya, f.jawab);
  }
  return bagian.join(' ');
}

export function cariPanduan(kueri: string, filter: FilterPeran, daftar: BabPanduan[] = DAFTAR_BAB): HasilCariPanduan[] {
  const kata = kueri.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (kata.length === 0) return [];
  const hasil: HasilCariPanduan[] = [];

  for (const bab of daftar) {
    if (!cocokPeran(bab.peran, filter)) continue;
    for (const seksi of bab.seksi) {
      if (!cocokPeran(seksi.peran, filter)) continue;
      const teks = `${bab.judul} ${gabungTeksSeksi(seksi)}`;
      const kecil = teks.toLowerCase();
      if (!kata.every((k) => kecil.includes(k))) continue;

      let cuplikan = seksi.ringkas;
      if (seksi.faq) {
        const faqCocok = seksi.faq.find((f) =>
          kata.some((k) => `${f.tanya} ${f.jawab}`.toLowerCase().includes(k)),
        );
        if (faqCocok) cuplikan = `${faqCocok.tanya} — ${faqCocok.jawab}`;
      }
      hasil.push({ bab, seksi, cuplikan });
    }
  }
  return hasil;
}
