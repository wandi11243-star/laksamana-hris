import { WarningCircle } from '@phosphor-icons/react';
import type { Lowongan } from '@laksamana/api';

type Isian = Partial<Pick<Lowongan, 'kriteria' | 'tentang_peran' | 'tanggung_jawab' | 'kualifikasi_publik' | 'waktu_kerja'>>;

const kosong = (v?: string | null) => !v?.trim();

/** What a vacancy still misses, by what goes wrong without it. */
export function belumDiisi(l: Isian): { nilai: string[]; website: string[] } {
  return {
    // The public qualifications stand in for the criteria when those are empty.
    nilai: kosong(l.kriteria) && kosong(l.kualifikasi_publik) ? ['Kemampuan yang dicari'] : [],
    website: [
      ...(kosong(l.tentang_peran) ? ['Tentang peran'] : []),
      ...(kosong(l.tanggung_jawab) ? ['Yang akan dikerjakan'] : []),
      ...(kosong(l.kualifikasi_publik) ? ['Kualifikasi'] : []),
      ...(l.waktu_kerja?.length ? [] : ['Waktu kerja']),
    ],
  };
}

/** Nothing for a closed vacancy or a CV folder: neither needs filling in. */
export function daftarBelumDiisi(l: Lowongan): string[] {
  if (l.status === 'TUTUP' || l.kumpulan) return [];
  const { nilai, website } = belumDiisi(l);
  return [...nilai, ...website];
}

/** On top of the form; shrinks while HR types. */
export function CatatanBelumDiisi({ isian }: { isian: Isian }) {
  const { nilai, website } = belumDiisi(isian);
  if (nilai.length + website.length === 0) return null;
  return (
    <div className="flex gap-2 rounded-xl bg-surface-yellow p-3 text-sm text-ink">
      <WarningCircle aria-hidden size={18} weight="fill" className="mt-0.5 shrink-0 text-yellow-dark" />
      <div>
        <p className="font-semibold">Belum diisi</p>
        {nilai.length > 0 && <p>{nilai.join(', ')}. Tanpa ini bot tidak bisa menilai CV.</p>}
        {website.length > 0 && <p>{website.join(', ')}. Bagian ini kosong di website karir.</p>}
      </div>
    </div>
  );
}
