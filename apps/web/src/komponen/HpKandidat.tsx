import { klien } from '../lib/api';
import { NilaiTersamar } from './NilaiTersamar';

/** Masked candidate phone; the full number comes from the HR-only candidate detail. */
export function HpKandidat({ id, nama, samar }: { id: string; nama: string; samar: string }) {
  if (!samar) return null;
  return (
    <NilaiTersamar
      label={`nomor HP ${nama}`}
      samar={samar}
      buka={async () => (await klien.get<{ hp: string }>(`/hris/kandidat/${id}`)).hp}
    />
  );
}
