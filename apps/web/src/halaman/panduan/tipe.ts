export type PeranPanduan = 'kru' | 'dw' | 'kepala' | 'hr';

export type FilterPeran = 'semua' | PeranPanduan;

export type TintaPanduan = 'kuning' | 'teal' | 'coral' | 'rose' | 'sky' | 'lilac';

export interface LangkahAlur {
  judul: string;
  peran?: string;
  keterangan: string;
  hasil?: string;
  tinta?: 'kuning' | 'teal' | 'coral' | 'info' | 'netral';
}

export interface AlurPanduan {
  judul: string;
  ringkas?: string;
  langkah: LangkahAlur[];
}

export interface GambarPanduan {
  src: string;
  alt: string;
  judul: string;
  keterangan: string;
  perangkat: 'hp' | 'desktop';
  rute?: string;
  sorotan?: string[];
}

export interface CatatanPanduan {
  jenis: 'tips' | 'penting' | 'peringatan';
  judul: string;
  isi: string;
}

export interface TabelRingkas {
  judul?: string;
  kolom: string[];
  baris: string[][];
}

export interface FaqItem {
  tanya: string;
  jawab: string;
  peran?: PeranPanduan[];
}

export interface SeksiPanduan {
  id: string;
  judul: string;
  ringkas: string;
  peran: PeranPanduan[];
  rute?: string[];
  paragraf?: string[];
  langkah?: string[];
  alur?: AlurPanduan;
  gambar?: GambarPanduan[];
  tabel?: TabelRingkas;
  catatan?: CatatanPanduan[];
  faq?: FaqItem[];
}

export interface BabPanduan {
  slug: string;
  nomor: number;
  judul: string;
  judulPendek: string;
  ringkas: string;
  tinta: TintaPanduan;
  ikon:
    | 'rocket'
    | 'clock'
    | 'calendar'
    | 'check'
    | 'users'
    | 'briefcase'
    | 'money'
    | 'chart'
    | 'gear';
  peran: PeranPanduan[];
  seksi: SeksiPanduan[];
}
