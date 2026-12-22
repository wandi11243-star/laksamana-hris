import { useState } from 'react';
import { Link } from 'react-router';
import { Tray } from '@phosphor-icons/react';
import type { BufferRekrutmen } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';

type Kandidat = BufferRekrutmen['kelompok'][number]['kandidat'][number];

function tanggal(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(`${iso}T00:00:00`),
  );
}

function BarisKandidat({ k }: { k: Kandidat }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 border-t border-hairline-soft py-3 first:border-t-0">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
          {k.nama}
          {k.kesimpulan === 'LANJUT' && <Badge variant="sukses">Disarankan pewawancara</Badge>}
          {k.kesimpulan === 'PERTIMBANGKAN' && <Badge variant="tunggu">Perlu dipertimbangkan</Badge>}
          <Badge variant="netral">{k.alasan === 'MUNDUR' ? 'Mundur sendiri' : 'Kuota penuh'}</Badge>
        </p>
        <p className="mt-0.5 text-xs text-steel">
          {[k.domisili, k.hp_samar].filter(Boolean).join(' · ')}
        </p>
        {k.tag.length > 0 && (
          <ul className="mt-1.5 flex flex-wrap gap-1">
            {k.tag.map((t) => (
              <li key={t}>
                <Badge variant="netral">{t}</Badge>
              </li>
            ))}
          </ul>
        )}
        {k.hapus_setelah && (
          <p className="mt-1 text-xs text-steel">Datanya disimpan sampai {tanggal(k.hapus_setelah)}.</p>
        )}
      </div>
      <Button asChild variant="outline" size="sm">
        <Link to={`/kelola/rekrutmen/arsip?tampil=semua&kandidat=${k.id}`}>Buka kandidat</Link>
      </Button>
    </li>
  );
}

/** Candidates worth calling again, by position. The list is read from past applications; nothing is stored. */
export function BufferKaryawan() {
  const data = useQueryAman(['kelola-rekrutmen-buffer'], () =>
    klien.get<BufferRekrutmen>('/hris/rekrutmen/buffer'),
  );
  const [posisi, setPosisi] = useState('');

  if (data.isPending)
    return (
      <p role="status" className="text-sm text-steel">
        Memuat buffer karyawan…
      </p>
    );
  if (data.isError || !data.data)
    return (
      <p role="alert" className="text-sm text-coral-dark">
        Buffer karyawan belum bisa dimuat. Muat ulang halaman ini.
      </p>
    );

  const { kelompok, total } = data.data;
  const tampil = posisi ? kelompok.filter((g) => g.posisi === posisi) : kelompok;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-steel">
          <strong className="text-ink">{total}</strong> kandidat siap dipanggil
        </p>
        {kelompok.length > 1 && (
          <NativeSelect
            aria-label="Pilih posisi"
            value={posisi}
            onChange={(e) => setPosisi(e.target.value)}
            className="max-w-56"
          >
            <option value="">Semua posisi</option>
            {kelompok.map((g) => (
              <option key={g.posisi} value={g.posisi}>
                {g.posisi} ({g.jumlah})
              </option>
            ))}
          </NativeSelect>
        )}
      </div>
      <p className="rounded-xl bg-surface p-3 text-sm text-steel">
        Isinya kandidat tanpa lamaran berjalan yang lamaran terakhirnya ditolak karena kuota
        penuh, atau yang mundur sendiri. Yang ditolak karena tidak sesuai tidak masuk.
      </p>
      {tampil.length === 0 ? (
        <section className={cardVariants()}>
          <CardTitle>Belum ada kandidat di buffer</CardTitle>
          <p className="mt-2 text-sm text-steel">
            Kandidat muncul di sini saat lowongan ditutup dan mereka belum sempat diterima.
          </p>
        </section>
      ) : (
        tampil.map((g) => (
          <section
            key={g.posisi}
            aria-labelledby={`buffer-${g.posisi}`}
            className={`${cardVariants()} flex flex-col gap-1`}
          >
            <h2 id={`buffer-${g.posisi}`} className="flex items-center gap-2 text-base font-bold text-ink">
              <Tray aria-hidden size={18} />
              {g.posisi}
              <Badge variant="netral">{g.jumlah} orang</Badge>
            </h2>
            <ul>
              {g.kandidat.map((k) => (
                <BarisKandidat key={k.id} k={k} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
