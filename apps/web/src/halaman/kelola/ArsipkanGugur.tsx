import { useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { ArsipCv, BarisAnalisaCv, CocokLowongan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { ApiError, klien, pesanError } from '../../lib/api';

/** The reading for the vacancy this person applied to, when it says a must-have fails. */
export function gugurDi(b: Pick<BarisAnalisaCv, 'terdaftar' | 'analisa'>, lamaranId?: string): CocokLowongan | undefined {
  const lowonganId = b.terdaftar.find((t) => t.lamaran_id === lamaranId)?.lowongan_id;
  return b.analisa?.cocok.find((c) => c.lowongan_id === lowonganId && c.kelompok === 'TIDAK_SYARAT');
}

const usang = (b: BarisAnalisaCv) => Boolean(b.analisa?.usang || gugurDi(b, b.lamaran_id)?.usang);

/** At this score the rest of the CV fits well, so HR has to tick the person on purpose. */
const BATAS_LIHAT_LAGI = 60;
const lihatLagi = (b: BarisAnalisaCv) => (gugurDi(b, b.lamaran_id)?.skor ?? 0) >= BATAS_LIHAT_LAGI;

/** Applicants whose CV fails a must-have, ready to archive in one press. HR changes the ticks first. */
export function ArsipkanGugur({ baris }: { baris: BarisAnalisaCv[] }) {
  const cache = useQueryClient();
  // Only what HR changed; the rest follows the default.
  const [centang, setCentang] = useState<Record<string, boolean>>({});
  const [sibuk, setSibuk] = useState(false);
  const [info, setInfo] = useState('');
  const [salah, setSalah] = useState('');
  const pilih = baris.filter((b) => !usang(b) && (centang[b.lamaran_id] ?? !lihatLagi(b))).map((b) => b.lamaran_id);

  const arsipkan = async () => {
    setSibuk(true);
    setInfo('');
    setSalah('');
    try {
      const h = await klien.post<ArsipCv>('/hris/rekrutmen/analisa-cv/arsip', { lamaran_ids: pilih });
      setInfo(
        `${h.diarsipkan.length} pelamar dipindah ke arsip.${h.dilewati > 0 ? ` ${h.dilewati} dilewati karena datanya sudah berubah.` : ''}`,
      );
      await Promise.all(
        ['analisa-cv', 'kelola-lamaran', 'lamaran', 'hris-kandidat-arsip', 'kelola-lowongan', 'kelola-lowongan-semua'].map((k) =>
          cache.invalidateQueries({ queryKey: [k] }),
        ),
      );
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Pelamar belum bisa diarsipkan. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {info && (
        <p role="status" className="text-sm text-moss-dark">
          {info} Kalau ada yang salah, buka lamarannya dari{' '}
          <Link className="font-medium underline" to="/kelola/rekrutmen/arsip">
            Arsip Kandidat
          </Link>{' '}
          lalu batalkan keputusannya.
        </p>
      )}
      {salah && (
        <p role="alert" className="text-sm text-coral-dark">
          {salah}
        </p>
      )}
      {baris.length === 0 ? (
        !info && <p className="text-sm text-steel">Tidak ada pelamar yang gugur di syarat wajib. Yang CV-nya tidak menyebut syaratnya masuk Perlu dicek, bukan ke sini.</p>
      ) : (
        <>
          <p className="text-sm text-steel">
            CV mereka jelas tidak memenuhi syarat wajib lowongan yang dilamar. Periksa centangnya, lalu pindahkan ke arsip.
          </p>
          <ul className="divide-y divide-hairline-soft">
            {baris.map((b) => {
              const c = gugurDi(b, b.lamaran_id);
              const lain = b.analisa?.cocok.filter((x) => x.buka && x.kelompok === 'POTENSIAL') ?? [];
              return (
                <li key={b.lamaran_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <Checkbox
                    className="min-w-0 items-start"
                    isSelected={pilih.includes(b.lamaran_id)}
                    isDisabled={sibuk || usang(b)}
                    onChange={(ya) => setCentang((l) => ({ ...l, [b.lamaran_id]: ya }))}
                  >
                    <span className="min-w-0">
                      <span className="font-semibold break-words">{b.nama}</span>
                      <span className="block text-xs text-steel">Melamar {b.posisi}</span>
                      {c?.kriteria
                        .filter((k) => k.wajib && k.status === 'BERTENTANGAN')
                        .map((k) => (
                          <span key={k.teks} className="block text-sm break-words text-ink">
                            Syarat: {k.teks}. Di CV: “{k.kutipan}”
                          </span>
                        ))}
                      {c && lihatLagi(b) && (
                        <span className="block text-sm text-ink">Kriteria lainnya banyak yang cocok (skor {c.skor}). Lihat dulu CV-nya.</span>
                      )}
                      {lain.length > 0 && (
                        <span className="block text-sm text-moss-dark">Cocok untuk {lain.map((x) => `${x.posisi} (${x.skor})`).join(', ')}</span>
                      )}
                      {usang(b) && <span className="block text-xs text-steel">CV atau syaratnya berubah, jadi perlu dianalisa ulang.</span>}
                    </span>
                  </Checkbox>
                  <Button asChild variant="outline" size="sm" className="self-start">
                    <Link aria-label={`Buka lamaran ${b.nama}`} to={`/kelola/rekrutmen/lamaran/${b.lamaran_id}`}>
                      Buka
                    </Link>
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button className="self-start" memproses={sibuk} disabled={pilih.length === 0} onClick={() => void arsipkan()}>
            {pilih.length > 0 ? `Pindahkan ${pilih.length} pelamar ke arsip` : 'Pilih pelamar dulu'}
          </Button>
        </>
      )}
    </div>
  );
}
