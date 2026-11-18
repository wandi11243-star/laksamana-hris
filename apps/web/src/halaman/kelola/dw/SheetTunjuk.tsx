import { useEffect, useMemo, useState } from 'react';
import { pesanError, type DwOverview, type DwPermintaan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import { bentrokOrangJam, kandidatDw, terpenuhiDw } from '../../../lib/dw';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';

// HRD names who fills a request. Assigning approves at once and tags the
// request; candidates whose hours clash are disabled up front, and whatever
// the server still holds back (`tertahan`) is reported, never skipped.
export function SheetTunjuk({
  permintaan, data, tutup, selesai,
}: {
  permintaan: DwPermintaan | null;
  data: DwOverview;
  tutup: () => void;
  selesai: (pesan: string) => void;
}) {
  const [pilih, setPilih] = useState<string[]>([]);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const sudah = useMemo(
    () => (permintaan ? data.ajuan.filter((a) => a.permintaanId === permintaan.id && (a.status === 'MENUNGGU' || a.status === 'DISETUJUI')).map((a) => a.dwId) : []),
    [permintaan, data.ajuan],
  );
  useEffect(() => {
    if (permintaan) {
      // Suggestions from the head arrive checked, but stay suggestions.
      setPilih(permintaan.usulan.filter((id) => !sudah.includes(id)));
      setSalah('');
    }
  }, [permintaan, sudah]);

  if (!permintaan) return <LembarBawah pusat terbuka={false} tutup={tutup} judul="Tunjuk orang">{null}</LembarBawah>;
  const kurang = Math.max(0, Math.max(1, permintaan.jumlah) - terpenuhiDw(data.ajuan, permintaan.id));
  const calon = kandidatDw(data.pekerja, permintaan.divisi, permintaan.posisi).filter((p) => !sudah.includes(p.id));
  const bentrok = (id: string) => bentrokOrangJam(data.ajuan, id, permintaan.tgl, permintaan.m, permintaan.s);

  const kirim = async () => {
    if (pilih.length === 0) return setSalah('Pilih dulu siapa orangnya.');
    setSibuk(true);
    setSalah('');
    try {
      const r = await klien.post<{ masuk: number; tertahan: { nama?: string; divisi?: string }[] }>(
        `/dw/requests/${encodeURIComponent(permintaan.id)}/assign`,
        { dwIds: pilih },
      );
      const tertahan = r.tertahan ?? [];
      selesai(
        tertahan.length > 0
          ? `${r.masuk} ditugaskan, ${tertahan.length} tertahan bentrok: ${tertahan.map((t) => t.nama ?? '?').join(', ')}.`
          : `${r.masuk} DW ditugaskan dan langsung disetujui.`,
      );
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menugaskan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      pusat
      terbuka
      tutup={tutup}
      sibuk={sibuk}
      judul="Tunjuk orang"
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void kirim()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : `Tugaskan ${pilih.length || ''}`.trim()}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink">
          {labelTanggalPanjang(permintaan.tgl)} · {permintaan.m}–{permintaan.s} · {permintaan.posisi || permintaan.divisi}. Masih kurang {kurang} orang.
        </p>
        {calon.length === 0 ? (
          <p role="status" className="text-sm text-steel">Tidak ada DW aktif yang cocok di divisi dan posisi ini.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-hairline-soft">
            {calon.map((p) => {
              const b = bentrok(p.id);
              return (
                <li key={p.id}>
                  <Checkbox
                    isDisabled={b !== null}
                    isSelected={pilih.includes(p.id)}
                    onChange={(on) => setPilih((s) => (on ? [...s, p.id] : s.filter((x) => x !== p.id)))}
                  >
                    <span className="flex flex-col">
                      <span className="font-medium">{p.nama}{permintaan.usulan.includes(p.id) ? ' · usulan' : ''}</span>
                      <span className="text-xs text-steel">
                        {b ? `Bentrok dengan shift ${b.m}–${b.s}` : `${p.kerjaBulanIni}x bulan ini · terakhir ${p.terakhirKerja || 'belum pernah'}`}
                      </span>
                    </span>
                  </Checkbox>
                </li>
              );
            })}
          </ul>
        )}
        {pilih.length > kurang && <p className="text-sm text-steel">Dipilih melebihi kekurangan ({kurang} orang). Tetap bisa dilanjutkan.</p>}
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
