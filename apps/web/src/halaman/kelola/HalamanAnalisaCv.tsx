import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CircleNotch, Sparkle } from '@phosphor-icons/react';
import type { BarisAnalisaCv, MetaAnalisaCv } from '@laksamana/api';
import { LembarBawah } from '@/komponen/LembarBawah';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien, klienAi, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { ArsipkanGugur } from './ArsipkanGugur';
import { ArsipKandidat } from './ArsipKandidat';
import { BarisHasil } from './HasilAnalisaCv';
import { TambahCalon } from './TambahCalon';
import { labelStatusRekrutmen, labelSumberLamaran, TANPA_LOWONGAN } from './rekrutmen-status';

/** These concern one CV, so the rest of the batch goes on. */
const SALAH_SATU_CV = ['cv_tanpa_teks', 'sedang_dianalisa', 'not_found'];
/** No later CV can succeed after these. */
const SALAH_SEMUA = ['ai_batas_bulan', 'ai_belum_dikonfigurasi', 'lowongan_tutup', 'kriteria_kosong', 'validation_failed', 'forbidden'];
/** A provider that fails twice in a row is down; each wait can take minutes. */
const MAKS_GAGAL_BERUNTUN = 2;

type Tampil = 'CALON' | 'SUDAH' | 'GUGUR' | 'ARSIP';

function pesan(e: unknown): string {
  return e instanceof ApiError ? pesanError(e.code, e.message) : 'CV belum bisa dianalisa. Coba lagi.';
}

const setuju = { kandidat_setuju: true };

/** HR picks CVs and open vacancies; the AI compares them one CV at a time, only on the button. */
export function HalamanAnalisaCv() {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const pilihanTampil = params.get('tampil')?.toUpperCase();
  const tampil = pilihanTampil === 'SUDAH' || pilihanTampil === 'GUGUR' || pilihanTampil === 'ARSIP'
    ? pilihanTampil
    : (pilihanTampil === 'SEMUA' || params.has('kandidat') ? 'ARSIP' : 'CALON');
  const membandingkan = tampil === 'CALON';
  const saring = tampil === 'SUDAH' ? (params.get('lowongan') ?? '') : '';
  const halaman = Math.max(1, Number(params.get('halaman')) || 1);

  const sumber = tampil === 'ARSIP' ? 'CALON' : tampil;
  const daftar = useQueryAman(['analisa-cv', sumber, saring, String(halaman)], () =>
    klien.halaman<BarisAnalisaCv[], MetaAnalisaCv>(
      `/hris/rekrutmen/analisa-cv?sumber=${sumber}&halaman=${halaman}${saring ? `&lowongan=${encodeURIComponent(saring)}` : ''}`,
    ), { enabled: tampil !== 'ARSIP' },
  );
  const baris = daftar.data?.data ?? [];
  const meta = daftar.data?.meta;

  // Until HR changes them, every open vacancy that has criteria is compared, up to the limit.
  const [pilihanLowongan, setPilihanLowongan] = useState<string[] | null>(null);
  const [drafLowongan, setDrafLowongan] = useState<string[] | null>(null);
  const [pilih, setPilih] = useState<string[]>([]);
  const [izin, setIzin] = useState(false);
  const [maju, setMaju] = useState<{ ke: number; dari: number; nama: string; id: string } | null>(null);
  const [pindah, setPindah] = useState('');
  const [jumlahSelesai, setJumlahSelesai] = useState(0);
  const [gagal, setGagal] = useState<{ kunci: string; nama: string; salah: string }[]>([]);
  const [berhenti, setBerhenti] = useState('');
  const lanjut = useRef(false);

  // Leaving the page stops after the CV being read; no paid call runs unseen.
  useEffect(() => () => void (lanjut.current = false), []);
  const jalan = maju !== null;
  useEffect(() => {
    if (!jalan) return;
    const tahan = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', tahan);
    return () => window.removeEventListener('beforeunload', tahan);
  }, [jalan]);

  const maks = meta?.maks_lowongan ?? 0;
  const bisa = (meta?.lowongan ?? []).filter((l) => l.kriteria > 0);
  const lowonganIds = (pilihanLowongan ?? bisa.slice(0, maks).map((l) => l.id)).filter((id) => bisa.some((l) => l.id === id));

  const ganti = (ubah: Record<string, string>, tujuan: Tampil = tampil) => {
    setPilih([]);
    setIzin(false);
    setParams({ ...(tujuan === 'CALON' ? {} : { tampil: tujuan.toLowerCase() }), ...ubah });
  };
  const centang = (kunci: string, ya: boolean) => {
    setIzin(false);
    setPilih((lama) => (ya ? [...new Set([...lama, kunci])] : lama.filter((k) => k !== kunci)));
  };

  const terbaca = baris.filter((b) => b.cv_terbaca);
  const terpilih = terbaca.filter((b) => pilih.includes(b.lamaran_id));
  const website = terpilih.filter((b) => b.sumber === 'WEBSITE').length;

  const mulai = async () => {
    const tugas = terpilih;
    lanjut.current = true;
    setGagal([]);
    setPindah('');
    setBerhenti('');
    setJumlahSelesai(0);
    setIzin(false);
    let beruntun = 0;
    let selesai = 0;
    let sukses = 0;
    for (const t of tugas) {
      if (!lanjut.current) break;
      setMaju({ ke: selesai + 1, dari: tugas.length, nama: t.nama, id: t.lamaran_id });
      try {
        await klienAi.post<BarisAnalisaCv>(`/hris/lamaran/${t.lamaran_id}/analisa`, {
          lowongan_ids: lowonganIds,
          ...setuju,
        });
        sukses++;
        centang(t.lamaran_id, false);
        beruntun = 0;
      } catch (e) {
        const kode = e instanceof ApiError ? e.code : '';
        if (SALAH_SEMUA.includes(kode)) {
          setBerhenti(pesan(e));
          break;
        }
        setGagal((lama) => [...lama, { kunci: t.lamaran_id, nama: t.nama, salah: pesan(e) }]);
        beruntun = SALAH_SATU_CV.includes(kode) ? 0 : beruntun + 1;
        if (beruntun >= MAKS_GAGAL_BERUNTUN) {
          setBerhenti('AI gagal dua kali berturut-turut, jadi sisanya tidak dilanjutkan. Coba lagi nanti.');
          break;
        }
      }
      selesai++;
    }
    try {
      await Promise.all(['analisa-cv', 'kelola-lamaran', 'lamaran'].map((k) => cache.invalidateQueries({ queryKey: [k] })));
      setJumlahSelesai(sukses);
    } finally {
      lanjut.current = false;
      setMaju(null);
    }
  };

  const posisiTunggal = lowonganIds.length === 1 ? bisa.find((l) => l.id === lowonganIds[0])?.posisi : undefined;
  const isiPilihan = drafLowongan ?? lowonganIds;
  const ulang = daftar.isError && !daftar.data;
  const jumlahHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.per_halaman)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid w-full gap-1 text-sm font-medium sm:max-w-xs">
          Tampilkan
          <NativeSelect value={tampil} disabled={jalan} onChange={(e) => ganti({}, e.target.value as Tampil)}>
            <option value="CALON">Daftar calon</option>
            <option value="SUDAH">Hasil analisa</option>
            <option value="GUGUR">Tidak memenuhi syarat{meta?.gugur ? ` (${meta.gugur})` : ''}</option>
            <option value="ARSIP">Arsip</option>
          </NativeSelect>
        </label>
        <TambahCalon disabled={jalan} />
      </div>

      {tampil === 'ARSIP' ? <ArsipKandidat hanyaArsip /> : (
      <>
      {membandingkan && meta && !meta.ai.aktif && (
        <p role="status" className="rounded-xl bg-surface-yellow p-3 text-sm text-ink">
          AI belum diaktifkan di server, jadi tombol analisa belum bisa dipakai. Hubungi admin untuk memasang kuncinya.
        </p>
      )}

      <section aria-label={membandingkan ? 'Daftar CV' : 'Hasil analisa'} className={`${cardVariants()} min-w-0 p-4 lg:p-5`}>
        {membandingkan && meta && (
          <div className="mb-4 border-b border-hairline pb-4">
              <div className="flex min-w-0 items-center justify-between gap-2 rounded-field bg-surface px-3 py-1">
                <div className="min-w-0 py-1">
                  <p className="text-sm font-medium text-ink">Lowongan</p>
                  <p className="text-xs wrap-anywhere text-steel">
                    {meta.lowongan.length === 0 ? 'Belum ada lowongan aktif' : (posisiTunggal ?? `${lowonganIds.length} dipilih`)}
                  </p>
                </div>
                <Button variant="outline" size="sm" aria-label="Ubah pilihan lowongan" disabled={jalan || meta.lowongan.length === 0} onClick={() => setDrafLowongan(lowonganIds)}>
                  Ubah
                </Button>
              </div>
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
              {membandingkan ? 'Belum ada calon yang menunggu seleksi.' : 'Belum ada hasil analisa.'}
            </p>
          )}

          {membandingkan && baris.length > 0 && (
            <>
              <Checkbox
                className="font-semibold"
                isDisabled={jalan || terbaca.length === 0}
                isSelected={terbaca.length > 0 && terpilih.length === terbaca.length}
                onChange={(v) => {
                  setIzin(false);
                  setPilih(v ? terbaca.map((b) => b.lamaran_id) : []);
                }}
              >
                Pilih semua di halaman ini
              </Checkbox>
              <ul className="divide-y divide-hairline-soft">
                {baris.map((b) => {
                  return (
                    <li key={b.lamaran_id} className="flex flex-col gap-1 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Checkbox
                          className="min-w-0"
                          isSelected={pilih.includes(b.lamaran_id)}
                          isDisabled={jalan || !b.cv_terbaca}
                          onChange={(v) => centang(b.lamaran_id, v)}
                        >
                          <span className="min-w-0">
                            <span className="font-semibold break-words">{b.nama}</span>
                            <span className="block text-xs text-steel">
                              {b.posisi ? `Melamar ${b.posisi}` : TANPA_LOWONGAN} · {labelSumberLamaran(b.sumber)}
                            </span>
                          </span>
                        </Checkbox>
                        <span className="flex flex-wrap items-center gap-2">
                          <Badge variant="netral">{labelStatusRekrutmen(b.tahap)}</Badge>
                          <Button asChild variant="outline" size="sm">
                            <Link aria-label={`Buka lamaran ${b.nama}`} to={`/kelola/rekrutmen/lamaran/${b.lamaran_id}?dari=calon`}>
                              Buka
                            </Link>
                          </Button>
                        </span>
                      </div>
                      {!b.cv_terbaca && <p className="text-xs text-steel">{b.ada_cv === false ? 'Belum ada CV.' : 'Teks CV belum bisa dibaca.'}</p>}
                      {maju?.id === b.lamaran_id ? (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-gold-deep">
                          <CircleNotch size={14} aria-hidden className="animate-spin motion-reduce:animate-none" />
                          Sedang dianalisa…
                        </p>
                      ) : (
                        b.analisa && <BarisHasil hasil={b} ringkas sesudahPindah={setPindah} />
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {tampil === 'SUDAH' && baris.length > 0 && (
            <ul className="divide-y divide-hairline-soft">
              {baris.map((b) => <BarisHasil key={b.lamaran_id} hasil={b} utama={saring || undefined} />)}
            </ul>
          )}

          {jumlahHalaman > 1 && (
            <div className="flex items-center justify-between gap-2 text-sm text-steel">
              <Button variant="outline" size="sm" disabled={jalan || halaman <= 1} onClick={() => ganti({ ...(saring ? { lowongan: saring } : {}), halaman: String(halaman - 1) })}>
                Sebelumnya
              </Button>
              Halaman {halaman} dari {jumlahHalaman}
              <Button variant="outline" size="sm" disabled={jalan || halaman >= jumlahHalaman} onClick={() => ganti({ ...(saring ? { lowongan: saring } : {}), halaman: String(halaman + 1) })}>
                Berikutnya
              </Button>
            </div>
          )}
        </div>

        {membandingkan && (meta || jalan) && (
          <section aria-label="Jalankan analisa" className="mt-4 flex flex-col gap-3 border-t border-hairline pt-4">
            {maju ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-field bg-surface p-3">
                <div role="status" className="flex min-w-0 items-center gap-3">
                  <CircleNotch size={28} aria-hidden className="shrink-0 animate-spin text-gold-deep motion-reduce:animate-none" />
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold break-words text-ink">Sedang menganalisa {maju.nama}…</p>
                    <p className="text-xs text-steel">CV {maju.ke} dari {maju.dari} · AI sedang membaca dan mencocokkan</p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    lanjut.current = false;
                    setBerhenti('Dihentikan setelah CV yang sedang dibaca. Sisanya belum dianalisa.');
                  }}
                >
                  Berhenti
                </Button>
              </div>
            ) : (
              <>
                {website > 0 && (
                  <p className="rounded-lg bg-surface-yellow p-3 text-sm text-ink">
                    {website} dari yang dipilih melamar lewat website. Persetujuan di website belum menyebut AI, jadi tanyakan dulu ke orangnya.
                  </p>
                )}
                <Checkbox className="items-start" isSelected={izin} isDisabled={terpilih.length === 0} onChange={setIzin}>
                  <span>
                    Semua kandidat yang dipilih setuju CV-nya dibaca AI
                    <span className="block text-xs text-steel">
                      Teks CV dikirim ke penyedia AI setelah penyaringan otomatis data pribadi.
                    </span>
                  </span>
                </Checkbox>
                <div className="flex flex-wrap items-center gap-3">
                  <Button disabled={!izin || terpilih.length === 0 || lowonganIds.length === 0 || !meta?.ai.aktif} onClick={() => void mulai()}>
                    <Sparkle aria-hidden size={18} />
                    {terpilih.length > 0 ? `Analisa ${terpilih.length} CV` : 'Analisa CV'}
                  </Button>
                  {meta && <p className="text-xs text-steel">Kuota bulan ini: {meta.ai.terpakai}/{meta.ai.batas} terpakai</p>}
                </div>
                {lowonganIds.length === 0 && <p className="text-sm text-steel">Pilih minimal satu lowongan.</p>}
              </>
            )}
          </section>
        )}
      </section>
      </>
      )}

      {pindah && (
        <p role="status" className="text-sm text-moss-dark">
          {pindah}
        </p>
      )}

      {berhenti && (
        <p role="alert" className="text-sm text-coral-dark">
          {berhenti}
        </p>
      )}
      {gagal.length > 0 && (
        <ul aria-label="CV yang gagal" className="flex flex-col gap-1 text-sm text-coral-dark">
          {gagal.map((g) => (
            <li key={g.kunci}>
              {g.nama}: {g.salah}
            </li>
          ))}
        </ul>
      )}

      {membandingkan && !jalan && jumlahSelesai > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-steel">
          <p role="status">{jumlahSelesai} CV selesai dianalisa. Hasilnya ada di bawah nama masing-masing.</p>
        </div>
      )}

      {meta && (
        <LembarBawah
          terbuka={membandingkan && drafLowongan !== null}
          pusat
          judul="Pilih lowongan"
          tutup={() => setDrafLowongan(null)}
          kaki={
            <Button className="w-full" disabled={isiPilihan.length === 0} onClick={() => {
              setPilihanLowongan(isiPilihan);
              setDrafLowongan(null);
            }}>
              Terapkan
            </Button>
          }
        >
          <div className="flex flex-col gap-2 p-4">
            <p className="text-sm text-steel">{isiPilihan.length} dipilih · Maksimal {maks} lowongan</p>
            <div className="divide-y divide-hairline-soft">
              {meta.lowongan.map((l) => {
                const dipilih = isiPilihan.includes(l.id);
                return (
                  <Checkbox
                    key={l.id}
                    className="w-full py-1"
                    isSelected={dipilih}
                    isDisabled={l.kriteria === 0 || (!dipilih && isiPilihan.length >= maks)}
                    onChange={(ya) => setDrafLowongan(ya ? [...isiPilihan, l.id] : isiPilihan.filter((id) => id !== l.id))}
                  >
                    <span className="min-w-0 wrap-anywhere">
                      {l.posisi}
                      {l.kriteria === 0 && <span className="block text-xs text-steel">Belum ada kriteria</span>}
                    </span>
                  </Checkbox>
                );
              })}
            </div>
            {bisa.length < meta.lowongan.length && (
              <Link className="self-start py-2 text-sm font-medium text-gold-deep underline" to="/kelola/rekrutmen/lowongan">
                Isi kriteria lowongan
              </Link>
            )}
          </div>
        </LembarBawah>
      )}
    </div>
  );
}
