import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { BarisAnalisaCv, KelompokCalon, MetaAnalisaCv } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import { cn } from '@/lib/utils';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { ArsipkanGugur } from './ArsipkanGugur';
import { ArsipKandidat } from './ArsipKandidat';
import { BarisCalon, KOLOM_CALON } from './BarisCalon';
import { MasukkanCalon } from './MasukkanCalon';
import { TambahCalon } from './TambahCalon';

const URUT = [
  { nilai: 'NILAI', label: 'Nilai tertinggi' },
  { nilai: 'TERBARU', label: 'Terbaru' },
  { nilai: 'SKOR_BOT', label: 'Skor bot tertinggi' },
] as const;

const TAB: Array<{ id: KelompokCalon | ''; label: string; arti: string; kosong: string }> = [
  { id: '', label: 'Semua', arti: 'Semua calon yang menunggu seleksi.', kosong: 'Belum ada calon yang menunggu seleksi.' },
  { id: 'COCOK', label: 'Cocok', arti: 'Sesuai dengan lowongan yang sedang dicari.', kosong: 'Belum ada calon yang cocok.' },
  { id: 'POTENSIAL', label: 'Potensial', arti: 'Pengalamannya relevan, tapi belum ada lowongan yang pas.', kosong: 'Belum ada calon potensial.' },
  { id: 'BELUM_PASTI', label: 'Belum pasti', arti: 'Datanya kurang atau nilainya di tengah. Lihat dulu sebelum memutuskan.', kosong: 'Tidak ada calon yang perlu dilihat dulu.' },
  { id: 'BELUM_COCOK', label: 'Belum cocok', arti: 'Belum sesuai. Centang lalu pindahkan ke arsip kalau setuju.', kosong: 'Tidak ada calon yang belum cocok.' },
];

type Tampil = 'CALON' | 'GUGUR' | 'ARSIP';

/** Applicants and the AI reading the recruitment agent sent for each CV. */
export function HalamanAnalisaCv() {
  const [params, setParams] = useSearchParams();
  const pilihanTampil = params.get('tampil')?.toUpperCase();
  const tampil = pilihanTampil === 'GUGUR' || pilihanTampil === 'ARSIP'
    ? pilihanTampil
    : (pilihanTampil === 'SEMUA' || params.has('kandidat') ? 'ARSIP' : 'CALON');
  const daftarCalon = tampil === 'CALON';
  const saring = daftarCalon ? (params.get('lowongan') ?? '') : '';
  const urut = daftarCalon ? (URUT.find((u) => u.nilai === params.get('urut')?.toUpperCase())?.nilai ?? 'NILAI') : '';
  const tab = (daftarCalon && TAB.find((t) => t.id === params.get('kelompok')?.toUpperCase())) || TAB[0]!;
  const halaman = Math.max(1, Number(params.get('halaman')) || 1);

  const sumber = tampil === 'ARSIP' ? 'CALON' : tampil;
  const daftar = useQueryAman(['analisa-cv', sumber, saring, urut, tab.id, String(halaman)], () =>
    klien.halaman<BarisAnalisaCv[], MetaAnalisaCv>(
      `/hris/rekrutmen/analisa-cv?sumber=${sumber}&halaman=${halaman}${saring ? `&lowongan=${encodeURIComponent(saring)}` : ''}${urut ? `&urut=${urut}` : ''}${tab.id ? `&kelompok=${tab.id}` : ''}`,
    ), { tahanData: tampil !== 'GUGUR' },
  );
  // Changing tab keeps the last list on screen until the new one is here, but never the list of another view.
  const lama = daftar.isPlaceholderData === true;
  const data = lama && !daftar.data?.meta?.kelompok ? undefined : daftar.data;
  const baris = data?.data ?? [];
  const meta = data?.meta;

  const [pindah, setPindah] = useState('');
  // Ticks belong to the rows on screen: another page, filter or order starts empty.
  const [centang, setCentang] = useState<string[]>([]);
  const dicentang = baris.filter((b) => centang.includes(b.lamaran_id));
  const lowongan = (meta?.lowongan ?? []).filter((l) => !l.kumpulan);
  const kumpulan = (meta?.lowongan ?? []).filter((l) => l.kumpulan);
  const lihatKumpulan = kumpulan.some((l) => l.id === saring);
  const tanpaKriteria = lowongan.filter((l) => l.kriteria === 0).map((l) => l.posisi);

  const ganti = (ubah: Record<string, string>, tujuan: Tampil = tampil) => {
    setPindah('');
    setCentang([]);
    const isi = Object.fromEntries(Object.entries(ubah).filter(([, nilai]) => nilai));
    setParams({ ...(tujuan === 'CALON' ? {} : { tampil: tujuan.toLowerCase() }), ...isi });
  };
  const tetap = { ...(tab.id ? { kelompok: tab.id.toLowerCase() } : {}), ...(saring ? { lowongan: saring } : {}), ...(urut && urut !== 'NILAI' ? { urut: urut.toLowerCase() } : {}) };
  const ulang = daftar.isError && !data;
  const jumlahHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.per_halaman)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {tampil === 'GUGUR' ? (
          <Button variant="outline" onClick={() => ganti({ kelompok: 'belum_cocok' }, 'CALON')}>Kembali ke Belum cocok</Button>
        ) : (
          <div role="group" aria-label="Kelompok calon" className={kelasRel}>
            {TAB.map((t) => {
              const aktif = daftarCalon && t === tab;
              return (
                <button key={t.id} type="button" aria-pressed={aktif} className={kelasSegmen(aktif)}
                  onClick={() => ganti({ ...tetap, kelompok: t.id.toLowerCase() }, 'CALON')}>
                  {t.label}
                  {meta?.kelompok && (
                    <span className="tabular-nums">{t.id ? meta.kelompok[t.id] : Object.values(meta.kelompok).reduce((a, b) => a + b, 0)}</span>
                  )}
                </button>
              );
            })}
            <button type="button" aria-pressed={tampil === 'ARSIP'} className={kelasSegmen(tampil === 'ARSIP')} onClick={() => ganti({}, 'ARSIP')}>
              Arsip
            </button>
          </div>
        )}
        <TambahCalon />
      </div>

      {daftarCalon && tanpaKriteria.length > 0 && (
        <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">
          Belum punya kriteria, jadi dilewati saat analisa: {tanpaKriteria.join(', ')}.{' '}
          <Link className="font-medium text-gold-deep underline" to="/kelola/rekrutmen/kebutuhan">
            Isi kriteria lowongan
          </Link>
        </p>
      )}

      {daftarCalon && (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 text-sm text-steel">
            <p>{tab.arti}</p>
            {saring && meta && (
              <p>{lihatKumpulan ? 'Isi Kumpulan CV dinilai untuk semua lowongan yang dicari.' : 'CV dari Kumpulan CV dan yang belum punya lowongan ikut dinilai untuk lowongan ini.'}</p>
            )}
            {tab.id === 'BELUM_COCOK' && (meta?.gugur ?? 0) > 0 && (
              <button type="button" className="min-h-11 cursor-pointer text-left font-semibold text-gold-deep underline" onClick={() => ganti({}, 'GUGUR')}>
                Lihat {meta?.gugur} pelamar yang gagal syarat wajib menurut bot, termasuk yang sudah di Pipeline
              </button>
            )}
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-3 lg:w-104">
            <label className="grid min-w-0 gap-1 text-sm font-medium">
              Lowongan
              <NativeSelect value={saring} onChange={(e) => ganti({ ...tetap, lowongan: e.target.value })}>
                <option value="">Semua lowongan</option>
                {lowongan.map((l) => <option key={l.id} value={l.id}>{l.posisi}</option>)}
                {kumpulan.length > 0 && (
                  <optgroup label="Kumpulan CV">
                    {kumpulan.map((l) => <option key={l.id} value={l.id}>{l.posisi}</option>)}
                  </optgroup>
                )}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">
              Urutkan
              <NativeSelect value={urut} onChange={(e) => ganti({ ...tetap, urut: e.target.value.toLowerCase() })}>
                {URUT.map((u) => <option key={u.nilai} value={u.nilai}>{u.label}</option>)}
              </NativeSelect>
            </label>
          </div>
        </div>
      )}

      {tampil === 'ARSIP' ? <ArsipKandidat hanyaArsip /> : (
        <section aria-label={daftarCalon ? 'Daftar CV' : 'Gagal syarat wajib'} className={cn(cardVariants(), 'min-w-0 overflow-hidden p-0')}>
          {(daftar.isPending || (lama && !data)) && (
            <p role="status" className="p-4 text-sm text-steel">
              Memuat CV…
            </p>
          )}
          {ulang && (
            <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm">
              Daftar CV belum bisa dimuat.
              <Button variant="outline" size="sm" onClick={() => void daftar.refetch()}>
                Coba lagi
              </Button>
            </div>
          )}
          {tampil === 'GUGUR' && data && <div className="p-4 lg:p-5"><ArsipkanGugur baris={baris} /></div>}

          {daftarCalon && data && (
            <MasukkanCalon
              key={`${tab.id}-${saring}-${urut}-${halaman}`}
              keArsip={tab.id === 'BELUM_COCOK'}
              ada={baris.length > 0}
              dipilih={dicentang}
              lowongan={lowongan}
              awal={lihatKumpulan ? '' : saring}
              semua={baris.length > 0 && dicentang.length === baris.length}
              pilihSemua={(ya) => setCentang(ya ? baris.map((b) => b.lamaran_id) : [])}
              selesai={() => setCentang([])}
            />
          )}
          {daftarCalon && data && baris.length === 0 && <p className="px-4 py-10 text-center text-sm text-steel">{tab.kosong}</p>}
          {daftarCalon && baris.length > 0 && (
            <div aria-busy={lama} className={cn(lama && 'pointer-events-none opacity-60')}>
              <div aria-hidden className={cn(KOLOM_CALON, 'border-b border-hairline bg-surface py-3 text-xs font-semibold tracking-wide text-steel uppercase max-lg:hidden')}>
                <span />
                <span>Calon</span>
                <span>Nilai</span>
                <span>Kelompok</span>
                <span>Catatan</span>
                <span>Analisa bot</span>
                <span />
              </div>
              <ul className="divide-y divide-hairline-soft">
                {baris.map((b) => (
                  <BarisCalon
                    key={b.lamaran_id}
                    calon={b}
                    saring={saring}
                    dicentang={centang.includes(b.lamaran_id)}
                    centang={(ya) => setCentang((sebelum) => (ya ? [...sebelum, b.lamaran_id] : sebelum.filter((x) => x !== b.lamaran_id)))}
                    sesudahPindah={setPindah}
                  />
                ))}
              </ul>
            </div>
          )}

          {jumlahHalaman > 1 && (
            <div className="flex items-center justify-between gap-2 border-t border-hairline-soft p-4 text-sm text-steel">
              <Button variant="outline" size="sm" disabled={halaman <= 1} onClick={() => ganti({ ...tetap, halaman: String(halaman - 1) })}>
                Sebelumnya
              </Button>
              Halaman {halaman} dari {jumlahHalaman}
              <Button variant="outline" size="sm" disabled={halaman >= jumlahHalaman} onClick={() => ganti({ ...tetap, halaman: String(halaman + 1) })}>
                Berikutnya
              </Button>
            </div>
          )}
        </section>
      )}

      {pindah && (
        <p role="status" className="text-sm text-moss-dark">
          {pindah}
        </p>
      )}
    </div>
  );
}
