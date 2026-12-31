import { useState } from 'react';
import { CaretDown } from '@phosphor-icons/react';
import { Link, useSearchParams } from 'react-router';
import type { BarisAnalisaCv, MetaAnalisaCv } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { cardVariants } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { ArsipkanGugur } from './ArsipkanGugur';
import { ArsipKandidat } from './ArsipKandidat';
import { BarisHasil } from './HasilAnalisaCv';
import { MasukkanCalon } from './MasukkanCalon';
import { CatatanPelamar, KotakNilai, LencanaBelumDianalisa, LencanaSaring, RincianSaring } from './SaringCepat';
import { TambahCalon } from './TambahCalon';
import { labelSumberLamaran, TANPA_LOWONGAN } from './rekrutmen-status';

const URUT = [
  { nilai: 'NILAI', label: 'Nilai tertinggi' },
  { nilai: 'TERBARU', label: 'Terbaru' },
  { nilai: 'SKOR_BOT', label: 'Skor bot tertinggi' },
] as const;

type Tampil = 'CALON' | 'SUDAH' | 'GUGUR' | 'ARSIP';

/** Applicants and the AI reading the recruitment agent sent for each CV. */
export function HalamanAnalisaCv() {
  const [params, setParams] = useSearchParams();
  const pilihanTampil = params.get('tampil')?.toUpperCase();
  const tampil = pilihanTampil === 'SUDAH' || pilihanTampil === 'GUGUR' || pilihanTampil === 'ARSIP'
    ? pilihanTampil
    : (pilihanTampil === 'SEMUA' || params.has('kandidat') ? 'ARSIP' : 'CALON');
  const daftarCalon = tampil === 'CALON';
  const saring = tampil === 'SUDAH' || daftarCalon ? (params.get('lowongan') ?? '') : '';
  const urut = daftarCalon ? (URUT.find((u) => u.nilai === params.get('urut')?.toUpperCase())?.nilai ?? 'NILAI') : '';
  const halaman = Math.max(1, Number(params.get('halaman')) || 1);

  const sumber = tampil === 'ARSIP' ? 'CALON' : tampil;
  const daftar = useQueryAman(['analisa-cv', sumber, saring, urut, String(halaman)], () =>
    klien.halaman<BarisAnalisaCv[], MetaAnalisaCv>(
      `/hris/rekrutmen/analisa-cv?sumber=${sumber}&halaman=${halaman}${saring ? `&lowongan=${encodeURIComponent(saring)}` : ''}${urut ? `&urut=${urut}` : ''}`,
    ), { enabled: tampil !== 'ARSIP' },
  );
  const baris = daftar.data?.data ?? [];
  const meta = daftar.data?.meta;

  const [pindah, setPindah] = useState('');
  // Ticks belong to the rows on screen: another page, filter or order starts empty.
  const [centang, setCentang] = useState<string[]>([]);
  const dicentang = baris.filter((b) => centang.includes(b.lamaran_id));
  const bisa = (meta?.lowongan ?? []).filter((l) => l.kriteria > 0);
  const tanpaKriteria = (meta?.lowongan ?? []).filter((l) => l.kriteria === 0).map((l) => l.posisi);

  const ganti = (ubah: Record<string, string>, tujuan: Tampil = tampil) => {
    setPindah('');
    setCentang([]);
    const isi = Object.fromEntries(Object.entries(ubah).filter(([, nilai]) => nilai));
    setParams({ ...(tujuan === 'CALON' ? {} : { tampil: tujuan.toLowerCase() }), ...isi });
  };
  const tetap = { ...(saring ? { lowongan: saring } : {}), ...(urut && urut !== 'NILAI' ? { urut: urut.toLowerCase() } : {}) };
  const ulang = daftar.isError && !daftar.data;
  const jumlahHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.per_halaman)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid w-full gap-1 text-sm font-medium sm:max-w-xs">
          Tampilkan
          <NativeSelect value={tampil} onChange={(e) => ganti({}, e.target.value as Tampil)}>
            <option value="CALON">Daftar calon</option>
            <option value="SUDAH">Hasil analisa</option>
            <option value="GUGUR">Tidak memenuhi syarat{meta?.gugur ? ` (${meta.gugur})` : ''}</option>
            <option value="ARSIP">Arsip</option>
          </NativeSelect>
        </label>
        <TambahCalon />
      </div>

      {tampil === 'ARSIP' ? <ArsipKandidat hanyaArsip /> : (
      <>
      <section aria-label={daftarCalon ? 'Daftar CV' : 'Hasil analisa'} className={`${cardVariants()} min-w-0 p-4 lg:p-5`}>
        {daftarCalon && tanpaKriteria.length > 0 && (
          <p className="mb-4 rounded-lg bg-surface-yellow p-3 text-sm text-ink">
            Belum punya kriteria, jadi dilewati saat analisa: {tanpaKriteria.join(', ')}.{' '}
            <Link className="font-medium text-gold-deep underline" to="/kelola/rekrutmen/lowongan">
              Isi kriteria lowongan
            </Link>
          </p>
        )}
        {daftarCalon && (
          <div className="mb-4 grid gap-3 border-b border-hairline pb-4 sm:grid-cols-2 lg:max-w-2xl">
            <label className="grid min-w-0 gap-1 text-sm font-medium">
              Lowongan
              <NativeSelect value={saring} onChange={(e) => ganti({ ...tetap, lowongan: e.target.value })}>
                <option value="">Semua lowongan</option>
                {(meta?.lowongan ?? []).map((l) => <option key={l.id} value={l.id}>{l.posisi}</option>)}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">
              Urutkan
              <NativeSelect value={urut} onChange={(e) => ganti({ ...tetap, urut: e.target.value.toLowerCase() })}>
                {URUT.map((u) => <option key={u.nilai} value={u.nilai}>{u.label}</option>)}
              </NativeSelect>
            </label>
            {saring && <p className="text-xs text-steel sm:col-span-2">CV yang belum punya lowongan ikut tampil dan dinilai untuk lowongan ini.</p>}
          </div>
        )}
        {tampil === 'SUDAH' && (
          <div className="mb-4 border-b border-hairline pb-4">
              <label className="grid min-w-0 gap-1 text-sm font-medium sm:max-w-xs">
                Lowongan
                <NativeSelect value={saring} onChange={(e) => ganti(e.target.value ? { lowongan: e.target.value } : {})}>
                  <option value="">Semua lowongan</option>
                  {bisa.map((l) => <option key={l.id} value={l.id}>{l.posisi}</option>)}
                </NativeSelect>
              </label>
          </div>
        )}

        <div className="flex flex-col gap-3">
          {daftar.isPending && (
            <p role="status" className="text-sm text-steel">
              Memuat CV…
            </p>
          )}
          {ulang && (
            <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
              Daftar CV belum bisa dimuat.
              <Button variant="outline" size="sm" onClick={() => void daftar.refetch()}>
                Coba lagi
              </Button>
            </div>
          )}
          {tampil === 'GUGUR' && daftar.data && <ArsipkanGugur baris={baris} />}

          {tampil !== 'GUGUR' && daftar.data && baris.length === 0 && (
            <p className="text-sm text-steel">
              {daftarCalon ? 'Belum ada calon yang menunggu seleksi.' : 'Belum ada hasil analisa.'}
            </p>
          )}

          {daftarCalon && daftar.data && (
            <MasukkanCalon
              key={`${saring}-${urut}-${halaman}`}
              ada={baris.length > 0}
              dipilih={dicentang}
              lowongan={meta?.lowongan ?? []}
              awal={saring}
              semua={dicentang.length === baris.length}
              pilihSemua={(ya) => setCentang(ya ? baris.map((b) => b.lamaran_id) : [])}
              selesai={() => setCentang([])}
            />
          )}
          {daftarCalon && baris.length > 0 && (
            <ul className="divide-y divide-hairline-soft">
              {baris.map((b) => (
                <li key={b.lamaran_id} className="flex flex-col gap-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <Checkbox
                      className="min-w-0 flex-1"
                      aria-label={`Pilih ${b.nama}`}
                      isSelected={centang.includes(b.lamaran_id)}
                      onChange={(ya) => setCentang((lama) => (ya ? [...lama, b.lamaran_id] : lama.filter((x) => x !== b.lamaran_id)))}
                    >
                      {b.saring && <KotakNilai saring={b.saring} />}
                      <span className="min-w-0">
                        <span className="block text-base font-semibold break-words">{b.nama}</span>
                        <span className="block text-xs text-steel">
                          {b.posisi ? `Melamar ${b.posisi}` : TANPA_LOWONGAN} · {labelSumberLamaran(b.sumber)}
                          {!b.analisa && !b.cv_terbaca && ` · ${b.ada_cv === false ? 'Belum ada CV' : 'Teks CV belum bisa dibaca'}`}
                        </span>
                      </span>
                    </Checkbox>
                    <span className="flex items-center justify-between gap-2 max-sm:w-full">
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        <LencanaSaring saring={b.saring} />
                        {!b.analisa && <LencanaBelumDianalisa />}
                      </span>
                      <Button asChild variant="outline" size="sm">
                        <Link aria-label={`Buka lamaran ${b.nama}`} to={`/kelola/rekrutmen/lamaran/${b.lamaran_id}?dari=calon`}>
                          Buka
                        </Link>
                      </Button>
                    </span>
                  </div>
                  <div className="flex max-w-3xl flex-col gap-2 empty:hidden sm:pl-8">
                    <CatatanPelamar saring={b.saring} tanda={b.tanda} />
                    {b.saring && (
                      <details className="group/nilai text-sm">
                        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 font-semibold text-gold-deep [&::-webkit-details-marker]:hidden" aria-label={`Alasan nilai ${b.nama}`}>
                          Alasan nilai{b.saring.lowongan_id !== saring && ` untuk ${b.saring.posisi}`}
                          <CaretDown aria-hidden size={16} className="group-open/nilai:rotate-180" />
                        </summary>
                        <RincianSaring saring={b.saring} />
                      </details>
                    )}
                    {b.analisa && <BarisHasil hasil={b} ringkas sesudahPindah={setPindah} />}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {tampil === 'SUDAH' && baris.length > 0 && (
            <ul className="divide-y divide-hairline-soft">
              {baris.map((b) => <BarisHasil key={b.lamaran_id} hasil={b} utama={saring || undefined} />)}
            </ul>
          )}

          {jumlahHalaman > 1 && (
            <div className="flex items-center justify-between gap-2 text-sm text-steel">
              <Button variant="outline" size="sm" disabled={halaman <= 1} onClick={() => ganti({ ...tetap, halaman: String(halaman - 1) })}>
                Sebelumnya
              </Button>
              Halaman {halaman} dari {jumlahHalaman}
              <Button variant="outline" size="sm" disabled={halaman >= jumlahHalaman} onClick={() => ganti({ ...tetap, halaman: String(halaman + 1) })}>
                Berikutnya
              </Button>
            </div>
          )}
        </div>

      </section>
      </>
      )}

      {pindah && (
        <p role="status" className="text-sm text-moss-dark">
          {pindah}
        </p>
      )}

    </div>
  );
}
